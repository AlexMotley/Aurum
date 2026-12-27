from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.enums import TransactionType, WidgetDimension, WidgetGranularity, WidgetMetric, WidgetType


class DiagramPointRead(BaseModel):
    label: str
    value: Decimal
    color: str | None = None


class WidgetTypeManifestEntry(BaseModel):
    """One entry per WidgetType, so the "Add widget" form's dimension/metric
    pickers are driven by what the backend's Diagram subclasses actually
    accept (see services/diagrams.py) instead of a second, hand-kept list on
    the frontend that could drift out of sync."""

    type: WidgetType
    allowed_dimensions: list[WidgetDimension]
    allowed_metrics: list[WidgetMetric]
    needs_granularity: bool
    max_series: int


class WidgetSeriesFields(BaseModel):
    metric: WidgetMetric
    transaction_type: TransactionType | None = None
    account_id: int | None = None
    category_id: int | None = None


class WidgetSeriesRead(WidgetSeriesFields):
    """`points` isn't a column, it's the Diagram's freshly computed output,
    joined on at read time. Every series of a line widget covers the same
    time buckets, so their points line up index by index."""

    points: list[DiagramPointRead]


class DashboardWidgetFields(BaseModel):
    type: WidgetType
    title: str = Field(min_length=1, max_length=100)
    dimension: WidgetDimension
    granularity: WidgetGranularity | None = None


class DashboardWidgetCreate(DashboardWidgetFields):
    series: list[WidgetSeriesFields] = Field(min_length=1)


class DashboardWidgetOrder(BaseModel):
    """The whole Dashboard order at once: every widget id, first to last."""

    widget_ids: list[int]


class DashboardWidgetRead(DashboardWidgetFields):
    """Built explicitly in the service (not via model_validate on the ORM
    row), because each series carries computed points."""

    id: int
    sort_order: int
    series: list[WidgetSeriesRead]
