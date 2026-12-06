"use client";

import { useCallback, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { ListPager } from "@/components/list-pager";
import { useLanguage } from "@/contexts/language-context";
import { riyadhToday } from "@/lib/expiry";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import {
  getVatSummary,
  listBills,
  listBillsForExport,
  listShops,
  listTaxCompanies,
  listTaxCompaniesForExport,
  updateBillCredit,
} from "./api";
import { money } from "./calc";
import { CompanyArchiveDialog, CompanyFormDialog } from "./company-dialogs";
import type {
  Bill,
  BillPaymentStatus,
  ShopRef,
  TaxCompany,
  VatQuarter,
  VatSummary,
} from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

type Tab = "companies" | "bills" | "vat";

export function AdminBilling() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("companies");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["companies", t.billing.tabCompanies],
            ["bills", t.billing.tabBills],
            ["vat", t.billing.tabVat],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${
              tab === key
                ? "bg-[var(--erp-primary)] text-white"
                : "border border-[var(--erp-border)] bg-white text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "companies" && <CompaniesTab />}
      {tab === "bills" && <BillsTab />}
      {tab === "vat" && <VatTab />}
    </div>
  );
}

function CompaniesTab() {
  const { t, dir } = useLanguage();
  const [companies, setCompanies] = useState<TaxCompany[]>([]);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<TaxCompany | "new" | null>(null);
  const [archive, setArchive] = useState<TaxCompany | null>(null);
  const [exportRows, setExportRows] = useState<TaxCompany[]>([]);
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listTaxCompanies({ page, q: query });
      setCompanies(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.billing.loadError);
      setCompanies([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [page, query, t.billing.loadError]);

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
    listTaxCompaniesForExport({ q: query })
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
  }, [beginExportLoad, markExportFailed, markExportLoaded, query, exportTick]);

  useRegisterPageExport(
    () => exportReady ? ({
      title: t.billing.tabCompanies,
      filename: "tax-companies",
      columns: [
        { key: "code", header: t.billing.companySearch },
        { key: "name", header: t.billing.nameEn },
        { key: "taxId", header: t.billing.taxId },
        { key: "phone", header: t.billing.phone },
        { key: "email", header: t.billing.email },
      ],
      rows: exportRows.map((row) => ({
        code: row.company_code,
        name: row.name_en,
        taxId: row.tax_id,
        phone: row.phone,
        email: row.email,
      })),
    }) : null,
    undefined,
    () => exportError,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          placeholder={t.billing.searchCompanies}
          className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base sm:max-w-md"
        />
        <button
          type="button"
          onClick={() => setEditor("new")}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
        >
          {t.billing.addCompany}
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
      ) : companies.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.billing.emptyCompanies}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            {companies.map((company) => {
              const name = dir === "rtl" && company.name_ar ? company.name_ar : company.name_en;
              return (
                <div
                  key={company.id}
                  className="rounded-xl border border-[var(--erp-border)] bg-white p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-base font-semibold text-slate-900">{name}</p>
                      <p className="text-sm tabular-nums text-slate-500">{company.company_code}</p>
                      {company.tax_id && (
                        <p className="text-sm tabular-nums text-slate-600">
                          {t.billing.taxId}: {company.tax_id}
                        </p>
                      )}
                      {company.phone && <p className="text-sm text-slate-600">{company.phone}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEditor(company)}
                        className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                      >
                        {t.billing.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchive(company)}
                        className="min-h-11 rounded-xl border border-red-200 px-3 text-sm font-medium text-red-700"
                      >
                        {t.billing.archive}
                      </button>
                    </div>
                  </div>
                </div>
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
      {editor && (
        <CompanyFormDialog
          company={editor === "new" ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}
      {archive && (
        <CompanyArchiveDialog
          company={archive}
          onClose={() => setArchive(null)}
          onArchived={() => {
            setArchive(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}
    </div>
  );
}

function BillsTab() {
  const { t, dir } = useLanguage();
  const [bills, setBills] = useState<Bill[]>([]);
  const [shops, setShops] = useState<ShopRef[]>([]);
  const [storeId, setStoreId] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creditBill, setCreditBill] = useState<Bill | null>(null);
  const [exportRows, setExportRows] = useState<Bill[]>([]);
  const [exportTruncated, setExportTruncated] = useState(false);
  const {
    ready: exportReady,
    error: exportError,
    begin: beginExportLoad,
    loaded: markExportLoaded,
    fail: markExportFailed,
  } = useExportLoadState();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [billResult, shopRows] = await Promise.all([
        listBills({ storeId: storeId || undefined, page }),
        listShops(),
      ]);
      setBills(billResult.rows);
      setHasMore(billResult.hasMore);
      setShops(shopRows);
    } catch {
      setError(t.billing.loadError);
      setBills([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [page, storeId, t.billing.loadError]);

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
    listBillsForExport({ storeId: storeId || undefined })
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
  }, [beginExportLoad, markExportFailed, markExportLoaded, storeId]);

  useRegisterPageExport(
    () => exportReady ? ({
      title: t.billing.tabBills,
      filename: "bills",
      columns: [
        { key: "code", header: t.billing.billNumber },
        { key: "date", header: t.billing.billDate },
        { key: "shop", header: t.billing.shop },
        { key: "company", header: t.billing.companySearch },
        { key: "total", header: t.billing.total },
        { key: "method", header: t.billing.paymentMethod },
        { key: "status", header: t.billing.paymentStatus },
        { key: "paid", header: t.billing.paidAmount },
      ],
      rows: exportRows.map((bill) => ({
        code: bill.bill_code,
        date: bill.bill_date,
        shop: bill.store?.name_en ?? "",
        company: bill.company?.name_en ?? "",
        total: money(bill.total_amount),
        method: bill.payment_method,
        status: bill.payment_status,
        paid: money(bill.paid_amount),
      })),
    }) : null,
    undefined,
    () => exportError,
  );

  return (
    <div className="space-y-4">
      <label className="block max-w-md space-y-1.5">
        <span className="text-sm font-medium text-slate-700">{t.billing.shop}</span>
        <select
          value={storeId}
          onChange={(event) => {
            setStoreId(event.target.value);
            setPage(1);
          }}
          className={fieldClass}
        >
          <option value="">{t.billing.allShops}</option>
          {shops.map((shop) => (
            <option key={shop.id} value={shop.id}>
              {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
            </option>
          ))}
        </select>
      </label>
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
      ) : bills.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.billing.emptyBills}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            {bills.map((bill) => {
              const shop = bill.store;
              const company = bill.company;
              const shopName = shop
                ? dir === "rtl" && shop.name_ar
                  ? shop.name_ar
                  : shop.name_en
                : "—";
              const companyName = company
                ? dir === "rtl" && company.name_ar
                  ? company.name_ar
                  : company.name_en
                : "—";
              return (
                <div key={bill.id} className="rounded-xl border border-[var(--erp-border)] bg-white p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-base font-semibold text-slate-900">
                        {bill.bill_code ?? "—"} · {companyName}
                      </p>
                      <p className="text-sm text-slate-600">
                        {shopName} · <span className="tabular-nums">{bill.bill_date}</span>
                      </p>
                      <p className="text-sm tabular-nums text-slate-700">
                        {t.billing.total}: {money(bill.total_amount)} · {bill.payment_method}
                        {bill.payment_method === "Credit" &&
                          ` · ${bill.payment_status} (${money(bill.paid_amount)})`}
                      </p>
                    </div>
                    {bill.payment_method === "Credit" && (
                      <button
                        type="button"
                        onClick={() => setCreditBill(bill)}
                        className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                      >
                        {t.billing.updateCredit}
                      </button>
                    )}
                  </div>
                </div>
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
      {creditBill && (
        <CreditDialog
          bill={creditBill}
          onClose={() => setCreditBill(null)}
          onSaved={(saved) => {
            setBills((current) => current.map((row) => (row.id === saved.id ? saved : row)));
            setCreditBill(null);
          }}
        />
      )}
    </div>
  );
}

function CreditDialog({
  bill,
  onClose,
  onSaved,
}: {
  bill: Bill;
  onClose: () => void;
  onSaved: (bill: Bill) => void;
}) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<BillPaymentStatus>(bill.payment_status);
  const [paid, setPaid] = useState(String(bill.paid_amount));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  async function onSubmit() {
    setSaving(true);
    setError(null);
    try {
      const saved = await updateBillCredit(bill.id, status, Number(paid) || 0);
      onSaved(saved);
    } catch {
      setError(t.billing.creditSaveError);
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
        className="w-full max-w-md space-y-4 rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">{t.billing.updateCredit}</h2>
        <p className="text-sm tabular-nums text-slate-600">
          {t.billing.total}: {money(bill.total_amount)}
        </p>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.billing.paymentStatus}</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as BillPaymentStatus)}
            className={fieldClass}
          >
            <option value="unpaid">{t.billing.statusUnpaid}</option>
            <option value="partial">{t.billing.statusPartial}</option>
            <option value="paid">{t.billing.statusPaid}</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.billing.paidAmount}</span>
          <input
            inputMode="decimal"
            value={paid}
            onChange={(event) => setPaid(event.target.value)}
            disabled={status !== "partial"}
            className={`${fieldClass} tabular-nums disabled:bg-slate-50`}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
            {t.billing.cancel}
          </button>
          <button
            type="button"
            onClick={() => void onSubmit()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.billing.save}
          </button>
        </div>
      </div>
    </div>
  );
}

function VatTab() {
  const { t } = useLanguage();
  const [defaultPeriod] = useState(() => {
    const today = riyadhToday();
    const month = Number(today.slice(5, 7));
    return {
      year: Number(today.slice(0, 4)),
      quarter: (Math.floor((month - 1) / 3) + 1) as VatQuarter,
    };
  });
  const [year, setYear] = useState(defaultPeriod.year);
  const [quarter, setQuarter] = useState<VatQuarter>(defaultPeriod.quarter);
  const [storeId, setStoreId] = useState("");
  const [shops, setShops] = useState<ShopRef[]>([]);
  const [summary, setSummary] = useState<VatSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listShops()
      .then(setShops)
      .catch(() => setError(t.billing.loadError));
  }, [t.billing.loadError]);

  useEffect(() => {
    let active = true;
    let cancelled = false;
    const id = window.setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      getVatSummary({ year, quarter, storeId: storeId || undefined })
        .then((row) => {
          if (active) setSummary(row);
        })
        .catch(() => {
          if (active) setError(t.billing.loadError);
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
  }, [year, quarter, storeId, t.billing.loadError]);

  useRegisterPageExport(() => {
    if (!summary) return null;
    const netLabel =
      summary.netVat >= 0 ? t.billing.netPayable : t.billing.netRefundable;
    return {
      title: t.billing.vatTitle,
      filename: `vat-q${quarter}-${year}`,
      subtitle: `Q${quarter} ${year}${storeId ? ` · Store filter applied` : " · All stores"}`,
      summary: [
        { label: t.billing.outputVat, value: money(summary.outputVat) },
        { label: t.billing.inputVat, value: money(summary.inputVat) },
        { label: netLabel, value: money(Math.abs(summary.netVat)) },
      ],
      columns: [
        { key: "metric", header: t.billing.vatTitle, weight: 2 },
        { key: "amount", header: t.billing.total, align: "right" },
      ],
      rows: [
        { metric: t.billing.outputVat, amount: money(summary.outputVat) },
        { metric: t.billing.inputVatBills, amount: money(summary.inputVatBills) },
        { metric: t.billing.inputVatCommission, amount: money(summary.inputVatCommission) },
        { metric: t.billing.inputVat, amount: money(summary.inputVat) },
        {
          metric: netLabel,
          amount: money(Math.abs(summary.netVat)),
        },
      ],
      totals: {
        metric: netLabel,
        amount: money(Math.abs(summary.netVat)),
      },
      notes: [
        "Output VAT = sales × 15 / 115 (VAT-inclusive).",
        "Input VAT = bill tax + 15% commission VAT.",
        "Net VAT Payable / Refundable = Output VAT − Input VAT.",
      ],
    };
  });

  return (
    <div className="space-y-4 rounded-xl border border-[var(--erp-border)] bg-white p-4">
      <h2 className="text-lg font-semibold text-slate-900">{t.billing.vatTitle}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.billing.year}</span>
          <input
            type="number"
            value={year}
            onChange={(event) => setYear(Number(event.target.value) || defaultPeriod.year)}
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.billing.quarter}</span>
          <select
            value={quarter}
            onChange={(event) => setQuarter(Number(event.target.value) as VatQuarter)}
            className={fieldClass}
          >
            <option value={1}>Q1</option>
            <option value={2}>Q2</option>
            <option value={3}>Q3</option>
            <option value={4}>Q4</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.billing.shop}</span>
          <select value={storeId} onChange={(event) => setStoreId(event.target.value)} className={fieldClass}>
            <option value="">{t.billing.allShops}</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading || !summary ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Metric label={t.billing.outputVat} value={summary.outputVat} />
          <Metric label={t.billing.inputVatBills} value={summary.inputVatBills} />
          <Metric label={t.billing.inputVatCommission} value={summary.inputVatCommission} />
          <Metric label={t.billing.inputVat} value={summary.inputVat} />
          <Metric
            label={summary.netVat >= 0 ? t.billing.netPayable : t.billing.netRefundable}
            value={Math.abs(summary.netVat)}
            emphasize
          />
        </div>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  emphasize,
}: {
  label: string;
  value: number;
  emphasize?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[var(--erp-border)] bg-[var(--erp-canvas)] px-3 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p
        className={`mt-1 tabular-nums text-slate-900 ${
          emphasize ? "text-base font-semibold" : "text-sm font-medium"
        }`}
      >
        {money(value)}
      </p>
    </div>
  );
}
