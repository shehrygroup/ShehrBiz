"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { ListPager } from "@/components/list-pager";
import { useLanguage } from "@/contexts/language-context";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import { listShopOptions, listStakeholders, listStakeholdersForExport } from "./api";
import { LedgerPanel } from "./ledger-panel";
import { StakeholderArchiveDialog, StakeholderFormDialog } from "./stakeholder-dialogs";
import type { ShopOption, Stakeholder } from "./types";

export function StakeholdersScreen() {
  const { t, dir } = useLanguage();
  const [rows, setRows] = useState<Stakeholder[]>([]);
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Stakeholder | "new" | null>(null);
  const [archive, setArchive] = useState<Stakeholder | null>(null);
  const [ledger, setLedger] = useState<Stakeholder | null>(null);
  const [exportRows, setExportRows] = useState<Stakeholder[]>([]);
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
    listShopOptions()
      .then((shopRows) => {
        if (active) setShops(shopRows);
      })
      .catch(() => {
        /* shop list optional */
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listStakeholders({ page, q: query });
      setRows(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.stakeholders.loadError);
      setRows([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [page, query, t.stakeholders.loadError]);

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
    listStakeholdersForExport({ q: query })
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

  const shopMap = useMemo(() => {
    const map = new Map<string, ShopOption>();
    for (const shop of shops) map.set(shop.id, shop);
    return map;
  }, [shops]);

  const hasFilters = Boolean(query.trim());

  useRegisterPageExport(
    () => exportReady ? ({
      title: t.admin.menu.stakeholders,
      filename: "stakeholders",
      columns: [
        { key: "name", header: t.stakeholders.nameEn },
        { key: "role", header: t.stakeholders.role },
        { key: "phone", header: t.stakeholders.phone },
        { key: "email", header: t.stakeholders.email },
        { key: "shops", header: t.stakeholders.stores },
      ],
      rows: exportRows.map((row) => ({
        name: row.name_en,
        role: row.role ?? "",
        phone: row.contact_phone ?? "",
        email: row.contact_email ?? "",
        shops: row.associated_store_ids.join(", "),
      })),
    }) : null,
    undefined,
    () => exportError,
  );

  function shopNames(ids: string[]): string {
    if (ids.length === 0) return t.stakeholders.noLinkedShops;
    return ids
      .map((id) => {
        const shop = shopMap.get(id);
        if (!shop) return null;
        return dir === "rtl" && shop.name_ar ? shop.name_ar : shop.name_en;
      })
      .filter(Boolean)
      .join(" · ");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          placeholder={t.stakeholders.search}
          aria-label={t.stakeholders.search}
          className="min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2 sm:max-w-md"
        />
        <button
          type="button"
          onClick={() => setEditor("new")}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
        >
          <Plus className="size-4" />
          {t.stakeholders.add}
        </button>
      </div>

      <p className="text-sm text-slate-500">{t.stakeholders.noPercentages}</p>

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
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {hasFilters ? t.stakeholders.emptySearch : t.stakeholders.empty}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            {rows.map((row) => {
              const name = dir === "rtl" && row.name_ar ? row.name_ar : row.name_en;
              return (
                <article
                  key={row.id}
                  className="rounded-xl border border-[var(--erp-border)] bg-white p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-lg font-semibold text-slate-900">{name}</h3>
                      {row.role && <p className="text-sm text-slate-600">{row.role}</p>}
                      {row.contact_phone && (
                        <p className="text-sm tabular-nums text-slate-600">{row.contact_phone}</p>
                      )}
                      {row.contact_email && (
                        <p className="text-sm text-slate-600">{row.contact_email}</p>
                      )}
                      {row.id_details && (
                        <p className="text-sm text-slate-500">{row.id_details}</p>
                      )}
                      <p className="text-xs text-slate-500">
                        {t.stakeholders.stores}: {shopNames(row.associated_store_ids)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setLedger(row)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                      >
                        <BookOpen className="size-4" />
                        {t.stakeholders.ledger}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditor(row)}
                        aria-label={t.stakeholders.edit}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--erp-border)] text-slate-700"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchive(row)}
                        aria-label={t.stakeholders.archive}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-red-200 text-red-700"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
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

      {editor && (
        <StakeholderFormDialog
          stakeholder={editor === "new" ? null : editor}
          shops={shops}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}

      {archive && (
        <StakeholderArchiveDialog
          stakeholder={archive}
          onClose={() => setArchive(null)}
          onArchived={() => {
            setArchive(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}

      {ledger && <LedgerPanel stakeholder={ledger} onClose={() => setLedger(null)} />}
    </div>
  );
}