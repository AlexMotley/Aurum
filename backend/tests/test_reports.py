"""Long-range reports: the category ranking (which categories cost the
most over an arbitrary period) and the single-category spending detail —
both split-aware via services/category_rollup.py, same as the Dashboard
breakdown (see test_dashboard.py).
"""
from decimal import Decimal

from httpx import AsyncClient

from tests.helpers import money, txn_payload as _txn


async def test_ranking_rolls_up_a_split_into_one_item_with_children(client: AsyncClient, account_id, categories):
    groceries = categories["Groceries"]["id"]
    sweets = (
        await client.post("/categories", json={"name": "Sweets", "kind": "expense", "color": "#7a869a", "parent_id": groceries})
    ).json()["id"]
    await client.post(
        "/transactions",
        json=_txn(
            account_id,
            amount="100.00",
            category_id=None,
            date="2026-08-01",
            splits=[
                {"category_id": groceries, "amount": "70.00"},
                {"category_id": sweets, "amount": "30.00"},
            ],
        ),
    )

    resp = await client.get("/reports/category-ranking", params={"kind": "expense"})
    items = {item["name"]: item for item in resp.json()["items"]}

    assert "Sweets" not in items
    assert money(items["Groceries"]["amount"]) == Decimal("100.00")
    children = {child["name"]: child for child in items["Groceries"]["children"]}
    assert money(children["Groceries"]["amount"]) == Decimal("70.00")
    assert money(children["Sweets"]["amount"]) == Decimal("30.00")


async def test_ranking_item_with_a_single_source_has_no_children(client: AsyncClient, account_id, categories):
    groceries = categories["Groceries"]["id"]
    await client.post("/transactions", json=_txn(account_id, amount="50.00", category_id=groceries, date="2026-08-01"))

    resp = await client.get("/reports/category-ranking", params={"kind": "expense"})
    items = {item["name"]: item for item in resp.json()["items"]}

    assert items["Groceries"]["children"] == []


async def test_category_spending_report_counts_a_subcategorys_split_share(client: AsyncClient, account_id, categories):
    """A top-level category's own report folds in both its plain
    transactions and any split lines landing on it or its subcategories."""
    groceries = categories["Groceries"]["id"]
    sweets = (
        await client.post("/categories", json={"name": "Sweets", "kind": "expense", "color": "#7a869a", "parent_id": groceries})
    ).json()["id"]
    await client.post(
        "/transactions",
        json=_txn(
            account_id,
            amount="100.00",
            category_id=None,
            date="2026-08-01",
            splits=[
                {"category_id": groceries, "amount": "70.00"},
                {"category_id": sweets, "amount": "30.00"},
            ],
        ),
    )

    parent_report = (await client.get("/reports/category-spending", params={"category_id": groceries})).json()
    assert money(parent_report["total_amount"]) == Decimal("100.00")
    assert parent_report["transaction_count"] == 1

    child_report = (await client.get("/reports/category-spending", params={"category_id": sweets})).json()
    assert money(child_report["total_amount"]) == Decimal("30.00")


# --- Tag/category cross-filter -------------------------------------------
# Tags and categories are both attached to transactions, never to each
# other, so the Reports page can only know which pairs make sense by asking
# what the data actually contains. These cover every shape that answer can
# take; the frontend's own combination rules sit in
# frontend/src/lib/tagCategoryFilter.ts.


async def _tag(client: AsyncClient, name: str) -> int:
    return (await client.post("/tags", json={"name": name})).json()["id"]


async def _links(client: AsyncClient, **params) -> dict[str, list[int]]:
    """tag name -> the categories that tag may be combined with."""
    resp = await client.get("/reports/tag-category-links", params=params)
    assert resp.status_code == 200
    return {item["tag_name"]: item["category_ids"] for item in resp.json()["items"]}


