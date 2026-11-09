from datetime import date as date_
from decimal import Decimal

from pydantic import BaseModel, Field


class CategoryRankingChildItem(BaseModel):
    """One subcategory's (or the parent's own direct, un-subcategorized)
    share of a CategoryRankingItem's total — see
    services/category_rollup.py's CategoryRollupChildItem."""

    category_id: int
    name: str
    color: str
    icon: str | None
    amount: Decimal


class CategorySpendingPoint(BaseModel):
    year: int
    month: int
    amount: Decimal


class CategorySpendingReport(BaseModel):
    category_id: int
    category_name: str
    category_color: str
    category_icon: str | None
    start_date: date_ | None
    end_date: date_ | None
    total_amount: Decimal
    transaction_count: int
    average_per_month: Decimal
    series: list[CategorySpendingPoint]


class CategoryRankingItem(BaseModel):
    category_id: int
    name: str
    color: str
    icon: str | None
    amount: Decimal
    percent: float
    transaction_count: int
    # Populated only when this category's spend came from more than one
    # distinct category (subcategories, or a mix of itself and its
    # children) — e.g. a receipt split across "Groceries" subcategories.
    children: list[CategoryRankingChildItem] = Field(default_factory=list)


class CategoryRankingReport(BaseModel):
    start_date: date_ | None
    end_date: date_ | None
    total_amount: Decimal
    items: list[CategoryRankingItem]


class TagCategoryLink(BaseModel):
    """One tag together with every category whose report would include that
    tag's transactions.

    Tags are not attached to categories in the schema — both live on a
    transaction — so this relation is derived from the data that actually
    exists, not declared. A tag therefore spans as many categories as its
    transactions touch, which is why category_ids is routinely several ids
    long, and the same category shows up under many tags. The Reports page
    uses these pairs to keep its category and tag dropdowns from offering a
    combination with nothing behind it.
    """

    tag_id: int
    tag_name: str
    # Includes a parent category whenever one of its subcategories is
    # involved, because a parent's report rolls its children up (see
    # get_category_spending_report) and must therefore accept the same tags.
    category_ids: list[int]


class TagCategoryLinksReport(BaseModel):
    start_date: date_ | None
    end_date: date_ | None
    items: list[TagCategoryLink]
