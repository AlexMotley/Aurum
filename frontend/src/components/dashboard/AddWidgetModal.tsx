import { useEffect, useState } from "react";
import { BarChart3, LineChart as LineChartIcon, PieChart as PieChartIcon, Plus, X, type LucideIcon } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select } from "@/components/ui/Input";
import {
  EMPTY_SERIES,
  toSeriesDraft,
  WidgetSeriesFields,
  type SeriesDraft,
} from "@/components/dashboard/WidgetSeriesFields";
import { useCreateDashboardWidget, useUpdateDashboardWidget, useWidgetTypes } from "@/hooks/useDashboardWidgets";
import { useTranslation, type TranslationKey } from "@/lib/i18n";
import type { DayRange } from "@/lib/dateRange";
import type {
  DashboardWidget,
  DashboardWidgetInput,
  TransactionType,
  WidgetDimension,
  WidgetGranularity,
  WidgetType,
} from "@/types";

interface AddWidgetModalProps {
  open: boolean;
  onClose: () => void;
  year: number;
  month: number;
  /** Period the Dashboard is showing — the saved widget comes back already
   * rendered over it, so it matches the widgets around it on first paint. */
  dayRange?: DayRange;
  /** Present -> edit that widget (same form, pre-filled, PATCH on submit).
   * Absent -> create a new one. */
  widget?: DashboardWidget | null;
}

const CHART_TYPES: WidgetType[] = ["pie", "bar", "line"];
const CHART_TYPE_ICONS: Record<WidgetType, LucideIcon> = { pie: PieChartIcon, bar: BarChart3, line: LineChartIcon };

const EMPTY_FORM = {
  chartType: null as WidgetType | null,
  title: "",
  dimension: "" as WidgetDimension | "",
  granularity: "" as WidgetGranularity | "",
  // Always at least one; only a line widget can grow it.
  series: [EMPTY_SERIES] as SeriesDraft[],
};

/** Progressive disclosure, not a literal multi-step wizard: pick a chart
 * type first, then the field pickers below it appear — driven entirely by
 * that type's manifest entry (services/diagrams.py's allowed_dimensions/
 * allowed_metrics), so a dimension the backend wouldn't accept never even
 * shows up as an option. Same form for create and edit — this component
 * never unmounts (DashboardPage renders it unconditionally, Dialog just
 * hides its content), so the fields are (re)populated from `widget` in an
 * effect keyed on `open`, the same pattern TransactionFormModal uses. */
