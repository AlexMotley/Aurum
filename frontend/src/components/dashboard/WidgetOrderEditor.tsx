import { useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChartColumn, ChartLine, ChartPie, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useReorderDashboardWidgets } from "@/hooks/useDashboardWidgets";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { applyWidgetOrder, isSameOrder } from "@/lib/widgetOrder";
import type { DashboardWidget } from "@/types";

const TYPE_ICONS = { pie: ChartPie, bar: ChartColumn, line: ChartLine };

// The list is one column, so sideways movement means nothing.
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function WidgetOrderRow({ widget, disabled }: { widget: DashboardWidget; disabled: boolean }) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
    disabled,
  });
  const TypeIcon = TYPE_ICONS[widget.type];

  return (
    <li
      ref={setNodeRef}
      // Translate, not Transform: the latter also scales the row.
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-lg border border-border bg-surface-1 pr-3",
        isDragging && "relative z-10 shadow-md"
      )}
    >
      {/* Only the handle starts a drag. touch-none keeps the browser from
          scrolling the page instead, while a swipe anywhere else on the row
          still scrolls as usual. */}
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={t("dashboard.widgets.reorder.handleLabel", { title: widget.title })}
        className={cn(
          "flex h-11 w-11 shrink-0 touch-none items-center justify-center text-text-muted hover:text-text-primary",
          isDragging ? "cursor-grabbing" : "cursor-grab"
        )}
      >
        <GripVertical size={18} />
      </button>
      <TypeIcon size={16} className="shrink-0 text-text-muted" />
      <span className="min-w-0 truncate text-sm text-text-primary">{widget.title}</span>
    </li>
  );
}

interface WidgetOrderEditorProps {
  widgets: DashboardWidget[];
  onClose: () => void;
}

/** Stands in for the widget grid while the user rearranges it: titles only,
 * so there are no charts to redraw on every move and no chart tooltips
 * competing with the drag. The order stays a local draft until "Done" sends
 * it in a single request. */
export function WidgetOrderEditor({ widgets, onClose }: WidgetOrderEditorProps) {
  const { t } = useTranslation();
  const reorder = useReorderDashboardWidgets();
  const [draftIds, setDraftIds] = useState(() => widgets.map((widget) => widget.id));
  // Reconciled on every render: the widget list can be refetched mid-edit.
  const rows = applyWidgetOrder(widgets, draftIds);
  const rowIds = rows.map((widget) => widget.id);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    setDraftIds(arrayMove(rowIds, rowIds.indexOf(Number(active.id)), rowIds.indexOf(Number(over.id))));
  }

  function handleSave() {
    if (isSameOrder(rowIds, widgets.map((widget) => widget.id))) {
      onClose();
      return;
    }
    reorder.mutate(rowIds, { onSuccess: onClose });
  }

  // dnd-kit's built-in screen reader texts are English only.
  const describe = (id: UniqueIdentifier, position: UniqueIdentifier = id) => ({
    title: rows.find((widget) => widget.id === id)?.title ?? "",
    position: rowIds.indexOf(Number(position)) + 1,
    total: rowIds.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("dashboard.widgets.reorder.picked", describe(active.id)),
    onDragOver: ({ active, over }) =>
      over ? t("dashboard.widgets.reorder.moved", describe(active.id, over.id)) : undefined,
    onDragEnd: ({ active, over }) => t("dashboard.widgets.reorder.dropped", describe(active.id, over?.id)),
    onDragCancel: ({ active }) => t("dashboard.widgets.reorder.cancelled", describe(active.id)),
  };

  return (
    <Card>
      <CardContent className="space-y-4 pt-4 sm:pt-5">
        <p className="text-sm text-text-muted">{t("dashboard.widgets.reorder.hint")}</p>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[verticalOnly]}
          onDragEnd={handleDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t("dashboard.widgets.reorder.instructions") },
          }}
        >
          <SortableContext items={rowIds} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {rows.map((widget) => (
                <WidgetOrderRow key={widget.id} widget={widget} disabled={reorder.isPending} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>

        {reorder.isError && <p className="text-sm text-danger">{t("dashboard.widgets.reorder.error")}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={reorder.isPending}>
            {t("common.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={reorder.isPending || rows.length === 0}>
            {reorder.isPending ? t("common.saving") : t("dashboard.widgets.reorder.done")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
