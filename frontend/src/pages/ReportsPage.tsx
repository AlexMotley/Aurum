import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Label, Select } from "@/components/ui/Input";
import { PillSelector } from "@/components/layout/PillSelector";
import { YearRangeSelector } from "@/components/layout/YearSelector";
import { CategoryRankingCard } from "@/components/reports/CategoryRankingCard";
import { CategorySpendingChart } from "@/components/reports/CategorySpendingChart";
import { TransactionsTable } from "@/components/transactions/TransactionsTable";
import { TransactionFormModal } from "@/components/transactions/TransactionFormModal";
import { useCategories } from "@/hooks/useCategories";
import { useCategoryRanking, useCategorySpendingReport, useTagCategoryLinks } from "@/hooks/useReports";
import { useDeleteTransaction, useTransactions, useTransactionYears } from "@/hooks/useTransactions";
import type { TransactionSort } from "@/api/transactions";
import { computeRange, type CustomYearRange, type RangePreset } from "@/lib/dateRange";
import { useTranslation } from "@/lib/i18n";
import { buildHierarchicalCategories, categoryOptionLabel } from "@/lib/categoryLabels";
import { categoryIdsForTag, reconcileTagSelection, tagsForCategory } from "@/lib/tagCategoryFilter";
import type { Transaction } from "@/types";

const PAGE_SIZE = 20;