async def test_links_pair_a_tag_with_its_transactions_category(client: AsyncClient, account_id, categories):
    groceries = categories["Groceries"]["id"]
    trip = await _tag(client, "Trip")
    await client.post(
        "/transactions",
        json=_txn(account_id, category_id=groceries, date="2026-08-01", tag_ids=[trip]),
    )

    assert await _links(client) == {"Trip": [groceries]}


async def test_one_tag_spans_every_category_it_was_used_in(client: AsyncClient, account_id, categories):
    """The whole reason the pairs exist: a tag is not confined to one
    category, so the category dropdown must offer all of them."""
    groceries = categories["Groceries"]["id"]
    transport = categories["Transportation"]["id"]
    trip = await _tag(client, "Trip")
    await client.post(
        "/transactions", json=_txn(account_id, category_id=groceries, date="2026-08-01", tag_ids=[trip])
    )
    await client.post(
        "/transactions", json=_txn(account_id, category_id=transport, date="2026-08-02", tag_ids=[trip])
    )

    assert (await _links(client))["Trip"] == sorted([groceries, transport])


async def test_a_category_offers_every_tag_used_on_it(client: AsyncClient, account_id, categories):
    """The mirror case — one category, several tags, including two tags on
    the very same transaction."""
    groceries = categories["Groceries"]["id"]
    trip = await _tag(client, "Trip")
    gift = await _tag(client, "Gift")
    await client.post(
        "/transactions",
        json=_txn(account_id, category_id=groceries, date="2026-08-01", tag_ids=[trip, gift]),
    )

    links = await _links(client)
    assert links == {"Trip": [groceries], "Gift": [groceries]}


async def test_a_tag_on_a_subcategory_is_offered_for_its_parent_too(client: AsyncClient, account_id, categories):
    """A parent's report rolls its children up, so it would really return
    rows for the child's tag. The reverse must not hold."""
    groceries = categories["Groceries"]["id"]
    sweets = (
        await client.post(
            "/categories", json={"name": "Sweets", "kind": "expense", "color": "#7a869a", "parent_id": groceries}
        )
    ).json()["id"]
    child_tag = await _tag(client, "Child")
    parent_tag = await _tag(client, "Parent")
    await client.post(
        "/transactions", json=_txn(account_id, category_id=sweets, date="2026-08-01", tag_ids=[child_tag])
    )
    await client.post(
        "/transactions", json=_txn(account_id, category_id=groceries, date="2026-08-02", tag_ids=[parent_tag])
    )

    links = await _links(client)
    assert links["Child"] == sorted([sweets, groceries])
    assert links["Parent"] == [groceries]


async def test_a_tag_on_a_split_pairs_with_every_category_the_split_touches(
    client: AsyncClient, account_id, categories
):
    """A split transaction has no category of its own, and its tag belongs
    to the whole transaction — so the tag reaches every split line's
    category. Split lines are confined to one parent family at write time,
    so the parent joins in through the same rollup as above even though no
    line names it."""
    groceries = categories["Groceries"]["id"]

    async def _child(name: str) -> int:
        resp = await client.post(
            "/categories", json={"name": name, "kind": "expense", "color": "#7a869a", "parent_id": groceries}
        )
        return resp.json()["id"]

    sweets = await _child("Sweets")
    drinks = await _child("Drinks")
    receipt = await _tag(client, "Receipt")
    created = await client.post(
        "/transactions",
        json=_txn(
            account_id,
            amount="100.00",
            category_id=None,
            date="2026-08-01",
            tag_ids=[receipt],
            splits=[
                {"category_id": sweets, "amount": "70.00"},
                {"category_id": drinks, "amount": "30.00"},
            ],
        ),
    )
    assert created.status_code == 201, created.text

    assert (await _links(client))["Receipt"] == sorted([sweets, drinks, groceries])


