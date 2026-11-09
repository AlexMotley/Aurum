from datetime import date as date_

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_session
from app.models.enums import CategoryKind
from app.schemas.reports import CategoryRankingReport, CategorySpendingReport, TagCategoryLinksReport
from app.services.reports_service import (
    get_category_ranking_report,
    get_category_spending_report,
    get_tag_category_links,
)

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/category-spending", response_model=CategorySpendingReport)
async def read_category_spending_report(
    category_id: int,
    start_date: date_ | None = Query(default=None),
    end_date: date_ | None = Query(default=None),
    tag_id: int | None = Query(default=None),
    session: AsyncSession = Depends(get_session),
) -> CategorySpendingReport:
    return await get_category_spending_report(session, category_id, start_date, end_date, tag_id)


@router.get("/category-ranking", response_model=CategoryRankingReport)
async def read_category_ranking_report(
    kind: CategoryKind = CategoryKind.EXPENSE,
    start_date: date_ | None = Query(default=None),
    end_date: date_ | None = Query(default=None),
    tag_id: int | None = Query(default=None),
    session: AsyncSession = Depends(get_session),
) -> CategoryRankingReport:
    return await get_category_ranking_report(session, kind, start_date, end_date, tag_id)


@router.get("/tag-category-links", response_model=TagCategoryLinksReport)
async def read_tag_category_links(
    start_date: date_ | None = Query(default=None),
    end_date: date_ | None = Query(default=None),
    session: AsyncSession = Depends(get_session),
) -> TagCategoryLinksReport:
    """The (tag, category) pairs that exist in the data, so the Reports
    page can cross-filter its two dropdowns. An unknown tag_id on the
    reports above is not an error — it simply matches nothing — but these
    pairs are what stop the UI from offering one in the first place."""
    return await get_tag_category_links(session, start_date, end_date)
