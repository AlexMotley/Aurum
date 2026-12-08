/** What the Accounts page shows above the list: one balance for everything
 * the user still uses.
 *
 * Archived accounts are left out even while the list below is showing them
 * (the page has a "show archived" toggle) — an archived account is one the
 * user has stopped counting, so folding it back into the headline figure
 * would contradict the act of archiving it. */
export interface ActiveAccountsTotal {
  /** Sum of every non-archived balance. Can be negative: credit cards and
   * overdrafts are stored as negative balances. */
  total: number;
  /** How many accounts went into it. */
  count: number;
  /** The distinct currencies those accounts are denominated in, sorted.
   * More than one means the sum mixes them — see the note below. */
  currencies: string[];
}

interface AccountLike {
  balance: string | number;
  is_archived: boolean;
  currency: string;
}

/** Totals the active accounts.
 *
 * Balances are added at face value, with no conversion. That is not a
 * shortcut taken here: the app has no exchange rates anywhere, and every
 * amount in it is already displayed in the one currency from Settings —
 * the account list itself formats a USD account's balance with the app's
 * symbol. So this total is exactly the sum of the column beside it, which
 * is the number a user adds up by hand to check. `currencies` is returned
 * so the page can say out loud when more than one is involved rather than
 * passing the mix off as a single figure. */
export function activeAccountsTotal(accounts: AccountLike[]): ActiveAccountsTotal {
  const active = accounts.filter((account) => !account.is_archived);
  const total = active.reduce((sum, account) => sum + Number(account.balance), 0);
  const currencies = [...new Set(active.map((account) => account.currency))].sort();
  return { total, count: active.length, currencies };
}
