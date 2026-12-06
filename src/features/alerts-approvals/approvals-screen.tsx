"use client";

import { useCallback, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { ListPager } from "@/components/list-pager";
import { useLanguage } from "@/contexts/language-context";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import {
  approveEmployee,
  listEmployeesByApproval,
  listEmployeesByApprovalForExport,
  rejectEmployee,
} from "@/features/employees/api";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import type { Employee } from "@/features/employees/types";

type Tab = "pending" | "approved" | "rejected";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function ApprovalsScreen() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>("pending");
  const [rows, setRows] = useState<Employee[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [exportRows, setExportRows] = useState<Employee[]>([]);
  const [exportTruncated, setExportTruncated] = useState(false);
  const {
    ready: exportReady,
    error: exportError,
    begin: beginExportLoad,
    loaded: markExportLoaded,
    fail: markExportFailed,
  } = useExportLoadState();
  const [exportTick, setExportTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listEmployeesByApproval(tab, { page });
      setRows(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.approvals.loadError);
      setRows([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [tab, page, t.approvals.loadError]);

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
    listEmployeesByApprovalForExport(tab)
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
  }, [beginExportLoad, markExportFailed, markExportLoaded, tab, exportTick]);

  const emptyLabel =
    tab === "pending"
      ? t.approvals.emptyPending
      : tab === "approved"
        ? t.approvals.emptyApproved
        : t.approvals.emptyRejected;

  const tabs: { id: Tab; label: string }[] = [
    { id: "pending", label: t.approvals.pending },
    { id: "approved", label: t.approvals.approved },
    { id: "rejected", label: t.approvals.rejected },
  ];

  const tabLabel =
    tab === "pending"
      ? t.approvals.pending
      : tab === "approved"
        ? t.approvals.approved
        : t.approvals.rejected;

  useRegisterPageExport(
    () => exportReady ? ({
      title: `${t.admin.menu.approvals} — ${tabLabel}`,
      filename: `approvals-${tab}`,
      columns: [
        { key: "code", header: t.employees.code },
        { key: "name", header: t.employees.nameEn },
        { key: "phone", header: t.employees.phone },
        { key: "shop", header: t.employees.shop },
        { key: "joining", header: t.approvals.joining },
        { key: "reason", header: t.approvals.reason },
      ],
      rows: exportRows.map((row) => ({
        code: row.employee_code,
        name: row.name_en,
        phone: row.phone,
        shop: row.store?.name_en ?? "",
        joining: row.date_of_joining,
        reason: row.rejection_reason,
      })),
    }) : null,
    undefined,
    () => exportError,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--erp-border)] bg-white p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setPage(1);
              setSelected(null);
            }}
            className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition ${
              tab === item.id
                ? "bg-[var(--erp-primary)] text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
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
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {emptyLabel}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            {rows.map((employee) => (
              <article
                key={employee.id}
                className="rounded-xl border border-[var(--erp-border)] bg-white p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-slate-900">{employee.name_en}</h2>
                    {employee.name_ar && (
                      <p className="text-sm text-slate-600">{employee.name_ar}</p>
                    )}
                    <div className="flex flex-wrap gap-2 text-sm text-slate-600">
                      <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono tabular-nums">
                        {employee.employee_code ?? "—"}
                      </span>
                      {employee.store && (
                        <span>
                          {employee.store.store_code
                            ? `${employee.store.store_code} · `
                            : ""}
                          {employee.store.name_en}
                        </span>
                      )}
                      {employee.phone && (
                        <span className="tabular-nums">{employee.phone}</span>
                      )}
                      {employee.date_of_joining && (
                        <span>
                          {t.approvals.joining}: {employee.date_of_joining}
                        </span>
                      )}
                    </div>
                    {tab === "rejected" && employee.rejection_reason && (
                      <p className="mt-2 text-sm text-red-700">
                        {t.approvals.reason}: {employee.rejection_reason}
                      </p>
                    )}
                  </div>
                  {tab === "pending" && (
                    <button
                      type="button"
                      onClick={() => setSelected(employee)}
                      className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
                    >
                      {t.approvals.review}
                    </button>
                  )}
                </div>
              </article>
            ))}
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

      {selected && (
        <ApprovalReviewDialog
          employee={selected}
          onClose={() => setSelected(null)}
          onDone={async () => {
            setSelected(null);
            setExportTick((n) => n + 1);
            await load();
          }}
        />
      )}
    </div>
  );
}

function ApprovalReviewDialog({
  employee,
  onClose,
  onDone,
}: {
  employee: Employee;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [salary, setSalary] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  async function onApprove() {
    const amount = Number(salary);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(t.approvals.salaryRequired);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await approveEmployee(employee.id, amount);
      await onDone();
    } catch {
      setError(t.approvals.approveError);
      setSaving(false);
    }
  }

  async function onReject() {
    if (!reason.trim()) {
      setError(t.approvals.reasonRequired);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rejectEmployee(employee.id, reason);
      await onDone();
    } catch {
      setError(t.approvals.rejectError);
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
        <h2 className="text-lg font-semibold text-slate-900">{employee.name_en}</h2>
        <p className="mt-1 font-mono text-sm tabular-nums text-slate-600">
          {employee.employee_code ?? "—"}
        </p>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">{t.employees.shop}</dt>
            <dd className="font-medium text-slate-900">
              {employee.store?.name_en ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{t.employees.phone}</dt>
            <dd className="font-medium tabular-nums text-slate-900">
              {employee.phone ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{t.employees.job}</dt>
            <dd className="font-medium text-slate-900">
              {employee.job_position ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">{t.approvals.joining}</dt>
            <dd className="font-medium tabular-nums text-slate-900">
              {employee.date_of_joining ?? "—"}
            </dd>
          </div>
        </dl>

        <label className="mt-4 block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.approvals.baseSalary}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={salary}
            onChange={(event) => setSalary(event.target.value)}
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <label className="mt-3 block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.approvals.rejectReason}</span>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className="w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 py-2 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2"
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.approvals.close}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onReject()}
            className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 disabled:opacity-60"
          >
            {saving ? t.common.loading : t.approvals.reject}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onApprove()}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.approvals.approve}
          </button>
        </div>
      </div>
    </div>
  );
}
