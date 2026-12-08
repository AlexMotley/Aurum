import { useState } from "react";
import { ArrowLeftRight, CalendarSearch, Pencil, SquareDivide, StickyNote, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { getCategoryIcon } from "@/lib/icons";
import { formatCurrencyExact, formatTransactionDate } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { categoryPath, translateCategoryName } from "@/lib/categoryLabels";
import { useCategories } from "@/hooks/useCategories";
import { useAccounts } from "@/hooks/useAccounts";
import type { Transaction } from "@/types";

interface TransactionsTableProps {
  items: Transaction[];
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  /** Present only while showing search results, which span every month —
   * lets a row's date carry the year and offers a way to jump back to
   * browsing that transaction's month instead of just listing it flat. */
  onJumpToMonth?: (transaction: Transaction) => void;
  /** Drops each row's own date, for the Transactions page's per-day cards
   * where the card's heading already names the day. Left off everywhere
   * else (Reports' flat list), where a row without its date is undatable. */
  hideDate?: boolean;
}

export function TransactionsTable({ items, onEdit, onDelete, onJumpToMonth, hideDate }: TransactionsTableProps) {
  const { t } = useTranslation();
  const { data: categories } = useCategories();
  // Archived accounts included: a transfer can point at one, and its name
  // is still what the row has to show.
  const { data: accounts } = useAccounts(true);
  const [noteTransaction, setNoteTransaction] = useState<Transaction | null>(null);

  if (items.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-text-muted">
        {onJumpToMonth ? t("transactions.searchNoneFound") : t("transactions.noneFound")}
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y divide-gridline">
        {items.map((tx) => {
          const isTransfer = tx.type === "transfer";
          const isExpense = tx.type === "expense";
          const isSplit = tx.splits.length > 0;
          const Icon = isTransfer ? ArrowLeftRight : isSplit ? SquareDivide : getCategoryIcon(tx.category?.icon);
          const color = isTransfer || isSplit ? "var(--text-muted)" : tx.category?.color ?? "var(--text-muted)";
          // Where a transfer went. The account filter matches a transfer
          // from either side now (see routes/transactions.py), so a row
          // showing only tx.account.name would leave incoming and outgoing
          // transfers looking identical in a filtered list.
          const transferTargetName =
            isTransfer && tx.transfer_account_id !== null
              ? accounts?.find((account) => account.id === tx.transfer_account_id)?.name
              : undefined;
          const categoryLabel = isSplit
            ? tx.splits.map((split) => (split.category ? translateCategoryName(split.category.name) : "?")).join(" + ")
            : tx.category
              ? categoryPath(tx.category, categories)
              : null;
          const transferSuffix =
            isTransfer && tx.transfer_account_id
              ? transferTargetName
                ? ` → ${transferTargetName}`
                : // Accounts still loading, or the destination is gone:
                  // the generic "→ transfer" marker, as before.
                  ` ${t("transactions.transferSuffix")}`
              : "";
          // Collected and joined rather than concatenated with separators
          // written in by hand: dropping the leading date must not leave a
          // stray " · " at the front, and an absent category or tag list
          // must not leave one in the middle.
          const subtitleParts = [
            ...(hideDate ? [] : [formatTransactionDate(tx.date, Boolean(onJumpToMonth))]),
            `${tx.account.name}${transferSuffix}`,
            ...(categoryLabel ? [categoryLabel] : []),
            ...(tx.tags.length > 0 ? [tx.tags.map((tag) => tag.name).join(", ")] : []),
          ];

          return (
            <li key={tx.id} className="group flex items-center gap-3 py-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: typeof color === "string" && color.startsWith("#") ? `${color}26` : "var(--surface-2)" }}
              >
                <Icon size={16} style={{ color }} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text-primary">{tx.description}</span>
                <span className="block truncate text-xs text-text-muted">{subtitleParts.join(" · ")}</span>
              </span>

              <span
                className={`shrink-0 text-sm font-medium tabular-nums ${
                  isTransfer ? "text-text-muted" : isExpense ? "text-text-primary" : "text-success"
                }`}
              >
                {isTransfer ? "" : isExpense ? "-" : "+"}
                {formatCurrencyExact(tx.amount)}
              </span>

              <span className="flex shrink-0 gap-1">
                {onJumpToMonth && (
                  <button
                    type="button"
                    aria-label={t("transactions.jumpToMonth")}
                    onClick={() => onJumpToMonth(tx)}
                    className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
                  >
                    <CalendarSearch size={15} />
                  </button>
                )}
                {tx.notes && (
                  <button
                    type="button"
                    aria-label={t("transactions.viewNote")}
                    onClick={() => setNoteTransaction(tx)}
                    className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
                  >
                    <StickyNote size={15} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t("common.edit")}
                  onClick={() => onEdit(tx)}
                  className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  aria-label={t("common.delete")}
                  onClick={() => onDelete(tx)}
                  className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-danger"
                >
                  <Trash2 size={15} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={noteTransaction !== null}
        onClose={() => setNoteTransaction(null)}
        title={t("transactions.noteDialogTitle")}
      >
        <p className="whitespace-pre-wrap text-sm text-text-primary">{noteTransaction?.notes}</p>
      </Dialog>
    </>
  );
}
