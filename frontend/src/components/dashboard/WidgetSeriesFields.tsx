import { Label, Select } from "@/components/ui/Input";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { buildHierarchicalCategories, categoryOptionLabel } from "@/lib/categoryLabels";
import { useTranslation, type TranslationKey } from "@/lib/i18n";
import type { TransactionType, WidgetMetric, WidgetSeriesInput } from "@/types";

/** One series as the form holds it: select values, "" meaning not chosen. */
export interface SeriesDraft {
  metric: WidgetMetric | "";
  transactionType: TransactionType | "";
  accountId: string;
  categoryId: string;
}

export const EMPTY_SERIES: SeriesDraft = { metric: "", transactionType: "", accountId: "", categoryId: "" };

export function toSeriesDraft(series: WidgetSeriesInput): SeriesDraft {
  return {
    metric: series.metric,
    transactionType: series.transaction_type ?? "",
    accountId: series.account_id ? String(series.account_id) : "",
    categoryId: series.category_id ? String(series.category_id) : "",
  };
}

interface WidgetSeriesFieldsProps {
  /** Prefix for element ids — the form can show several of these at once. */
  idPrefix: string;
  value: SeriesDraft;
  onChange: (value: SeriesDraft) => void;
  allowedMetrics: WidgetMetric[];
  needsTransactionType: boolean;
  /** Line widgets only: the others already break down by category. */
  showCategory: boolean;
}

/** What one series measures. Used once by pie and bar widgets, once per line
 * by line widgets. */
export function WidgetSeriesFields({
  idPrefix,
  value,
  onChange,
  allowedMetrics,
  needsTransactionType,
  showCategory,
}: WidgetSeriesFieldsProps) {
  const { t, language } = useTranslation();
  const { data: accounts } = useAccounts();
  const { data: categories } = useCategories();
  const categoryOptions = buildHierarchicalCategories(
    (categories ?? []).filter((category) => category.kind === value.transactionType),
    language
  );

  return (
    <>
      <div>
        <Label htmlFor={`${idPrefix}-metric`}>{t("dashboard.widgets.metricLabel")}</Label>
        <Select
          id={`${idPrefix}-metric`}
          value={value.metric}
          onChange={(event) => onChange({ ...value, metric: event.target.value as WidgetMetric })}
          required
        >
          <option value="" disabled>
            {t("dashboard.widgets.metricLabel")}
          </option>
          {allowedMetrics.map((m) => (
            <option key={m} value={m}>
              {t(`dashboard.widgets.metric.${m}` as TranslationKey)}
            </option>
          ))}
        </Select>
      </div>

      {needsTransactionType && (
        <div>
          <Label htmlFor={`${idPrefix}-transaction-type`}>{t("dashboard.widgets.transactionTypeLabel")}</Label>
          <Select
            id={`${idPrefix}-transaction-type`}
            value={value.transactionType}
            // Categories belong to one kind, so the picked one can't survive
            // a change of type.
            onChange={(event) =>
              onChange({ ...value, transactionType: event.target.value as TransactionType, categoryId: "" })
            }
            required
          >
            <option value="" disabled>
              {t("dashboard.widgets.transactionTypeLabel")}
            </option>
            <option value="expense">{t("transactions.expense")}</option>
            <option value="income">{t("transactions.income")}</option>
            <option value="transfer">{t("transactions.transfer")}</option>
          </Select>
        </div>
      )}

      {/* Empty for transfers, which have no categories. */}
      {showCategory && categoryOptions.length > 0 && (
        <div>
          <Label htmlFor={`${idPrefix}-category`}>{t("dashboard.widgets.categoryFilterLabel")}</Label>
          <Select
            id={`${idPrefix}-category`}
            value={value.categoryId}
            onChange={(event) => onChange({ ...value, categoryId: event.target.value })}
          >
            <option value="">{t("transactions.allCategories")}</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {categoryOptionLabel(category)}
              </option>
            ))}
          </Select>
        </div>
      )}

      {accounts && accounts.length > 0 && (
        <div>
          <Label htmlFor={`${idPrefix}-account`}>{t("dashboard.widgets.accountFilterLabel")}</Label>
          <Select
            id={`${idPrefix}-account`}
            value={value.accountId}
            onChange={(event) => onChange({ ...value, accountId: event.target.value })}
          >
            <option value="">{t("dashboard.widgets.allAccountsOption")}</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        </div>
      )}
    </>
  );
}
