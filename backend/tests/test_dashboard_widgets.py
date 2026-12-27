"""Dashboard widgets: what they show, and rearranging them."""
from datetime import date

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
            "series": [{"metric": "sum", "transaction_type": "expense"}],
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
            "series": [{"metric": "sum", "transaction_type": "expense", "account_id": account_id}],
        },
    )

    assert response.status_code == 201, response.text
    assert [money(point["value"]) for point in response.json()["series"][0]["points"]] == [money("10.00")]


async def _transaction(client: AsyncClient, account_id: int, **fields) -> None:
    created = await client.post("/transactions", json=txn_payload(account_id, **fields))
    assert created.status_code == 201, created.text


async def _line(
    client: AsyncClient, series: list[dict], *, granularity: str = "day", period: str = "year=2026&month=1", **fields
):
    return await client.post(
        f"{WIDGETS}?{period}",
        json={
            "type": "line",
            "title": "Line",
            "dimension": "total",
            "granularity": granularity,
            "series": series,
            **fields,
        },
    )


def _values(widget: dict, index: int = 0) -> dict:
    """{bucket: value} of one series, zero buckets left out."""
    points = widget["series"][index]["points"]
    return {p["label"]: money(p["value"]) for p in points if money(p["value"]) != 0}


EXPENSE = {"metric": "sum", "transaction_type": "expense"}
INCOME = {"metric": "sum", "transaction_type": "income"}


async def test_line_series_share_one_axis_with_quiet_days_as_zero(client: AsyncClient, account_id: int):
    await _transaction(client, account_id, amount="10.00", date="2026-01-05")
    await _transaction(client, account_id, amount="7.00", date="2026-01-20")
    await _transaction(client, account_id, amount="99.00", date="2026-01-12", type="income")

    response = await _line(client, [EXPENSE, INCOME])

    assert response.status_code == 201, response.text
    widget = response.json()
    labels = [[p["label"] for p in series["points"]] for series in widget["series"]]
    assert labels[0] == labels[1] == [f"2026-01-{day:02d}" for day in range(1, 32)]
    assert _values(widget, 0) == {"2026-01-05": money(10), "2026-01-20": money(7)}
    assert _values(widget, 1) == {"2026-01-12": money(99)}


async def test_line_without_any_transactions_has_no_points(client: AsyncClient):
    widget = (await _line(client, [EXPENSE, INCOME])).json()
    assert [series["points"] for series in widget["series"]] == [[], []]


async def test_line_stops_at_today_rather_than_predicting_zeros(
    client: AsyncClient, account_id: int, monkeypatch: pytest.MonkeyPatch
):
    class FixedDate(date):
        @classmethod
        def today(cls):
            return cls(2026, 1, 10)

    monkeypatch.setattr("app.services.diagrams.date_", FixedDate)
    await _transaction(client, account_id, date="2026-01-05")
    widget = (await _line(client, [EXPENSE])).json()
    assert widget["series"][0]["points"][-1]["label"] == "2026-01-10"

    # Already entered ahead of time: shown rather than cut off.
    await _transaction(client, account_id, date="2026-01-15")
    widget = (await _line(client, [EXPENSE])).json()
    assert widget["series"][0]["points"][-1]["label"] == "2026-01-15"


@pytest.mark.parametrize(
    ("granularity", "expected"),
    [
        ("week", ["2025-12-29", "2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"]),
        ("month", ["2026-01-01", "2026-02-01"]),
    ],
)
async def test_line_buckets_match_postgres(client: AsyncClient, account_id: int, granularity: str, expected: list[str]):
    await _transaction(client, account_id, amount="3.00", date="2026-01-07")
    period = "start_date=2026-01-01&end_date=2026-02-05"
    widget = (await _line(client, [EXPENSE], granularity=granularity, period=period)).json()
    assert [p["label"] for p in widget["series"][0]["points"]] == expected
    assert sum(_values(widget).values()) == money(3)


async def test_series_category_filter_covers_children_and_only_its_split_lines(
    client: AsyncClient, account_id: int, categories: dict[str, dict]
):
    groceries = categories["Groceries"]["id"]
    children = []
    for name in ("Sweets", "Drinks"):
        created = await client.post(
            "/categories", json={"name": name, "kind": "expense", "color": "#112233", "parent_id": groceries}
        )
        assert created.status_code == 201, created.text
        children.append(created.json()["id"])
    sweets, drinks = children
    await _transaction(client, account_id, amount="10.00", date="2026-01-05", category_id=groceries)
    await _transaction(client, account_id, amount="500.00", date="2026-01-05", category_id=categories["Shopping"]["id"])
    await _transaction(
        client,
        account_id,
        amount="30.00",
        date="2026-01-06",
        splits=[{"category_id": sweets, "amount": "20.00"}, {"category_id": drinks, "amount": "10.00"}],
    )

    response = await _line(
        client,
        [
            {**EXPENSE, "category_id": groceries},
            {**EXPENSE, "category_id": sweets},
            {**EXPENSE, "metric": "count", "category_id": groceries},
        ],
    )

    assert response.status_code == 201, response.text
    widget = response.json()
    assert _values(widget, 0) == {"2026-01-05": money(10), "2026-01-06": money(30)}
    assert _values(widget, 1) == {"2026-01-06": money(20)}
    # The split receipt is one transaction, not two.
    assert _values(widget, 2) == {"2026-01-05": money(1), "2026-01-06": money(1)}


async def test_editing_replaces_the_series_and_keeps_their_order(client: AsyncClient):
    widget = (await _line(client, [EXPENSE])).json()
    payload = {key: widget[key] for key in ("type", "title", "dimension", "granularity")}
    series = [INCOME, {**EXPENSE, "metric": "count"}, EXPENSE]

    edited = await client.patch(f"{WIDGETS}/{widget['id']}", json={**payload, "series": series})

    assert edited.status_code == 200, edited.text
    listed = (await client.get(WIDGETS)).json()[0]["series"]
    assert [(s["transaction_type"], s["metric"]) for s in listed] == [
        ("income", "sum"),
        ("expense", "count"),
        ("expense", "sum"),
    ]


async def test_deleting_the_category_keeps_the_series(client: AsyncClient):
    created = await client.post("/categories", json={"name": "Temp", "kind": "expense", "color": "#112233"})
    category_id = created.json()["id"]
    await _line(client, [{**EXPENSE, "category_id": category_id}])

    assert (await client.delete(f"/categories/{category_id}")).status_code == 204

    assert (await client.get(WIDGETS)).json()[0]["series"][0]["category_id"] is None


async def test_invalid_series_are_refused(client: AsyncClient, categories: dict[str, dict]):
    salary, groceries = categories["Salary"]["id"], categories["Groceries"]["id"]
    assert (await _line(client, [])).status_code == 422
    assert (await _line(client, [EXPENSE] * 6)).status_code == 400
    assert (await _line(client, [{"metric": "sum"}])).status_code == 400
    assert (await _line(client, [EXPENSE, {**EXPENSE, "account_id": 9999}])).status_code == 400
    assert (await _line(client, [{**EXPENSE, "category_id": 9999}])).status_code == 400
    assert (await _line(client, [{**EXPENSE, "category_id": salary}])).status_code == 400
    bar = {"type": "bar", "dimension": "category", "granularity": None}
    assert (await _line(client, [EXPENSE, INCOME], **bar)).status_code == 400
    assert (await _line(client, [{**EXPENSE, "category_id": groceries}], **bar)).status_code == 400
    assert (await client.get(WIDGETS)).json() == []
