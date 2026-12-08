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
  // Not persisted, exactly like the Crypto section's own eye toggle: the
  // balance is hidden for as long as someone is looking over your shoulder,
  // and a reload is back to normal.
  const [hidden, setHidden] = useState(false);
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
              {isLoading ? "…" : maskAmount(formatCurrencyExact(totals.total), hidden)}
              <button
                type="button"
                aria-label={hidden ? t("account.showBalance") : t("account.hideBalance")}
                onClick={() => setHidden((previous) => !previous)}
                className="text-text-muted transition-colors hover:text-text-primary"
              >
                {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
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
          <label className="mb-3 flex items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
              className="h-3.5 w-3.5 accent-text-primary"
            />
            {t("account.showArchived")}
          </label>
          {isLoading ? (
            <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
          ) : (
            <AccountList
              items={accounts ?? []}
              onEdit={openEditModal}
              onToggleArchived={handleToggleArchived}
              onDelete={handleDelete}
              hidden={hidden}
            />
          )}
        </CardContent>
      </Card>

      <AccountFormModal open={modalOpen} onClose={() => setModalOpen(false)} account={editingAccount} />
    </div>
  );
}
