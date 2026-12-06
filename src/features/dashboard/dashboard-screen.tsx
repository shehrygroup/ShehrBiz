"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/contexts/language-context";
import { formatDualDate } from "@/lib/dates/hijri";
import { useRegisterPageExport } from "@/features/printing/export-context";
import { listShops, loadDashboard } from "./api";
import { buildWhatsAppDigest, money, periodRange } from "./calc";
import { ChartsRow } from "./charts-row";
import { ExpiryWorkforceRow } from "./expiry-workforce-row";
import { KpiHeroRow } from "./kpi-hero-row";
import { PaymentMethodGrid } from "./payment-method-grid";
import { ReconTable } from "./recon-table";
import type { DashboardPeriodPreset, DashboardSummary, ShopOption } from "./types";
import { WhatsAppDigestModal } from "./whatsapp-digest-modal";

function subscribeNoop() {
  return () => undefined;
}

export function DashboardScreen() {
  const { t, lang } = useLanguage();
  const [periodPreset, setPeriodPreset] = useState<DashboardPeriodPreset>("month");
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const range = useMemo(
    () => (isClient ? periodRange(periodPreset) : null),
    [isClient, periodPreset],
  );
  const fromDate = range?.fromDate ?? "";
  const toDate = range?.toDate ?? "";
  const today = range?.today ?? "";
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [storeId, setStoreId] = useState("");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waOpen, setWaOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void listShops()
      .then(setShops)
      .catch(() => setError(t.dashboard.loadError));
  }, [t.dashboard.loadError]);

  useEffect(() => {
    if (!fromDate || !toDate || !today) return;
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await loadDashboard({
          fromDate,
          toDate,
          today,
          storeId: storeId || null,
          preferAr: lang === "ar",
        });
        if (active) setSummary(data);
      } catch {
        if (active) setError(t.dashboard.loadError);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fromDate, toDate, today, storeId, lang, t.dashboard.loadError]);

  const digest = useMemo(() => {
    if (!summary) return "";
    return buildWhatsAppDigest(summary, {
      title: t.dashboard.digestTitle,
      today: t.dashboard.today,
      period: t.dashboard.period,
      gross: t.dashboard.gross,
      net: t.dashboard.net,
      expenses: t.dashboard.expenses,
      bills: t.dashboard.bills,
      creditUnpaid: t.dashboard.creditUnpaid,
      pending: t.dashboard.pendingApprovals,
      expiryRed: t.dashboard.toneRed,
      expiryOrange: t.dashboard.toneOrange,
    });
  }, [summary, t.dashboard]);

  useRegisterPageExport(() => {
    if (!summary) return null;
    let sales = 0;
    let expenses = 0;
    let expected = 0;
    let handed = 0;
    let variance = 0;
    const rows = summary.cashRows.map((row) => {
      sales += Number(row.sales) || 0;
      expenses += Number(row.expenses) || 0;
      expected += Number(row.expected) || 0;
      handed += Number(row.handed) || 0;
      variance += Number(row.variance) || 0;
      return {
        shop: row.storeLabel,
        sales: money(row.sales),
        expenses: money(row.expenses),
        expected: money(row.expected),
        handed: money(row.handed),
        variance: money(row.variance),
      };
    });
    return {
      title: t.dashboard.title,
      filename: "dashboard-cash-report",
      subtitle: `Cash reconciliation by store · ${rows.length} store(s)`,
      summary: [
        { label: t.dashboard.colGrossSales, value: money(sales) },
        { label: t.dashboard.colExpenses, value: money(expenses) },
        { label: t.dashboard.colExpectedCash, value: money(expected) },
        { label: t.dashboard.colVariance, value: money(variance) },
      ],
      columns: [
        { key: "shop", header: t.dashboard.colStore, weight: 1.4 },
        { key: "sales", header: t.dashboard.colGrossSales, align: "right" },
        { key: "expenses", header: t.dashboard.colExpenses, align: "right" },
        { key: "expected", header: t.dashboard.colExpectedCash, align: "right" },
        { key: "handed", header: t.dashboard.colHandover, align: "right" },
        { key: "variance", header: t.dashboard.colVariance, align: "right" },
      ],
      rows,
      totals: {
        shop: "Totals",
        sales: money(sales),
        expenses: money(expenses),
        expected: money(expected),
        handed: money(handed),
        variance: money(variance),
      },
      notes: [
        "Expected cash = opening + cash sales − cash expenses − cash advances − cash bills.",
      ],
    };
  });

  const dateSubtitle = today
    ? formatDualDate(`${today}T12:00:00+03:00`, lang === "ar" ? "ar" : "en")
    : "—";

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              {t.dashboard.title}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500 dark:bg-emerald-400" />
              {t.dashboard.liveData}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{dateSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={storeId}
            onChange={(event) => setStoreId(event.target.value)}
            className="h-11 min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-[#F59E0B]/40 dark:border-slate-200/15 dark:bg-[#0A1624] dark:text-slate-100"
          >
            <option value="">
              {t.dashboard.allShops}
              {shops.length ? ` (${shops.length})` : ""}
            </option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
              </option>
            ))}
          </select>
          <select
            value={periodPreset}
            onChange={(event) => setPeriodPreset(event.target.value as DashboardPeriodPreset)}
            className="h-11 min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-[#F59E0B]/40 dark:border-slate-200/15 dark:bg-[#0A1624] dark:text-slate-100"
          >
            <option value="month">{t.dashboard.periodMonth}</option>
            <option value="week">{t.dashboard.periodWeek}</option>
            <option value="today">{t.dashboard.periodToday}</option>
          </select>
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            disabled={!summary}
            className="inline-flex h-11 min-h-11 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#10B981] px-3 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
          >
            {copied ? t.dashboard.digestCopied : t.dashboard.whatsappDigest}
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      ) : null}
      {loading && !summary ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.common.loading}</p>
      ) : null}

      {summary ? (
        <>
          <KpiHeroRow summary={summary} />
          <PaymentMethodGrid summary={summary} />
          <ChartsRow summary={summary} />
          <ExpiryWorkforceRow summary={summary} />
          <ReconTable summary={summary} />
        </>
      ) : null}

      <WhatsAppDigestModal
        open={waOpen}
        text={digest}
        onClose={() => setWaOpen(false)}
        onCopied={() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        }}
      />
    </div>
  );
}
