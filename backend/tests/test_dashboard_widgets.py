"""Dashboard widgets: what they show, and rearranging them."""
import pytest
from httpx import AsyncClient

from tests.helpers import money, txn_payload

WIDGETS = "/dashboard/widgets"
ORDER = f"{WIDGETS}/order"


async def _add_widget(client: AsyncClient, title: str) -> int:
    response = await client.post(
        WIDGETS,
        json={
            "type": "pie",
            "title": title,
            "dimension": "category",
            "metric": "sum",
            "transaction_type": "expense",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


async def _listed(client: AsyncClient) -> list[tuple[int, int]]:
    response = await client.get(WIDGETS)
    assert response.status_code == 200, response.text
    return [(widget["id"], widget["sort_order"]) for widget in response.json()]


async def test_reorder_changes_the_listed_order(client: AsyncClient):
    a, b, c = [await _add_widget(client, title) for title in ("A", "B", "C")]

    response = await client.put(ORDER, json={"widget_ids": [c, a, b]})

    assert response.status_code == 204, response.text
    assert await _listed(client) == [(c, 1), (a, 2), (b, 3)]


async def test_reorder_is_idempotent(client: AsyncClient):
    a, b = [await _add_widget(client, title) for title in ("A", "B")]

    for _ in range(2):
        assert (await client.put(ORDER, json={"widget_ids": [b, a]})).status_code == 204

    assert await _listed(client) == [(b, 1), (a, 2)]


async def test_reorder_closes_the_gap_a_deleted_widget_left(client: AsyncClient):
    a, b, c = [await _add_widget(client, title) for title in ("A", "B", "C")]
    assert (await client.delete(f"{WIDGETS}/{b}")).status_code == 204

    assert (await client.put(ORDER, json={"widget_ids": [c, a]})).status_code == 204

    assert await _listed(client) == [(c, 1), (a, 2)]


async def test_new_widget_lands_after_a_custom_order(client: AsyncClient):
    a, b = [await _add_widget(client, title) for title in ("A", "B")]
    await client.put(ORDER, json={"widget_ids": [b, a]})

    c = await _add_widget(client, "C")

    assert [widget_id for widget_id, _ in await _listed(client)] == [b, a, c]


@pytest.mark.parametrize("case", ["missing", "unknown", "duplicate", "empty"])
async def test_stale_list_is_refused_and_changes_nothing(client: AsyncClient, case: str):
    a, b = [await _add_widget(client, title) for title in ("A", "B")]
    before = await _listed(client)
    widget_ids = {"missing": [b], "unknown": [b, a, b + 1000], "duplicate": [b, a, a], "empty": []}[case]

    response = await client.put(ORDER, json={"widget_ids": widget_ids})

    assert response.status_code == 409, response.text
    assert await _listed(client) == before


@pytest.mark.parametrize("dimension", ["category", "subcategory"])
async def test_category_breakdown_respects_the_account_filter(
    client: AsyncClient, account_id: int, categories: dict[str, dict], dimension: str
):
    other = (await client.post("/accounts", json={"name": "Other", "type": "cash"})).json()["id"]
    groceries = categories["Groceries"]["id"]
    for account, amount in ((account_id, "10.00"), (other, "500.00")):
        created = await client.post("/transactions", json=txn_payload(account, category_id=groceries, amount=amount))
        assert created.status_code == 201, created.text

    response = await client.post(
        f"{WIDGETS}?year=2026&month=1",
        json={
            "type": "bar",
            "title": "One account",
            "dimension": dimension,
            "metric": "sum",
            "transaction_type": "expense",
            "account_id": account_id,
        },
    )

    assert response.status_code == 201, response.text
    assert [money(point["value"]) for point in response.json()["data"]["points"]] == [money("10.00")]
