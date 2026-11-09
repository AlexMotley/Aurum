import { api } from "@/api/client";
import type {
  CategoryKind,
  CategoryRankingReport,
  CategorySpendingReport,
  TagCategoryLinksReport,
} from "@/types";

export function fetchCategorySpendingReport(
  categoryId: number,
  startDate?: string,
  endDate?: string,
  tagId?: number
) {
  const params = new URLSearchParams({ category_id: String(categoryId) });
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  if (tagId !== undefined) params.set("tag_id", String(tagId));
  return api.get<CategorySpendingReport>(`/reports/category-spending?${params.toString()}`);
}

export function fetchCategoryRanking(kind: CategoryKind, startDate?: string, endDate?: string, tagId?: number) {
  const params = new URLSearchParams({ kind });
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  if (tagId !== undefined) params.set("tag_id", String(tagId));
  return api.get<CategoryRankingReport>(`/reports/category-ranking?${params.toString()}`);
}

/** Which (tag, category) combinations exist in the data for a period — the
 * Reports page feeds this to lib/tagCategoryFilter.ts so neither of its two
 * dropdowns can offer a pair with nothing behind it. Deliberately not
 * filtered by tag or category itself: it *is* the map both filters read. */
export function fetchTagCategoryLinks(startDate?: string, endDate?: string) {
  const params = new URLSearchParams();
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  return api.get<TagCategoryLinksReport>(`/reports/tag-category-links?${params.toString()}`);
}
