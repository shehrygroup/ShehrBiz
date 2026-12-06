"use client";

import { FormEvent, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { Trash2 } from "lucide-react";
import { useLanguage } from "@/contexts/language-context";
import { addTransaction, deleteTransaction, listTransactions } from "./api";
import { ledgerBalance, money, todayIso } from "./calc";
import { TXN_TYPES, type Stakeholder, type StakeholderTxn, type TxnType } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

function txnLabel(type: TxnType, t: {
  typeCapital: string;
  typeInvestment: string;
  typeDrawing: string;
  typePayout: string;
}): string {
  switch (type) {
    case "Capital":
      return t.typeCapital;
    case "Investment":
      return t.typeInvestment;
    case "Drawing":
      return t.typeDrawing;
    case "Payout":
      return t.typePayout;
  }
}

export function LedgerPanel({
  stakeholder,
  onClose,
}: {
  stakeholder: Stakeholder;
  onClose: () => void;
}) {
  const { t, dir } = useLanguage();
  const [txns, setTxns] = useState<StakeholderTxn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  const [txnType, setTxnType] = useState<TxnType>("Capital");
  const [amount, setAmount] = useState("");
  const [txnDate, setTxnDate] = useState("");
  const [notes, setNotes] = useState("");

  const name =
    dir === "rtl" && stakeholder.name_ar ? stakeholder.name_ar : stakeholder.name_en;
  const balance = ledgerBalance(txns);

  useEffect(() => {
    let active = true;
    let cancelled = false;
    const id = window.setTimeout(() => {
      if (cancelled) return;
      setTxnDate((current) => current || todayIso());
      setLoading(true);
      listTransactions(stakeholder.id)
        .then((rows) => {
          if (active) setTxns(rows);
        })
        .catch(() => {
          if (active) setError(t.stakeholders.loadError);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      active = false;
      window.clearTimeout(id);
    };
  }, [stakeholder.id, t.stakeholders.loadError]);

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t.stakeholders.amountRequired);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await addTransaction({
        stakeholder_id: stakeholder.id,
        txn_type: txnType,
        amount: parsed,
        txn_date: txnDate || todayIso(),
        notes,
      });
      setTxns((current) => [saved, ...current]);
      setAmount("");
      setNotes("");
      setTxnType("Capital");
      setTxnDate(todayIso());
      setSaving(false);
    } catch {
      setError(t.stakeholders.txnSaveError);
      setSaving(false);
    }
  }

  async function onDelete(id: string) {
    setError(null);
    const previous = txns;
    setTxns((current) => current.filter((row) => row.id !== id));
    try {
      await deleteTransaction(id);
    } catch {
      setTxns(previous);
      setError(t.stakeholders.txnDeleteError);
    }
  }

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--erp-border)] bg-white shadow-xl"
      >
        <div className="border-b border-[var(--erp-border)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{t.stakeholders.ledgerTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{name}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
            >
              {t.stakeholders.close}
            </button>
          </div>
          <div className="mt-4 rounded-xl border border-[var(--erp-border)] bg-[var(--erp-canvas)] px-4 py-3">
            <p className="text-xs text-slate-500">{t.stakeholders.balance}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--erp-primary)]">
              {money(balance)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t.stakeholders.balanceHint}</p>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <form onSubmit={onAdd} className="grid gap-3 rounded-xl border border-[var(--erp-border)] p-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.stakeholders.txnType}</span>
              <select
                value={txnType}
                onChange={(event) => setTxnType(event.target.value as TxnType)}
                className={fieldClass}
              >
                {TXN_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {txnLabel(type, t.stakeholders)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.stakeholders.amount}</span>
              <input
                required
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.stakeholders.txnDate}</span>
              <input
                type="date"
                required
                value={txnDate}
                onChange={(event) => setTxnDate(event.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.stakeholders.notes}</span>
              <input value={notes} onChange={(event) => setNotes(event.target.value)} className={fieldClass} />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60 sm:col-span-2"
            >
              {saving ? t.common.loading : t.stakeholders.addTxn}
            </button>
          </form>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {loading ? (
            <p className="text-sm text-slate-500">{t.common.loading}</p>
          ) : txns.length === 0 ? (
            <p className="text-sm text-slate-500">{t.stakeholders.emptyTxns}</p>
          ) : (
            <ul className="space-y-2">
              {txns.map((txn) => {
                const credit = txn.txn_type === "Capital" || txn.txn_type === "Investment";
                return (
                  <li
                    key={txn.id}
                    className="flex items-center gap-3 rounded-xl border border-[var(--erp-border)] bg-[var(--erp-canvas)] px-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {txnLabel(txn.txn_type, t.stakeholders)}
                      </p>
                      <p className="text-xs tabular-nums text-slate-500">{txn.txn_date}</p>
                      {txn.notes && <p className="text-xs text-slate-500">{txn.notes}</p>}
                    </div>
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        credit ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {credit ? "+" : "−"}
                      {money(txn.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void onDelete(txn.id)}
                      aria-label={t.stakeholders.deleteTxn}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-red-200 text-red-700"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
