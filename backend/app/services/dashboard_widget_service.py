"""CRUD for user-added Dashboard widgets, plus turning a stored config into
live chart data via services/diagrams.py at read time — a widget's numbers
are never cached/stored, they're recomputed against the current month's
transactions every time the Dashboard loads, the same "derive it, don't
duplicate it" approach account_service.py uses for balances."""
from datetime import date as date_

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.account import Account
from app.models.category import Category
from app.models.dashboard_widget import DashboardWidget, DashboardWidgetSeries
from app.models.enums import WidgetType
from app.services.period import resolve_period
from app.schemas.dashboard_widget import (
    DashboardWidgetCreate,
    DashboardWidgetRead,
    DiagramPointRead,
    WidgetSeriesRead,
    WidgetTypeManifestEntry,
)
from app.services.diagrams import DIAGRAM_REGISTRY, Diagram, SeriesSpec


def list_widget_types() -> list[WidgetTypeManifestEntry]:
    return [
        WidgetTypeManifestEntry(
            type=diagram_cls.type,
            allowed_dimensions=diagram_cls.allowed_dimensions,
            allowed_metrics=diagram_cls.allowed_metrics,
            needs_granularity=diagram_cls.type == WidgetType.LINE,
            max_series=diagram_cls.max_series,
        )
        for diagram_cls in DIAGRAM_REGISTRY.values()
    ]


def _build_diagram(
    config: DashboardWidget | DashboardWidgetCreate, start: date_ | None = None, end: date_ | None = None
) -> Diagram:
    """Works off a stored widget and an incoming payload alike — both spell
    the config with the same field names."""
    return DIAGRAM_REGISTRY[config.type](
        dimension=config.dimension,
        granularity=config.granularity,
        series=[
            SeriesSpec(
                metric=series.metric,
                transaction_type=series.transaction_type,
                account_id=series.account_id,
                category_id=series.category_id,
            )
            for series in config.series
        ],
        start=start,
        end=end,
    )


def _validate_widget_config(payload: DashboardWidgetCreate) -> None:
    try:
        _build_diagram(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


async def _to_read(session: AsyncSession, widget: DashboardWidget, start: date_, end: date_) -> DashboardWidgetRead:
    points_by_series = await _build_diagram(widget, start, end).fetch(session)
    return DashboardWidgetRead(
        id=widget.id,
        type=widget.type,
        title=widget.title,
        dimension=widget.dimension,
        granularity=widget.granularity,
        sort_order=widget.sort_order,
        series=[
            WidgetSeriesRead(
                metric=series.metric,
                transaction_type=series.transaction_type,
                account_id=series.account_id,
                category_id=series.category_id,
                points=[DiagramPointRead(label=p.label, value=p.value, color=p.color) for p in points],
            )
            for series, points in zip(widget.series, points_by_series, strict=True)
        ],
    )


async def list_widgets(
    session: AsyncSession,
    year: int,
    month: int,
    start_date: date_ | None = None,
    end_date: date_ | None = None,
) -> list[DashboardWidgetRead]:
    """`start_date`/`end_date` recompute every widget against that day
    range instead of the whole month — see services/period.py."""
    start, end = resolve_period(year, month, start_date, end_date)
    rows = (
        (await session.execute(select(DashboardWidget).order_by(DashboardWidget.sort_order, DashboardWidget.id)))
        .scalars()
        .all()
    )
    return [await _to_read(session, widget, start, end) for widget in rows]


async def _validate_payload(session: AsyncSession, payload: DashboardWidgetCreate) -> None:
    _validate_widget_config(payload)
    for series in payload.series:
        if series.account_id is not None and await session.get(Account, series.account_id) is None:
            raise HTTPException(status_code=400, detail="Account not found")
        if series.category_id is not None:
            category = await session.get(Category, series.category_id)
            if category is None:
                raise HTTPException(status_code=400, detail="Category not found")
            # An expense series over an income category could only ever be a
            # flat zero line.
            if series.transaction_type is None or category.kind.value != series.transaction_type.value:
                raise HTTPException(status_code=400, detail="Category kind must match the series' transaction type")


def _apply_fields(widget: DashboardWidget, payload: DashboardWidgetCreate) -> None:
    widget.type = payload.type
    widget.title = payload.title
    widget.dimension = payload.dimension
    widget.granularity = payload.granularity
    # Replaced wholesale (delete-orphan drops the old rows): nothing refers
    # to a series by id, so there is nothing to preserve by matching them up.
    widget.series = [
        DashboardWidgetSeries(position=position, **series.model_dump()) for position, series in enumerate(payload.series)
    ]


async def create_widget(
    session: AsyncSession,
    payload: DashboardWidgetCreate,
    year: int,
    month: int,
    start_date: date_ | None = None,
    end_date: date_ | None = None,
) -> DashboardWidgetRead:
    await _validate_payload(session, payload)

    max_sort_order = (await session.execute(select(func.max(DashboardWidget.sort_order)))).scalar_one()
    widget = DashboardWidget(sort_order=(max_sort_order or 0) + 1)
    _apply_fields(widget, payload)
    session.add(widget)
    await session.commit()
    await session.refresh(widget)

    start, end = resolve_period(year, month, start_date, end_date)
    return await _to_read(session, widget, start, end)


async def update_widget(
    session: AsyncSession,
    widget_id: int,
    payload: DashboardWidgetCreate,
    year: int,
    month: int,
    start_date: date_ | None = None,
    end_date: date_ | None = None,
) -> DashboardWidgetRead:
    widget = await session.get(DashboardWidget, widget_id)
    if widget is None:
        raise HTTPException(status_code=404, detail="Widget not found")
    await _validate_payload(session, payload)

    _apply_fields(widget, payload)
    await session.commit()
    await session.refresh(widget)

    start, end = resolve_period(year, month, start_date, end_date)
    return await _to_read(session, widget, start, end)


async def reorder_widgets(session: AsyncSession, widget_ids: list[int]) -> None:
    """Renumbers every widget 1..N to match `widget_ids`.

    The list has to name each existing widget exactly once. Anything else
    means the client arranged a stale set (a widget was added or removed in
    another tab), and writing it would leave gaps or tied positions, so it's
    refused as a whole. The rows are locked so two simultaneous reorders
    can't interleave into a mix of both."""
    widgets = (
        (await session.execute(select(DashboardWidget).order_by(DashboardWidget.id).with_for_update()))
        .scalars()
        .all()
    )
    if sorted(widget_ids) != [widget.id for widget in widgets]:
        raise HTTPException(status_code=409, detail="Widget list is out of date")

    positions = {widget_id: position for position, widget_id in enumerate(widget_ids, start=1)}
    for widget in widgets:
        widget.sort_order = positions[widget.id]
    await session.commit()


async def delete_widget(session: AsyncSession, widget_id: int) -> None:
    widget = await session.get(DashboardWidget, widget_id)
    if widget is None:
        raise HTTPException(status_code=404, detail="Widget not found")
    await session.delete(widget)
    await session.commit()
