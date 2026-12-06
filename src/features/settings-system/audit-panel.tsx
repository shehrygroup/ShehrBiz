"use client";

import { useCallback, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import { useRegisterPageExport } from "@/features/printing/export-context";
import { listAuditLogs } from "./governance-api";
import type { AuditLogFilters, AuditLogRow } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

const ENTITY_TABLES = [
  "employees",
  "stores",
  "vehicles",
  "expenses",
  "tax_companies",
  "stakeholders",
  "daily_sales",
  "bills",
  "cash_handovers",
  "employee_advances",
  "user_profiles",
] as const;

const ACTIONS = ["INSERT", "UPDATE", "DELETE"] as const;

const emptyDraft = {
  entityTable: "",
  action: "",
  entityId: "",
  fromDate: "",
  toDate: "",
};

export function AuditPanel() {
  const { t } = useLanguage();
  const [draft, setDraft] = useState(emptyDraft);
  const [applied, setApplied] = useState<AuditLogFilters>({ page: 1, pageSize: 25 });
  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<AuditLogRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listAuditLogs(applied);
      setRows(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.settings.auditLoadError);
      setRows([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [applied, t.settings.auditLoadError]);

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

  useRegisterPageExport(() => ({
    title: t.settings.tabAudit,
    filename: "audit-logs",
    columns: [
      { key: "when", header: t.settings.auditWhen },
      { key: "action", header: t.settings.auditAction },
      { key: "table", header: t.settings.auditTable },
      { key: "entity", header: t.settings.auditEntity },
      { key: "actor", header: t.settings.auditActor },
    ],
    rows: rows.map((row) => ({
      when: row.created_at,
      action: row.action,
      table: row.entity_table,
      entity: row.entity_id ?? "",
      actor: row.actor_id ?? "",
    })),
  }));

  function applyFilters() {
    setApplied({
      entityTable: draft.entityTable || undefined,
      action: draft.action || undefined,
      entityId: draft.entityId.trim() || undefined,
      fromDate: draft.fromDate || undefined,
      toDate: draft.toDate || undefined,
      page: 1,
      pageSize: 25,
    });
  }

  const page = applied.page ?? 1;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{t.settings.tabAudit}</h2>
        <p className="mt-1 text-sm text-slate-600">{t.settings.auditSubtitle}</p>
      </div>

      <div className="grid gap-3 rounded-xl border border-[var(--erp-border)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.settings.auditTable}</span>
          <select
            value={draft.entityTable}
            onChange={(event) =>
              setDraft((current) => ({ ...current, entityTable: event.target.value }))
            }
            className={fieldClass}
          >
            <option value="">{t.settings.auditAllTables}</option>
            {ENTITY_TABLES.map((table) => (
              <option key={table} value={table}>
                {table}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.settings.auditAction}</span>
          <select
            value={draft.action}
            onChange={(event) =>
              setDraft((current) => ({ ...current, action: event.target.value }))
            }
            className={fieldClass}
          >
            <option value="">{t.settings.auditAllActions}</option>
            {ACTIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.settings.auditEntity}</span>
          <input
            value={draft.entityId}
            onChange={(event) =>
              setDraft((current) => ({ ...current, entityId: event.target.value }))
            }
            placeholder={t.settings.auditEntityHint}
            className={`${fieldClass} font-mono text-sm`}
            dir="ltr"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.settings.auditFrom}</span>
          <input
            type="date"
            value={draft.fromDate}
            onChange={(event) =>
              setDraft((current) => ({ ...current, fromDate: event.target.value }))
            }
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.settings.auditTo}</span>
          <input
            type="date"
            value={draft.toDate}
            onChange={(event) =>
              setDraft((current) => ({ ...current, toDate: event.target.value }))
            }
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={applyFilters}
            className="min-h-11 w-full rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
          >
            {t.settings.auditApply}
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.settings.auditEmpty}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--erp-border)] bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-start text-xs font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">{t.settings.auditWhen}</th>
                <th className="px-4 py-3">{t.settings.auditAction}</th>
                <th className="px-4 py-3">{t.settings.auditTable}</th>
                <th className="px-4 py-3">{t.settings.auditEntity}</th>
                <th className="px-4 py-3">{t.settings.auditDetails}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 tabular-nums text-slate-600" dir="ltr">
                    {row.created_at.replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="px-4 py-3 font-semibold">{row.action}</td>
                  <td className="px-4 py-3">{row.entity_table}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500" dir="ltr">
                    {row.entity_id ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setDetail(row)}
                      className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                    >
                      {t.settings.auditView}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && rows.length > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() =>
              setApplied((current) => ({ ...current, page: Math.max(1, (current.page ?? 1) - 1) }))
            }
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            {t.settings.auditPrev}
          </button>
          <span className="text-sm tabular-nums text-slate-500">
            {t.settings.auditPage.replace("{n}", String(page))}
          </span>
          <button
            type="button"
            disabled={!hasMore}
            onClick={() =>
              setApplied((current) => ({ ...current, page: (current.page ?? 1) + 1 }))
            }
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            {t.settings.auditNext}
          </button>
        </div>
      ) : null}

      {detail ? <AuditDetailDialog row={detail} onClose={() => setDetail(null)} /> : null}
    </div>
  );
}

function AuditDetailDialog({
  row,
  onClose,
}: {
  row: AuditLogRow;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, false);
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
        aria-labelledby="audit-detail-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="audit-detail-title" className="text-lg font-semibold text-slate-900">
          {t.settings.auditDetails}
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <dt className="font-medium text-slate-500">{t.settings.auditWhen}:</dt>
            <dd className="tabular-nums" dir="ltr">
              {row.created_at.replace("T", " ").slice(0, 19)}
            </dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="font-medium text-slate-500">{t.settings.auditAction}:</dt>
            <dd>{row.action}</dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="font-medium text-slate-500">{t.settings.auditTable}:</dt>
            <dd>{row.entity_table}</dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="font-medium text-slate-500">{t.settings.auditEntity}:</dt>
            <dd className="font-mono text-xs" dir="ltr">
              {row.entity_id ?? "—"}
            </dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="font-medium text-slate-500">{t.settings.auditActor}:</dt>
            <dd className="font-mono text-xs" dir="ltr">
              {row.actor_id ?? "—"}
            </dd>
          </div>
        </dl>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <JsonBlock title={t.settings.auditBefore} value={row.before_data} />
          <JsonBlock title={t.settings.auditAfter} value={row.after_data} />
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.settings.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  const text =
    value == null
      ? "—"
      : typeof value === "string"
        ? value
        : JSON.stringify(value, null, 2);
  return (
    <div className="rounded-xl border border-[var(--erp-border)] bg-slate-50 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
      <pre
        className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs text-slate-800"
        dir="ltr"
      >
        {text}
      </pre>
    </div>
  );
}