async def test_links_only_describe_the_selected_period(client: AsyncClient, account_id, categories):
    """Pairs follow the page's date range, so a tag whose transactions all
    fall outside it is never offered — picking it would chart nothing."""
    groceries = categories["Groceries"]["id"]
    old = await _tag(client, "Old")
    recent = await _tag(client, "Recent")
    await client.post(
        "/transactions", json=_txn(account_id, category_id=groceries, date="2024-03-01", tag_ids=[old])
    )
    await client.post(
        "/transactions", json=_txn(account_id, category_id=groceries, date="2026-03-01", tag_ids=[recent])
    )

    windowed = await _links(client, start_date="2026-01-01", end_date="2026-12-31")
    assert set(windowed) == {"Recent"}
    assert set(await _links(client)) == {"Old", "Recent"}


async def test_an_untagged_transaction_creates_no_pairs(client: AsyncClient, account_id, categories):
    await client.post(
        "/transactions", json=_txn(account_id, category_id=categories["Groceries"]["id"], date="2026-08-01")
    )

    assert await _links(client) == {}


async def test_category_spending_report_narrows_to_one_tag(client: AsyncClient, account_id, categories):
    groceries = categories["Groceries"]["id"]
    trip = await _tag(client, "Trip")
    await client.post(
        "/transactions",
        json=_txn(account_id, amount="40.00", category_id=groceries, date="2026-08-01", tag_ids=[trip]),
    )
    await client.post(
        "/transactions", json=_txn(account_id, amount="60.00", category_id=groceries, date="2026-08-02")
    )

    untagged = (await client.get("/reports/category-spending", params={"category_id": groceries})).json()
    assert money(untagged["total_amount"]) == Decimal("100.00")

    tagged = (
        await client.get("/reports/category-spending", params={"category_id": groceries, "tag_id": trip})
    ).json()
    assert money(tagged["total_amount"]) == Decimal("40.00")
    assert tagged["transaction_count"] == 1


async def test_a_transaction_with_two_tags_is_not_counted_twice(client: AsyncClient, account_id, categories):
    """Filtering by tag must stay an EXISTS test. Joining the tag table
    would return one row per tag and silently double the total."""
    groceries = categories["Groceries"]["id"]
    trip = await _tag(client, "Trip")
    gift = await _tag(client, "Gift")
    await client.post(
        "/transactions",
        json=_txn(account_id, amount="50.00", category_id=groceries, date="2026-08-01", tag_ids=[trip, gift]),
    )

    report = (
        await client.get("/reports/category-spending", params={"category_id": groceries, "tag_id": trip})
    ).json()
    assert money(report["total_amount"]) == Decimal("50.00")
    assert report["transaction_count"] == 1

    ranking = (await client.get("/reports/category-ranking", params={"kind": "expense", "tag_id": trip})).json()
    assert money(ranking["items"][0]["amount"]) == Decimal("50.00")


async def test_category_ranking_narrowed_to_a_tag_lists_only_its_categories(
    client: AsyncClient, account_id, categories
):
    """What makes the ranking card safe to click while a tag is selected:
    every row it shows is a category that really carries the tag."""
    groceries = categories["Groceries"]["id"]
    transport = categories["Transportation"]["id"]
    trip = await _tag(client, "Trip")
    await client.post(
        "/transactions",
        json=_txn(account_id, amount="40.00", category_id=groceries, date="2026-08-01", tag_ids=[trip]),
    )
    await client.post(
        "/transactions", json=_txn(account_id, amount="60.00", category_id=transport, date="2026-08-02")
    )

    resp = (await client.get("/reports/category-ranking", params={"kind": "expense", "tag_id": trip})).json()
    assert [item["category_id"] for item in resp["items"]] == [groceries]
    assert money(resp["total_amount"]) == Decimal("40.00")


async def test_an_unknown_tag_id_matches_nothing_rather_than_erroring(client: AsyncClient, account_id, categories):
    groceries = categories["Groceries"]["id"]
    await client.post(
        "/transactions", json=_txn(account_id, amount="10.00", category_id=groceries, date="2026-08-01")
    )

    resp = await client.get("/reports/category-spending", params={"category_id": groceries, "tag_id": 999})
    assert resp.status_code == 200
    assert money(resp.json()["total_amount"]) == Decimal("0")
