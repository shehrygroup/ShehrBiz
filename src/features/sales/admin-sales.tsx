"use client";

import { useEffect, useMemo, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { AdminReconPanel } from "@/features/cash-handover/admin-recon-panel";
import { useLanguage } from "@/contexts/language-context";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import {
  currentSaleDate,
  getSale,
  listPaymentMethods,
  listSales,
  listSalesForExport,
  listShops,
  saveDay,
} from "./api";
import { money } from "./calc";
import { SalesEntry, amountsFromSale, parseAmounts } from "./sales-entry";
import type { DailySale, PaymentMethod, ShopRef } from "./types";

export function AdminSales() {
  const { t, dir } = useLanguage();
  const [sales, setSales] = useState<DailySale[]>([]);
  const [shops, setShops] = useState<ShopRef[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<DailySale | "new" | null>(null);
  const [exportRows, setExportRows] = useState<DailySale[]>([]);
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
    let active = true;
    Promise.all([listSales(), listShops(), listPaymentMethods()])
      .then(([rows, shopRows, methodRows]) => {
        if (!active) return;
        setSales(rows);
        setShops(shopRows);
        setMethods(methodRows);
      })
      .catch(() => {
        if (active) setError(t.sales.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.sales.loadError]);

  useEffect(() => {
    let active = true;
    beginExportLoad();
    listSalesForExport()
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
  }, [beginExportLoad, markExportFailed, markExportLoaded, exportTick]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sales;
    return sales.filter((sale) => {
      const shop = sale.store;
      return [shop?.name_en, shop?.name_ar, shop?.store_code, sale.sale_date]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle));
    });
  }, [query, sales]);

  const exportVisible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return exportRows;
    return exportRows.filter((sale) => {
      const shop = sale.store;
      return [shop?.name_en, shop?.name_ar, shop?.store_code, sale.sale_date]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle));
    });
  }, [exportRows, query]);

  useRegisterPageExport(
    () => {
      if (!exportReady) return null;
      let gross = 0;
      let commission = 0;
      let vat = 0;
      let net = 0;
      const rows = exportVisible.map((sale) => {
        gross += Number(sale.total_gross) || 0;
        commission += Number(sale.total_commission) || 0;
        vat += Number(sale.total_commission_vat) || 0;
        net += Number(sale.total_net) || 0;
        return {
          date: sale.sale_date,
          shop: sale.store?.name_en ?? "",
          gross: money(sale.total_gross),
          commission: money(sale.total_commission),
          vat: money(sale.total_commission_vat),
          net: money(sale.total_net),
          status: sale.is_locked ? t.sales.statusLocked : t.sales.statusOpen,
        };
      });
      return {
        title: t.admin.menu.sales,
        filename: "sales-report",
        subtitle: query.trim()
          ? `Filtered export · ${rows.length} row(s)`
          : `All visible sales · ${rows.length} row(s)`,
        summary: [
          { label: t.sales.gross, value: money(gross) },
          { label: t.sales.commission, value: money(commission) },
          { label: t.sales.commissionVat, value: money(vat) },
          { label: t.sales.net, value: money(net) },
        ],
        columns: [
          { key: "date", header: t.sales.date, weight: 1 },
          { key: "shop", header: t.sales.shop, weight: 1.4 },
          { key: "gross", header: t.sales.gross, align: "right" },
          { key: "commission", header: t.sales.commission, align: "right" },
          { key: "vat", header: t.sales.commissionVat, align: "right" },
          { key: "net", header: t.sales.net, align: "right" },
          { key: "status", header: t.sales.status },
        ],
        rows,
        totals: {
          date: "Totals",
          shop: String(rows.length),
          gross: money(gross),
          commission: money(commission),
          vat: money(vat),
          net: money(net),
          status: "",
        },
        notes: [
          "Gross / commission / VAT / net are period totals for the exported rows.",
        ],
      };
    },
    undefined,
    () => exportError,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.sales.search}
          aria-label={t.sales.search}
          className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2 sm:max-w-md"
        />
        <button
          type="button"
          onClick={() => setEditor("new")}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
        >
          {t.sales.record}
        </button>
      </div>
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
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {sales.length === 0 ? t.sales.empty : t.sales.emptySearch}
        </p>
      ) : (
        <div className="grid gap-3">
          {visible.map((sale) => {
            const shop = sale.store;
            const shopName = dir === "rtl" && shop?.name_ar ? shop.name_ar : shop?.name_en;
            return (
              <button
                key={sale.id}
                type="button"
                onClick={() => setEditor(sale)}
                className="flex min-h-11 flex-col items-start gap-2 rounded-xl border border-[var(--erp-border)] bg-white p-4 text-start sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <span className="block text-base font-semibold text-slate-900">{shopName}</span>
                  <span className="text-sm tabular-nums text-slate-500">{sale.sale_date}</span>
                </span>
                <span className="flex flex-wrap gap-3 text-sm tabular-nums text-slate-700">
                  <span>{t.sales.gross} {money(sale.total_gross)}</span>
                  <span>{t.sales.commission} {money(sale.total_commission)}</span>
                  <span>{t.sales.commissionVat} {money(sale.total_commission_vat)}</span>
                  <span className="font-semibold">{t.sales.net} {money(sale.total_net)}</span>
                  {sale.is_locked && (
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                      {t.sales.statusLocked}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {editor && (
        <SaleEditor
          sale={editor === "new" ? null : editor}
          shops={shops}
          methods={methods}
          onClose={() => setEditor(null)}
          onSaved={(saved) => {
            setSales((current) => {
              const next = current.filter((item) => item.id !== saved.id);
              next.unshift(saved);
              return next.sort((a, b) => b.sale_date.localeCompare(a.sale_date));
            });
            setExportTick((n) => n + 1);
            setEditor(null);
          }}
        />
      )}
      <AdminReconPanel />
    </div>
  );
}

function SaleEditor({
  sale,
  shops,
  methods,
  onClose,
  onSaved,
}: {
  sale: DailySale | null;
  shops: ShopRef[];
  methods: PaymentMethod[];
  onClose: () => void;
  onSaved: (sale: DailySale) => void;
}) {
  const { t } = useLanguage();
  const [storeId, setStoreId] = useState(sale?.store_id ?? shops[0]?.id ?? "");
  const [active, setActive] = useState<DailySale | null>(sale);
  const [amounts, setAmounts] = useState<Record<string, string>>(
    amountsFromSale(methods, sale?.lines ?? []),
  );
  const [notice, setNotice] = useState<string | null>(sale ? null : null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  useEffect(() => {
    if (sale || !storeId) return;
    let activeLoad = true;
    currentSaleDate()
      .then((today) => getSale(storeId, today))
      .then((existing) => {
        if (!activeLoad || !existing) return;
        setActive(existing);
        setAmounts(amountsFromSale(methods, existing.lines));
        setNotice(t.sales.alreadyRecorded);
      })
      .catch(() => {
        if (activeLoad) setError(t.sales.loadError);
      });
    return () => {
      activeLoad = false;
    };
  }, [methods, sale, storeId, t.sales.alreadyRecorded, t.sales.loadError]);

  async function onSubmit() {
    const parsed = parseAmounts(amounts, methods);
    if (!parsed || !storeId) {
      setError(t.sales.saveError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await saveDay({
        storeId,
        amounts: parsed,
        methods,
        lock: true,
        existingId: active?.id,
      });
      if (result.alreadyRecorded) {
        setActive(result.sale);
        setAmounts(amountsFromSale(methods, result.sale.lines));
        setNotice(t.sales.alreadyRecorded);
        setSaving(false);
        return;
      }
      onSaved(result.sale);
    } catch {
      setError(t.sales.saveError);
      setSaving(false);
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
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {active ? active.sale_date : t.sales.record}
        </h2>
        <div className="mt-4 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-900">{t.sales.shop}</span>
            <select
              value={storeId}
              disabled={Boolean(active)}
              onChange={(event) => {
                setStoreId(event.target.value);
                setActive(null);
                setAmounts({});
                setNotice(null);
              }}
              className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-900"
            >
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
                </option>
              ))}
            </select>
          </label>
          {notice && <p className="text-sm text-slate-600">{notice}</p>}
          <SalesEntry
            methods={methods}
            amounts={amounts}
            readOnly={false}
            onChange={(methodId, value) => setAmounts((current) => ({ ...current, [methodId]: value }))}
          />
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
              {t.sales.cancel}
            </button>
            <button
              type="button"
              onClick={() => void onSubmit()}
              disabled={saving}
              className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? t.common.loading : t.sales.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