export function ReportsPage() {
  const { t, language } = useTranslation();
  const now = new Date();
  const RANGE_OPTIONS: Array<{ value: RangePreset; label: string }> = [
    { value: "all", label: t("reports.rangeAll") },
    { value: "6m", label: t("reports.range6m") },
    { value: "this_year", label: t("reports.rangeThisYear") },
    { value: "5y", label: t("reports.range5y") },
    { value: "custom", label: t("reports.rangeCustom") },
  ];
  const { data: categories } = useCategories();
  const { data: years } = useTransactionYears();
  const [categoryId, setCategoryId] = useState<number | null>(null);
  // Tags are orthogonal to categories — both live on the transaction — so
  // this filter intersects with the category rather than replacing it, and
  // the two pickers narrow each other down to pairs that really exist.
  const [tagId, setTagId] = useState<number | null>(null);
  const [range, setRange] = useState<RangePreset>("all");
  const [customRange, setCustomRange] = useState<CustomYearRange>({
    fromYear: now.getFullYear(),
    toYear: now.getFullYear(),
  });
  const [sort, setSort] = useState<TransactionSort>("date_desc");
  const [page, setPage] = useState(1);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (categoryId === null && categories && categories.length > 0) {
      const firstExpense = categories.find((category) => category.kind === "expense");
      setCategoryId((firstExpense ?? categories[0]).id);
    }
  }, [categories, categoryId]);

  const { startDate, endDate } = computeRange(range, customRange);
  // Which (tag, category) pairs exist in this period — the map both pickers
  // below read. Scoped to the period on purpose: a tag whose transactions
  // all fall outside the range would chart nothing if it were offered.
  const { data: links } = useTagCategoryLinks(startDate, endDate);
  const tagLinks = links?.items;

  // Changing the period can strand a tag that no longer belongs to the
  // selected category (clicking never can — see lib/tagCategoryFilter.ts),
  // so the tag the queries actually use is the reconciled one. Until the map
  // has loaded there is nothing to validate against, and the selection is
  // taken at face value rather than wrongly discarded.
  const effectiveTagId = tagLinks ? reconcileTagSelection(tagLinks, categoryId, tagId) : tagId;
  useEffect(() => {
    if (effectiveTagId !== tagId) setTagId(effectiveTagId);
  }, [effectiveTagId, tagId]);

  const { data: ranking, isLoading: isRankingLoading } = useCategoryRanking(
    "expense",
    startDate,
    endDate,
    effectiveTagId ?? undefined
  );
  const { data: report, isLoading: isReportLoading } = useCategorySpendingReport(
    categoryId,
    startDate,
    endDate,
    effectiveTagId ?? undefined
  );
  const { data: transactions, isLoading: isTransactionsLoading } = useTransactions({
    category_id: categoryId ?? undefined,
    tag_id: effectiveTagId ?? undefined,
    start_date: startDate,
    end_date: endDate,
    sort,
    page,
    page_size: PAGE_SIZE,
  });
  const deleteTransaction = useDeleteTransaction();

  // With a tag selected the category picker only offers the categories that
  // tag was actually used in. null means "no tag, no restriction" — an empty
  // set would mean the opposite, so the two must not be conflated.
  const allowedCategoryIds = tagLinks ? categoryIdsForTag(tagLinks, effectiveTagId) : null;
  const visibleCategories = (categories ?? []).filter(
    (category) => allowedCategoryIds === null || allowedCategoryIds.has(category.id)
  );
  // The mirror image: the tag picker offers the tags used on the selected
  // category. "All tags" is added in the markup and never filtered out — it
  // is the way back out of a narrow pair.
  const tagOptions = tagLinks ? tagsForCategory(tagLinks, categoryId) : [];

  // Hierarchical within each group (a subcategory right under its own
  // parent, indented) — a bare "Sweets" option next to top-level categories
  // reads as if it were one itself. Built from the filtered list, so a
  // subcategory whose parent the tag filter removed is promoted to a root
  // instead of vanishing with it.
  const expenseCategories = buildHierarchicalCategories(
    visibleCategories.filter((category) => category.kind === "expense"),
    language
  );
  const incomeCategories = buildHierarchicalCategories(
    visibleCategories.filter((category) => category.kind === "income"),
    language
  );
  const totalPages = transactions ? Math.max(1, Math.ceil(transactions.total / PAGE_SIZE)) : 1;

  function handleEdit(transaction: Transaction) {
    setEditingTransaction(transaction);
    setModalOpen(true);
  }

  function handleDelete(transaction: Transaction) {
    if (window.confirm(t("transactions.confirmDelete", { description: transaction.description }))) {
      deleteTransaction.mutate(transaction.id);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-1 sm:flex-row sm:items-end">
          <div className="w-full sm:max-w-xs sm:flex-1">
            <Label htmlFor="report-category">{t("reports.categoryLabel")}</Label>
            <Select
              id="report-category"
              value={categoryId ?? ""}
              onChange={(event) => {
                setCategoryId(Number(event.target.value));
                setPage(1);
              }}
            >
              {expenseCategories.length > 0 && (
                <optgroup label={t("reports.expenseGroup")}>
                  {expenseCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {categoryOptionLabel(category)}
                    </option>
                  ))}
                </optgroup>
              )}
              {incomeCategories.length > 0 && (
                <optgroup label={t("reports.incomeGroup")}>
                  {incomeCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {categoryOptionLabel(category)}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </div>
          <div className="w-full sm:max-w-[13rem] sm:flex-1">
            <Label htmlFor="report-tag">{t("reports.tagLabel")}</Label>
            <Select
              id="report-tag"
              value={effectiveTagId ?? ""}
              // No tag has ever been used on this category, so there is
              // nothing to pick — "Нет тегов" says so instead of an empty list.
              disabled={tagOptions.length === 0}
              className="disabled:cursor-not-allowed disabled:opacity-60"
              onChange={(event) => {
                setTagId(event.target.value === "" ? null : Number(event.target.value));
                setPage(1);
              }}
            >
              {tagOptions.length === 0 ? (
                <option value="">{t("reports.tagNone")}</option>
              ) : (
                <>
                  <option value="">{t("reports.tagAll")}</option>
                  {tagOptions.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </>
              )}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <PillSelector
            options={RANGE_OPTIONS}
            value={range}
            onChange={(value) => {
              setRange(value);
              setPage(1);
            }}
          />
          {range === "custom" && (
            <YearRangeSelector
              years={years ?? [now.getFullYear()]}
              fromYear={customRange.fromYear}
              toYear={customRange.toYear}
              onChange={(value) => {
                setCustomRange(value);
                setPage(1);
              }}
            />
          )}
        </div>
      </div>

      <CategorySpendingChart report={report} isLoading={isReportLoading} />

      <CategoryRankingCard
        items={ranking?.items ?? []}
        isLoading={isRankingLoading}
        selectedCategoryId={categoryId}
        onSelectCategory={(id) => {
          setCategoryId(id);
          setPage(1);
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t("reports.transactionsTitle")}</CardTitle>
          {transactions && (
            <span className="text-xs text-text-muted">{t("common.totalCount", { count: transactions.total })}</span>
          )}
        </CardHeader>
        <CardContent>
          <Select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as TransactionSort);
              setPage(1);
            }}
            className="mb-3 sm:w-56"
          >
            <option value="date_desc">{t("transactions.sortDateDesc")}</option>
            <option value="amount_desc">{t("transactions.sortAmountDesc")}</option>
            <option value="amount_asc">{t("transactions.sortAmountAsc")}</option>
          </Select>
          {isTransactionsLoading ? (
            <p className="py-12 text-center text-sm text-text-muted">{t("common.loading")}</p>
          ) : (
            <TransactionsTable items={transactions?.items ?? []} onEdit={handleEdit} onDelete={handleDelete} />
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("common.back")}
              </Button>
              <span className="text-text-muted">{t("common.pageOf", { page, total: totalPages })}</span>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t("common.next")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <TransactionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        transaction={editingTransaction}
      />
    </div>
  );
}
