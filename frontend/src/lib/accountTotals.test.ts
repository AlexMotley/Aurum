import { describe, expect, it } from "vitest";
import { activeAccountsTotal } from "@/lib/accountTotals";

function account(balance: string, is_archived = false, currency = "RUB") {
  return { balance, is_archived, currency };
}

describe("activeAccountsTotal", () => {
  it("adds up the active accounts", () => {
    const result = activeAccountsTotal([account("100.50"), account("200.25"), account("0.25")]);
    expect(result.total).toBeCloseTo(301);
    expect(result.count).toBe(3);
  });

  it("leaves archived accounts out even when the list is showing them", () => {
    // The page can display archived accounts; the headline figure must not
    // count them, or archiving would stop meaning anything.
    const result = activeAccountsTotal([account("100"), account("900", true)]);
    expect(result.total).toBe(100);
    expect(result.count).toBe(1);
  });

  it("subtracts negative balances rather than ignoring them", () => {
    // Credit cards and overdrafts are stored negative.
    expect(activeAccountsTotal([account("500"), account("-200")]).total).toBe(300);
  });

  it("reports one currency when every account shares it", () => {
    expect(activeAccountsTotal([account("1"), account("2")]).currencies).toEqual(["RUB"]);
  });

  it("reports every currency involved, so the page can admit the mix", () => {
    const result = activeAccountsTotal([
      account("100", false, "RUB"),
      account("50", false, "USD"),
      account("10", false, "RUB"),
    ]);
    expect(result.currencies).toEqual(["RUB", "USD"]);
    // Still added at face value — the app holds no exchange rates and the
    // list beside it formats every balance in the app's own currency.
    expect(result.total).toBe(160);
  });

  it("ignores the currency of an archived account", () => {
    // A mixed-currency warning must not fire over an account that isn't
    // in the total.
    const result = activeAccountsTotal([account("100", false, "RUB"), account("50", true, "USD")]);
    expect(result.currencies).toEqual(["RUB"]);
  });

  it("returns a zero total for no accounts at all", () => {
    expect(activeAccountsTotal([])).toEqual({ total: 0, count: 0, currencies: [] });
  });

  it("returns zero when every account is archived", () => {
    const result = activeAccountsTotal([account("100", true), account("200", true)]);
    expect(result).toEqual({ total: 0, count: 0, currencies: [] });
  });
});
