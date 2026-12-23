"use client";

import { useEffect, useState } from "react";

import { fetchBalances, type BalanceRow } from "@/engine/client";

/** Rupees per US dollar, for the rough ₹ figure next to prices (2026-12-19). */
export const INR_PER_USD = 87;

/** "$0.32" — cents always shown, more places only below one cent. */
export function dollars(amount: number): string {
  const places = amount > 0 && amount < 0.01 ? 3 : 2;
  return `$${amount.toFixed(places)}`;
}

/** A run's recorded cost without rounding away fractions of a cent: "$0.025", "$0.32", "$1.20". */
export function exactDollars(amount: number): string {
  if (amount >= 1 || amount <= 0) return `$${amount.toFixed(2)}`;
  const cents = amount.toFixed(2);
  const fine = String(Number(amount.toFixed(4)));
  return `$${fine.length > cents.length ? fine : cents}`;
}

export const rupees = (amount: number) => `₹${Math.round(amount * INR_PER_USD).toLocaleString("en-IN")}`;

/** Fired after a run is sent and after it settles, so the balance re-reads straight away. */
export const BALANCE_EVENT = "gs:balance";
export const refreshBalance = () => window.dispatchEvent(new Event(BALANCE_EVENT));

/** Balances of connected accounts; re-read on every run, on focus, and every 30 s while the tab is visible. */
export function useBalances(connectionKey: string): BalanceRow[] | null {
  const [rows, setRows] = useState<BalanceRow[] | null>(null);
  useEffect(() => {
    let stale = false;
    let inFlight = false;
    const read = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        const next = await fetchBalances();
        if (!stale) setRows(next);
      } catch {
        // keep the last good value
      } finally {
        inFlight = false;
      }
    };
    void read();
    const again = () => void read();
    // WaveSpeed settles the charge a moment after a run starts, so read twice.
    const afterRun = () => {
      again();
      window.setTimeout(again, 4000);
    };
    const timer = window.setInterval(again, 30_000);
    window.addEventListener(BALANCE_EVENT, afterRun);
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      stale = true;
      window.clearInterval(timer);
      window.removeEventListener(BALANCE_EVENT, afterRun);
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [connectionKey]);
  return rows;
}
