"use client";

import { FormEvent, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import { PhotoField } from "@/components/media/photo-field";
import { deleteR2Object, uploadEntityImage } from "@/lib/r2/upload-client";
import { currentExpenseDate, saveExpense, updateExpenseReceipt } from "./api";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_METHODS,
  type Expense,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type ShopRef,
} from "./types";
import { categoryLabel, methodLabel } from "./labels";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-900";

export function ExpenseFormDialog({
  expense,
  shops,
  fixedStoreId,
  lockDateToToday,
  onClose,
  onSaved,
}: {
  expense: Expense | null;
  shops: ShopRef[];
  fixedStoreId?: string;
  lockDateToToday?: boolean;
  onClose: () => void;
  onSaved: (expense: Expense) => void;
}) {
  const { t, dir } = useLanguage();
  const [storeId, setStoreId] = useState(fixedStoreId ?? expense?.store_id ?? shops[0]?.id ?? "");
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "Other");
  const [method, setMethod] = useState<ExpensePaymentMethod>(
    expense?.payment_method ?? "Cash",
  );
  const [expenseDate, setExpenseDate] = useState(expense?.expense_date ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [pendingReceiptExpense, setPendingReceiptExpense] = useState<Expense | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  async function uploadReceipt(saved: Expense, file: File): Promise<Expense> {
    const key = await uploadEntityImage({
      file,
      prefix: "receipts",
      entityId: saved.id,
      filename: `receipt-${Date.now()}.webp`,
      preset: "document",
    });
    const updated = await updateExpenseReceipt(saved.id, key);
    if (!fixedStoreId && saved.receipt_key && saved.receipt_key !== key) {
      await deleteR2Object(saved.receipt_key);
    }
    return updated;
  }

  useEffect(() => {
    if (expenseDate) return;
    let active = true;
    currentExpenseDate()
      .then((today) => {
        if (active) setExpenseDate(today);
      })
      .catch(() => {
        if (active) setError(t.expenses.loadError);
      });
    return () => {
      active = false;
    };
  }, [expenseDate, t.expenses.loadError]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pendingReceiptExpense) {
      if (!receiptFile) {
        setError(t.expenses.receiptRequired);
        return;
      }
      setSaving(true);
      setError(null);
      try {
        const saved = await uploadReceipt(pendingReceiptExpense, receiptFile);
        setPendingReceiptExpense(null);
        setReceiptFile(null);
        onSaved(saved);
      } catch {
        setError(t.expenses.receiptError);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!storeId) {
      setError(t.expenses.shopRequired);
      return;
    }
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed < 0 || amount.trim() === "") {
      setError(t.expenses.amountInvalid);
      return;
    }

    setSaving(true);
    setError(null);
    let expenseSaved = false;
    try {
      const saved = await saveExpense(
        {
          store_id: storeId,
          category,
          expense_date: expenseDate,
          payment_method: method,
          amount: parsed,
          notes,
        },
        expense?.id,
      );
      expenseSaved = true;
      if (!receiptFile) {
        onSaved(saved);
        return;
      }

      setPendingReceiptExpense(saved);
      const savedWithReceipt = await uploadReceipt(saved, receiptFile);
      setPendingReceiptExpense(null);
      setReceiptFile(null);
      onSaved(savedWithReceipt);
    } catch {
      setError(expenseSaved ? t.expenses.receiptError : t.expenses.saveError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        data-testid="expense-form-dialog"
        onSubmit={onSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {expense ? t.expenses.edit : t.expenses.add}
        </h2>

        <div className="mt-4 space-y-3">
          <PhotoField
            objectKey={pendingReceiptExpense?.receipt_key ?? expense?.receipt_key}
            pendingFile={receiptFile}
            onPick={setReceiptFile}
            preset="document"
            label={t.expenses.receipt}
            pendingLabel={t.expenses.receiptPending}
            uploadLabel={t.expenses.receiptUpload}
            changeLabel={t.expenses.receiptChange}
          />

          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-900">{t.expenses.shop}</span>
            <select
              required
              disabled={Boolean(fixedStoreId) || Boolean(expense) || Boolean(pendingReceiptExpense)}
              value={storeId}
              onChange={(event) => setStoreId(event.target.value)}
              className={fieldClass}
            >
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.store_code ? `${shop.store_code} · ` : ""}
                  {dir === "rtl" && shop.name_ar ? shop.name_ar : shop.name_en}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.expenses.date}</span>
            <input
              type="date"
              required={!lockDateToToday}
              disabled={lockDateToToday || Boolean(pendingReceiptExpense)}
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
              className={`${fieldClass} tabular-nums`}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.expenses.category}</span>
            <select
              value={category}
              disabled={Boolean(pendingReceiptExpense)}
              onChange={(event) => setCategory(event.target.value as ExpenseCategory)}
              className={fieldClass}
            >
              {EXPENSE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {categoryLabel(item, t.expenses)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.expenses.method}</span>
            <select
              value={method}
              disabled={Boolean(pendingReceiptExpense)}
              onChange={(event) => setMethod(event.target.value as ExpensePaymentMethod)}
              className={fieldClass}
            >
              {EXPENSE_METHODS.map((item) => (
                <option key={item} value={item}>
                  {methodLabel(item, t.expenses)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.expenses.amount}</span>
            <input
              required
              inputMode="decimal"
              data-testid="expense-amount"
              value={amount}
              disabled={Boolean(pendingReceiptExpense)}
              onChange={(event) => setAmount(event.target.value)}
              className={`${fieldClass} tabular-nums`}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.expenses.notes}</span>
            <textarea
              data-testid="expense-notes"
              value={notes}
              disabled={Boolean(pendingReceiptExpense)}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              className="w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 py-2 text-base outline-none ring-[var(--erp-primary)] focus:ring-2"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.expenses.cancel}
          </button>
          <button
            type="submit"
            data-testid="expense-save"
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving
              ? t.common.loading
              : pendingReceiptExpense
                ? t.expenses.retryReceipt
                : t.expenses.save}
          </button>
        </div>
      </form>
    </div>
  );
}
