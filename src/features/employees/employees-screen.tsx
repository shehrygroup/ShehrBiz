"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Tags, Wallet } from "lucide-react";
import { ListPager } from "@/components/list-pager";
import { useLanguage } from "@/contexts/language-context";
import { useExportLoadState, useRegisterPageExport } from "@/features/printing/export-context";
import { LabelsDialog } from "@/features/printing/labels-dialog";
import { EXPORT_LIST_CAP } from "@/lib/list-page";
import { listEmployees, listEmployeesForExport, listShopOptions } from "./api";
import { EmployeeCard } from "./employee-card";
import { ArchiveEmployeeDialog, EmployeeFormDialog } from "./employee-dialogs";
import type { Employee, EmploymentStatus, ShopOption } from "./types";

const fieldClass =
  "min-h-11 rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function EmployeesScreen() {
  const { t } = useLanguage();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [exportRows, setExportRows] = useState<Employee[]>([]);
  const [exportTruncated, setExportTruncated] = useState(false);
  const {
    ready: exportReady,
    error: exportError,
    begin: beginExportLoad,
    loaded: markExportLoaded,
    fail: markExportFailed,
  } = useExportLoadState();
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<EmploymentStatus | "">("");
  const [storeFilter, setStoreFilter] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formEmployee, setFormEmployee] = useState<Employee | null | "new">(null);
  const [archiveTarget, setArchiveTarget] = useState<Employee | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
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
      .then((rows) => {
        if (active) setShops(rows);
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
      const result = await listEmployees({
        page,
        q: query,
        employment_status: statusFilter,
        store_id: storeFilter,
      });
      setEmployees(result.rows);
      setHasMore(result.hasMore);
    } catch {
      setError(t.employees.loadError);
      setEmployees([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [page, query, statusFilter, storeFilter, t.employees.loadError]);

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
    listEmployeesForExport({
      q: query,
      employment_status: statusFilter,
      store_id: storeFilter,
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
  }, [beginExportLoad, markExportFailed, markExportLoaded, query, statusFilter, storeFilter, exportTick]);

  const hasFilters = Boolean(query.trim() || statusFilter || storeFilter);

  useRegisterPageExport(
    () =>
      exportReady
        ? {
            title: t.admin.menu.employees,
            filename: "employees-report",
            subtitle: `${exportRows.length} employee(s)${
              hasFilters ? " · Filtered view" : ""
            }`,
            summary: [
              { label: "Employees", value: String(exportRows.length) },
            ],
            columns: [
              { key: "code", header: t.employees.code },
              { key: "name", header: t.employees.nameEn, weight: 1.4 },
              { key: "phone", header: t.employees.phone },
              { key: "email", header: t.employees.email, weight: 1.3 },
              { key: "job", header: t.employees.job },
              { key: "shop", header: t.employees.shop },
              { key: "status", header: t.employees.status },
            ],
            rows: exportRows.map((row) => ({
              code: row.employee_code,
              name: row.name_en,
              phone: row.phone,
              email: row.email,
              job: row.job_position,
              shop: row.store?.name_en ?? "",
              status: row.employment_status,
            })),
          }
        : null,
    undefined,
    () => exportError,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <input
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          placeholder={t.employees.search}
          aria-label={t.employees.search}
          className={`${fieldClass} w-full sm:max-w-md`}
        />
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as EmploymentStatus | "");
            setPage(1);
          }}
          aria-label={t.employees.status}
          className={`${fieldClass} w-full sm:w-auto`}
        >
          <option value="">{t.common.filterAll}</option>
          <option value="active">{t.employees.statusActive}</option>
          <option value="inactive">{t.employees.statusInactive}</option>
          <option value="terminated">{t.employees.statusTerminated}</option>
        </select>
        <select
          value={storeFilter}
          onChange={(event) => {
            setStoreFilter(event.target.value);
            setPage(1);
          }}
          aria-label={t.employees.shop}
          className={`${fieldClass} w-full sm:w-auto sm:min-w-[12rem]`}
        >
          <option value="">{t.employees.filterAllShops}</option>
          {shops.map((shop) => (
            <option key={shop.id} value={shop.id}>
              {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
            </option>
          ))}
        </select>
        <Link
          href="/employees/payroll"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-4 text-sm font-semibold text-slate-800"
        >
          <Wallet className="size-4" />
          {t.payroll.open}
        </Link>
        <button
          type="button"
          onClick={() => setLabelsOpen(true)}
          disabled={exportRows.length === 0}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
        >
          <Tags className="size-4" />
          {t.labels.open}
        </button>
        <button
          type="button"
          onClick={() => setFormEmployee("new")}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
        >
          <Plus className="size-4" />
          {t.employees.add}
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
      ) : employees.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {hasFilters ? t.employees.emptySearch : t.employees.empty}
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {employees.map((employee) => (
              <EmployeeCard
                key={employee.id}
                employee={employee}
                onEdit={() => setFormEmployee(employee)}
                onArchive={() => setArchiveTarget(employee)}
              />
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

      {formEmployee !== null && (
        <EmployeeFormDialog
          employee={formEmployee === "new" ? null : formEmployee}
          onClose={() => setFormEmployee(null)}
          onSaved={() => {
            setFormEmployee(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}
      {archiveTarget && (
        <ArchiveEmployeeDialog
          employee={archiveTarget}
          onClose={() => setArchiveTarget(null)}
          onArchived={() => {
            setArchiveTarget(null);
            setExportTick((n) => n + 1);
            void load();
          }}
        />
      )}
      {labelsOpen ? (
        <LabelsDialog employees={exportRows} onClose={() => setLabelsOpen(false)} />
      ) : null}
    </div>
  );
}
