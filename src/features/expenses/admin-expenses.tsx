"use client";

import { useCallback, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ListPager } from "@/components/list-pager";
import { PrivateR2Image } from "@/components/media/private-r2-image";
import { useLanguage } from "@/contexts/language-context";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import { deleteExpense, listExpenses, listExpensesForExport, listShops } from "./api";
import { money } from "./calc";
import { ExpenseFormDialog } from "./expense-form-dialog";
import { categoryLabel, methodLabel } from "./labels";
import type { Expense, ExpenseMethod, ShopRef } from "./types";

export function AdminExpenses() {
  const { t, dir } = useLanguage();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shops, setShops] = useState<ShopRef[]>([]);
  const [storeFilter, setStoreFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Expense | "new" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportRows, setExportRows] = useState<Expense[]>([]);
  const [exportTruncated, setExportTruncated] = useState(false);
  const {
    ready: exportReady,
    error: exportError,
    begin: beginExportLoad,
    loaded: markExportLoaded,
    fail: markExportFailed,
  } = useExportLoadState();
  const [exportTick, setExportTick] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    let active = true;
    listShops()
      .then((shopRows) => {
        if (active) setShops(shopRows);
      })
      .catch(() => {
        /* shop filter stays empty */
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listExpenses({
        storeId: storeFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        q: query,
      });
      setExpenses(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.expenses.loadError);
      setExpenses([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [storeFilter, fromDate, toDate, page, query, t.expenses.loadError]);

  useEffect(() => {
    let cancelled = false;
    const id = window.setTimeout(() => {
      if (!cancelled) void load();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [load]);

  useEffect(() => {
    let active = true;
    beginExportLoad();
    listExpensesForExport({
      storeId: storeFilter || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      q: query,
    })
      .then((result) => {
        if (!active) return;
        setExportRows(result.rows);
        setExportTruncated(result.truncated);
        markExportLoaded();
      })
      .catch(() => {
        if (!active) return;
        setExportRows([]);
        setExportTruncated(false);
        markExportFailed();
      });
    return () => {
      active = false;
    };
  }, [beginExportLoad, markExportFailed, markExportLoaded, storeFilter, fromDate, toDate, query, exportTick]);

  const hasFilters = Boolean(
    query.trim() || storeFilter || fromDate || toDate,
  );

  useRegisterPageExport(
    () => {
      if (!exportReady) return null;
      let total = 0;
      const rows = exportRows.map((row) => {
        total += Number(row.amount) || 0;
        return {
          date: row.expense_date,
          shop: row.store?.name_en ?? "",
          category: categoryLabel(row.category, t.expenses),
          method: row.payment_method
            ? methodLabel(row.payment_method as ExpenseMethod, t.expenses)
            : "",
          amount: money(row.amount),
          notes: row.notes ?? "",
        };
      });
      const filterBits = [
        storeFilter ? "store" : null,
        fromDate || toDate ? "date range" : null,
        query.trim() ? "search" : null,
      ].filter(Boolean);
      return {
        title: t.admin.menu.expenses,
        filename: "expenses-report",
        subtitle: `${rows.length} row(s)${filterBits.length ? ` · Filters: ${filterBits.join(", ")}` : ""}`,
        summary: [
          { label: "Rows", value: String(rows.length) },
          { label: t.expenses.amount, value: money(total) },
        ],
        columns: [
          { key: "date", header: t.expenses.date },
          { key: "shop", header: t.expenses.shop, weight: 1.3 },
          { key: "category", header: t.expenses.category },
          { key: "method", header: t.expenses.method },
          { key: "amount", header: t.expenses.amount, align: "right" },
          { key: "notes", header: t.expenses.notes, weight: 1.4 },
        ],
        rows,
        totals: {
          date: "Totals",
          shop: String(rows.length),
          category: "",
          method: "",
          amount: money(total),
          notes: "",
        },
      };
    },
    undefined,
    () => exportError,
  );

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteExpense(deleteTarget.id);
      setDeleteTarget(null);
      setExportTick((n) => n + 1);
      void load();
    } catch {
      setError(t.expenses.archiveError);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <label className="block min-w-0 flex-1 space-y-1.5">
          <span className="text-sm font-semibold text-slate-900">{t.expenses.shop}</span>
          <select
            value={storeFilter}
            onChange={(event) => {
              setStoreFilter(event.target.value);
              setPage(1);
            }}
            className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2"
          >
            <option value="">{t.expenses.allShops}</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-slate-900">{t.expenses.from}</span>
          <input
            type="date"
            value={fromDate}
            onChange={(event) => {
              setFromDate(event.target.value);
              setPage(1);
            }}
            className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base outline-none ring-[var(--erp-primary)] focus:ring-2 lg:w-40"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-slate-900">{t.expenses.to}</span>
          <input
            type="date"
            value={toDate}
            onChange={(event) => {
              setToDate(event.target.value);
              setPage(1);
            }}
            className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base outline-none ring-[var(--erp-primary)] focus:ring-2 lg:w-40"
          />
        </label>
        <button
          type="button"
          onClick={() => setEditor("new")}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
        >
          <Plus className="size-4" />
          {t.expenses.add}
        </button>
      </div>

      <input
        value={queryInput}
        onChange={(event) => setQueryInput(event.target.value)}
        placeholder={t.expenses.search}
        aria-label={t.expenses.search}
        className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2 sm:max-w-md"
      />

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {exportTruncated ? (
        <p className="text-sm text-amber-700">
          {t.common.exportTruncated.replace("{n}", String(EXPORT_LIST_CAP))}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : expenses.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {hasFilters ? t.expenses.emptySearch : t.expenses.empty}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            {expenses.map((row) => {
              const shop = row.store;
              const shopName =
                dir === "rtl" && shop?.name_ar ? shop.name_ar : shop?.name_en;
              return (
                <article
                  key={row.id}
                  className="flex flex-col gap-3 rounded-xl border border-[var(--erp-border)] bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="h-20 w-full shrink-0 overflow-hidden rounded-xl border border-[var(--erp-border)] bg-slate-50 sm:w-28">
                    <PrivateR2Image
                      objectKey={row.receipt_key}
                      alt={t.expenses.receipt}
                      className="h-20 w-full"
                      fallback={
                        <div className="flex h-20 items-center justify-center px-2 text-center text-xs text-slate-500">
                          {t.expenses.receiptPending}
                        </div>
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold text-slate-900">
                      {categoryLabel(row.category, t.expenses)}
                    </p>
                    <p className="text-sm text-slate-600">
                      {shopName ?? "—"}
                      {shop?.store_code ? (
                        <span className="ms-2 font-mono text-xs text-slate-500">
                          {shop.store_code}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm tabular-nums text-slate-500">{row.expense_date}</p>
                    <p className="text-sm text-slate-600">
                      {row.payment_method
                        ? methodLabel(row.payment_method, t.expenses)
                        : "—"}
                    </p>
                  </div>
                  <p className="text-xl font-semibold tabular-nums text-[var(--erp-primary)]">
                    {money(row.amount)}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditor(row)}
                      aria-label={t.expenses.edit}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--erp-border)] text-slate-700"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(row)}
                      aria-label={t.expenses.archive}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-red-200 text-red-700"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <ListPager
            page={page}
            hasMore={hasMore}
            prevLabel={t.common.prev}
            nextLabel={t.common.next}
            pageLabel={t.common.page}
            onPrev={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => current + 1)}
          />
        </>
      )}

      {editor !== null && (
        <ExpenseFormDialog
          expense={editor === "new" ? null : editor}
          shops={shops}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}

      {deleteTarget && (
        <ExpenseArchiveConfirm
          deleting={deleting}
          onClose={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}

function ExpenseArchiveConfirm({
  deleting,
  onClose,
  onConfirm,
}: {
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLanguage();
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, deleting);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">{t.expenses.archiveTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.expenses.archiveBody}</p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 flex-1 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-semibold text-slate-700"
          >
            {t.expenses.cancel}
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="min-h-11 flex-1 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {deleting ? t.common.loading : t.expenses.archive}
          </button>
        </div>
      </div>
    </div>
  );
}