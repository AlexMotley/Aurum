"""Net worth summary: the period presets the chart's range selector offers."""
from datetime import date, timedelta

import pytest
from httpx import AsyncClient


@pytest.mark.parametrize(("range_key", "days"), [("90d", 90), ("6m", 182), ("1y", 365)])
async def test_range_draws_one_point_per_day_up_to_today(client: AsyncClient, range_key: str, days: int):
    resp = await client.get("/net-worth/summary", params={"range": range_key})
    assert resp.status_code == 200
    body = resp.json()
    assert body["range"] == range_key
    dates = [date.fromisoformat(point["date"]) for point in body["series"]]
    assert len(dates) == days
    assert dates[-1] - dates[0] == timedelta(days=days - 1)


async def test_unknown_range_is_rejected(client: AsyncClient):
    resp = await client.get("/net-worth/summary", params={"range": "6months"})
    assert resp.status_code == 422