export function AddWidgetModal({ open, onClose, year, month, dayRange, widget }: AddWidgetModalProps) {
  const { t } = useTranslation();
  const { data: widgetTypes } = useWidgetTypes();
  const createWidget = useCreateDashboardWidget(year, month, dayRange);
  const updateWidget = useUpdateDashboardWidget(year, month, dayRange);
  const isSaving = createWidget.isPending || updateWidget.isPending;

  const [chartType, setChartType] = useState(EMPTY_FORM.chartType);
  const [title, setTitle] = useState(EMPTY_FORM.title);
  const [dimension, setDimension] = useState(EMPTY_FORM.dimension);
  const [granularity, setGranularity] = useState(EMPTY_FORM.granularity);
  const [series, setSeries] = useState(EMPTY_FORM.series);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (widget) {
      setChartType(widget.type);
      setTitle(widget.title);
      setDimension(widget.dimension);
      setGranularity(widget.granularity ?? "");
      setSeries(widget.series.map(toSeriesDraft));
    } else {
      setChartType(EMPTY_FORM.chartType);
      setTitle(EMPTY_FORM.title);
      setDimension(EMPTY_FORM.dimension);
      setGranularity(EMPTY_FORM.granularity);
      setSeries(EMPTY_FORM.series);
    }
    setError(null);
  }, [open, widget]);

  const manifest = widgetTypes?.find((entry) => entry.type === chartType);
  const needsTransactionType = dimension !== "" && dimension !== "type";

  const canHaveSeveralSeries = (manifest?.max_series ?? 1) > 1;

  function updateSeries(index: number, value: SeriesDraft) {
    setSeries((current) => current.map((item, i) => (i === index ? value : item)));
  }

  function handleClose() {
    onClose();
  }

  function handleSelectChartType(type: WidgetType) {
    setChartType(type);
    // A dimension/metric valid for the previous type may not be valid for
    // the new one (Line only ever offers "total") — clear rather than carry
    // over a now-invalid selection.
    // When there is only one possible dimension, it's picked right away.
    const allowed = widgetTypes?.find((entry) => entry.type === type)?.allowed_dimensions ?? [];
    setDimension(allowed.length === 1 ? allowed[0] : "");
    setSeries(EMPTY_FORM.series);
    setGranularity("");
    setError(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!chartType || !dimension) return;
    if (!title.trim()) {
      setError(t("dashboard.widgets.errorTitle"));
      return;
    }
    if (needsTransactionType && series.some((item) => !item.transactionType)) {
      setError(t("dashboard.widgets.errorTransactionType"));
      return;
    }
    if (manifest?.needs_granularity && !granularity) {
      setError(t("dashboard.widgets.errorGranularity"));
      return;
    }

    const payload: DashboardWidgetInput = {
      type: chartType,
      title: title.trim(),
      dimension,
      granularity: manifest?.needs_granularity ? (granularity as WidgetGranularity) : null,
      // Every select above is `required`, so an unset metric can't get here.
      series: series.flatMap((item) =>
        item.metric
          ? {
              metric: item.metric,
              transaction_type: needsTransactionType ? (item.transactionType as TransactionType) : null,
              account_id: item.accountId ? Number(item.accountId) : null,
              category_id: item.categoryId ? Number(item.categoryId) : null,
            }
          : []
      ),
    };
    try {
      if (widget) {
        await updateWidget.mutateAsync({ id: widget.id, input: payload });
      } else {
        await createWidget.mutateAsync(payload);
      }
    } catch {
      setError(t("dashboard.widgets.errorSaving"));
      return;
    }
    handleClose();
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={widget ? t("dashboard.widgets.editModalTitle") : t("dashboard.widgets.modalTitle")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label>{t("dashboard.widgets.chartTypeLabel")}</Label>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {CHART_TYPES.map((type) => {
              const Icon = CHART_TYPE_ICONS[type];
              const selected = chartType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleSelectChartType(type)}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border p-3 text-xs transition-colors ${
                    selected
                      ? "border-text-primary bg-surface-2 text-text-primary"
                      : "border-border text-text-muted hover:bg-surface-2"
                  }`}
                >
                  <Icon size={20} />
                  {t(`dashboard.widgets.chartType.${type}` as TranslationKey)}
                </button>
              );
            })}
          </div>
        </div>

        {manifest && (
          <>
            <div>
              <Label htmlFor="widget-title">{t("dashboard.widgets.titleLabel")}</Label>
              <Input
                id="widget-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("dashboard.widgets.titlePlaceholder")}
                required
              />
            </div>

            <div>
              <Label htmlFor="widget-dimension">{t("dashboard.widgets.dimensionLabel")}</Label>
              <Select
                id="widget-dimension"
                value={dimension}
                onChange={(event) => setDimension(event.target.value as WidgetDimension)}
                required
              >
                <option value="" disabled>
                  {t("dashboard.widgets.dimensionLabel")}
                </option>
                {manifest.allowed_dimensions.map((dim) => (
                  <option key={dim} value={dim}>
                    {t(`dashboard.widgets.dimension.${dim}` as TranslationKey)}
                  </option>
                ))}
              </Select>
            </div>

            {manifest.needs_granularity && (
              <div>
                <Label htmlFor="widget-granularity">{t("dashboard.widgets.granularityLabel")}</Label>
                <Select
                  id="widget-granularity"
                  value={granularity}
                  onChange={(event) => setGranularity(event.target.value as WidgetGranularity)}
                  required
                >
                  <option value="" disabled>
                    {t("dashboard.widgets.granularityLabel")}
                  </option>
                  <option value="day">{t("dashboard.widgets.granularity.day")}</option>
                  <option value="week">{t("dashboard.widgets.granularity.week")}</option>
                  <option value="month">{t("dashboard.widgets.granularity.month")}</option>
                </Select>
              </div>
            )}

            {series.map((item, index) => {
              const fields = (
                <WidgetSeriesFields
                  key={index}
                  idPrefix={`widget-series-${index}`}
                  value={item}
                  onChange={(value) => updateSeries(index, value)}
                  allowedMetrics={manifest.allowed_metrics}
                  needsTransactionType={needsTransactionType}
                  showCategory={chartType === "line"}
                />
              );
              // A frame and a number only help once there are several.
              if (series.length === 1) return fields;
              return (
                <fieldset key={index} className="space-y-3 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-text-primary">
                      {t("dashboard.widgets.series.title", { number: index + 1 })}
                    </span>
                    <button
                      type="button"
                      aria-label={t("dashboard.widgets.series.remove", { number: index + 1 })}
                      onClick={() => setSeries((current) => current.filter((_, i) => i !== index))}
                      className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-danger"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  {fields}
                </fieldset>
              );
            })}

            {canHaveSeveralSeries && series.length < manifest.max_series && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                // Same metric as the previous one: comparing like with like is
                // the usual reason to add a series.
                onClick={() =>
                  setSeries((current) => [...current, { ...EMPTY_SERIES, metric: current[current.length - 1].metric }])
                }
              >
                <Plus size={16} />
                {t("dashboard.widgets.series.add")}
              </Button>
            )}
          </>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={handleClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!chartType || !dimension || series.some((item) => !item.metric) || isSaving}>
            {widget ? t("dashboard.widgets.saveEditButton") : t("dashboard.widgets.saveButton")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
