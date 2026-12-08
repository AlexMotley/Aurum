import { useState } from "react";
import { Eye, EyeOff, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AccountList } from "@/components/accounts/AccountList";
import { AccountFormModal } from "@/components/accounts/AccountFormModal";
import { useAccounts, useDeleteAccount, useUpdateAccount } from "@/hooks/useAccounts";
import { activeAccountsTotal } from "@/lib/accountTotals";
import { formatCurrencyExact, maskAmount } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { Account, AccountWithBalance } from "@/types";

export function AccountsPage() {
  const { t } = useTranslation();
  const [showArchived, setShowArchived] = useState(false);
  // Two independent toggles, neither persisted — exactly like the Crypto
  // section's eye: hidden for as long as someone is looking over your
  // shoulder, and a reload is back to the defaults.
  //
  // The headline total starts hidden because it is the one figure worth
  // nothing to the user and everything to a passer-by. The per-account
  // balances start visible because that is the column you check against a
  // bank statement.
  const [totalHidden, setTotalHidden] = useState(true);
  const [listHidden, setListHidden] = useState(false);
  const { data: accounts, isLoading } = useAccounts(showArchived);
  const updateAccount = useUpdateAccount();
  const deleteAccount = useDeleteAccount();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);

  // Always the active accounts, whatever the "show archived" toggle is
  // doing to the list below — see lib/accountTotals.ts.
  const totals = activeAccountsTotal(accounts ?? []);

  function openCreateModal() {
    setEditingAccount(null);
    setModalOpen(true);
  }

  function openEditModal(account: Account) {
    setEditingAccount(account);
    setModalOpen(true);
  }

  function handleToggleArchived(account: AccountWithBalance) {
    updateAccount.mutate({ id: account.id, input: { is_archived: !account.is_archived } });
  }

  function handleDelete(account: AccountWithBalance) {
    if (window.confirm(t("account.confirmDelete", { name: account.name }))) {
      deleteAccount.mutate(account.id);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="items-start">
          <div className="min-w-0">
            <CardTitle>{t("nav.accounts")}</CardTitle>
            <p
              className="mt-1.5 flex items-center gap-2 text-2xl font-semibold tabular-nums sm:text-[28px]"
              // Negative reads as danger, the same rule each row's own
              // balance follows in AccountList.
              style={{ color: totals.total < 0 ? "var(--danger)" : "var(--text-primary)" }}
            >
              {isLoading ? "…" : maskAmount(formatCurrencyExact(totals.total), totalHidden)}
              <button
                type="button"
                aria-label={totalHidden ? t("account.showBalance") : t("account.hideBalance")}
                onClick={() => setTotalHidden((previous) => !previous)}
                className="text-text-muted transition-colors hover:text-text-primary"
              >
                {totalHidden ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </p>
            <p className="mt-1 text-xs text-text-muted">{t("account.totalActiveCaption")}</p>
            {totals.currencies.length > 1 && (
              // Said out loud rather than hidden: the app holds no exchange
              // rates, so a mixed total is a sum of face values. Only shows
              // up when more than one currency is actually involved.
              <p className="mt-0.5 text-xs text-text-muted">
                {t("account.totalMixedCurrency", { currencies: totals.currencies.join(", ") })}
              </p>
            )}
          </div>
          <Button onClick={openCreateModal} className="shrink-0">
            <Plus size={16} />
            {t("common.add")}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-text-muted">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
                className="h-3.5 w-3.5 accent-text-primary"
              />
              {t("account.showArchived")}
            </label>
            {/* Labelled, unlike the total's bare eye: that one is next to
                the number it hides, this one has to say which amounts it
                means. */}
            <button
              type="button"
              onClick={() => setListHidden((previous) => !previous)}
              aria-pressed={listHidden}
              className="flex shrink-0 items-center gap-1.5 text-xs text-text-muted transition-colors hover:text-text-primary"
            >
              {listHidden ? <EyeOff size={14} /> : <Eye size={14} />}
              {listHidden ? t("account.showBalances") : t("account.hideBalances")}
            </button>
          </div>
          {isLoading ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
          ) : (
            <AccountList
              items={accounts ?? []}
              onEdit={openEditModal}
              onToggleArchived={handleToggleArchived}
              onDelete={handleDelete}
              hidden={listHidden}
            />
          )}
        </CardContent>
      </Card>

      <AccountFormModal open={modalOpen} onClose={() => setModalOpen(false)} account={editingAccount} />
    </div>
  );
}
