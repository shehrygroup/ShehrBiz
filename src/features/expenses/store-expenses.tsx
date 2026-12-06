"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { ListPager } from "@/components/list-pager";
import { PrivateR2Image } from "@/components/media/private-r2-image";
import { useLanguage } from "@/contexts/language-context";
import {
  currentExpenseDate,
  getAssignedShop,
  listExpenses,
} from "./api";
import { money } from "./calc";
import { ExpenseFormDialog } from "./expense-form-dialog";
import { categoryLabel, methodLabel } from "./labels";
import type { Expense, ShopRef } from "./types";

export function StoreExpenses() {
  const { t, dir } = useLanguage();
  const [shop, setShop] = useState<ShopRef | null>(null);
  const [today, setToday] = useState("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [missingShop, setMissingShop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getAssignedShop(), currentExpenseDate()])
      .then(([assigned, date]) => {
        if (!active) return;
        setShop(assigned);
        setToday(date);
        if (!assigned) setMissingShop(true);
      })
      .catch(() => {
        if (active) setError(t.expenses.loadError);
      });
    return () => {
      active = false;
    };
  }, [t.expenses.loadError]);

  const load = useCallback(async () => {
    if (!shop) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await listExpenses({
        storeId: shop.id,
        page,
        pageSize: 100,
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
  }, [shop, page, t.expenses.loadError]);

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

  const shopName = shop
    ? dir === "rtl" && shop.name_ar
      ? shop.name_ar
      : shop.name_en
    : "";

  return (
    <div className="space-y-4">
      <Link
        href="/home"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-3 text-sm font-medium text-slate-700"
      >
        <ArrowLeft className={`size-4 ${dir === "rtl" ? "rotate-180" : ""}`} />
        {t.common.back}
      </Link>

      <div className="rounded-xl border border-[var(--erp-border)] bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              {t.store.tiles.expenses}
            </h1>
            <p className="mt-1 text-sm tabular-nums text-slate-500">
              {t.expenses.today}: {today || "—"}
            </p>
            {shopName && (
              <p className="text-sm font-medium text-[var(--erp-primary)]">{shopName}</p>
            )}
          </div>
          {shop && (
            <button
              type="button"
              data-testid="expense-add"
              onClick={() => setEditorOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-primary)] px-3 text-sm font-semibold text-white"
            >
              <Plus className="size-4" />
              {t.expenses.add}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : missingShop ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-6 text-sm text-slate-600">
          {t.expenses.noShop}
        </p>
      ) : expenses.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.expenses.empty}
        </p>
      ) : (
        <ul className="space-y-3">
          {expenses.map((row) => (
            <li
              key={row.id}
              className="flex gap-3 rounded-xl border border-[var(--erp-border)] bg-white p-3"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--erp-border)] bg-slate-50">
                <PrivateR2Image
                  objectKey={row.receipt_key}
                  alt={t.expenses.receipt}
                  className="h-16 w-16"
                  fallback={
                    <div className="flex h-16 items-center justify-center px-1 text-center text-[10px] text-slate-500">
                      {t.expenses.receiptPending}
                    </div>
                  }
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">
                  {categoryLabel(row.category, t.expenses)}
                </p>
                <p className="text-sm tabular-nums text-slate-500">{row.expense_date}</p>
                <p className="text-sm text-slate-600">
                  {row.payment_method
                    ? methodLabel(row.payment_method, t.expenses)
                    : "—"}
                </p>
              </div>
              <p className="self-center text-base font-semibold tabular-nums text-[var(--erp-primary)]">
                {money(row.amount)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {hasMore || page > 1 ? (
        <ListPager
          page={page}
          hasMore={hasMore}
          prevLabel={t.common.prev}
          nextLabel={t.common.next}
          pageLabel={t.common.page}
          onPrev={() => setPage((current) => Math.max(1, current - 1))}
          onNext={() => setPage((current) => current + 1)}
        />
      ) : null}

      {editorOpen && shop && (
        <ExpenseFormDialog
          expense={null}
          shops={[shop]}
          fixedStoreId={shop.id}
          lockDateToToday
          onClose={() => setEditorOpen(false)}
          onSaved={(saved) => {
            setExpenses((current) => [saved, ...current]);
            setEditorOpen(false);
          }}
        />
      )}
    </div>
  );
}
