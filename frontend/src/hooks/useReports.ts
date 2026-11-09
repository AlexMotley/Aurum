import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchCategoryRanking, fetchCategorySpendingReport, fetchTagCategoryLinks } from "@/api/reports";
import type { CategoryKind } from "@/types";

export function useCategorySpendingReport(
  categoryId: number | null,
  startDate?: string,
  endDate?: string,
  tagId?: number
) {
  return useQuery({
    queryKey: ["category-spending-report", categoryId, startDate, endDate, tagId ?? null],
    queryFn: () => fetchCategorySpendingReport(categoryId as number, startDate, endDate, tagId),
    enabled: categoryId !== null,
  });
}

export function useCategoryRanking(kind: CategoryKind, startDate?: string, endDate?: string, tagId?: number) {
  return useQuery({
    queryKey: ["category-ranking", kind, startDate, endDate, tagId ?? null],
    queryFn: () => fetchCategoryRanking(kind, startDate, endDate, tagId),
  });
}

export function useTagCategoryLinks(startDate?: string, endDate?: string) {
  return useQuery({
    queryKey: ["tag-category-links", startDate, endDate],
    queryFn: () => fetchTagCategoryLinks(startDate, endDate),
    // Keeps the previous period's pairs on screen while the new ones load.
    // Without it `data` goes undefined on every range change, and the page
    // would have no map to validate the current tag against for a frame —
    // which is exactly when it would wrongly look invalid and get dropped.
    placeholderData: keepPreviousData,
  });
}
