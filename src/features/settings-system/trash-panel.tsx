"use client";

import { useCallback, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import { useRegisterPageExport } from "@/features/printing/export-context";
import { TRASH_LIST_CAP } from "@/lib/list-page";
import { listTrashItems, restoreTrashItem } from "./governance-api";
import type { TrashItem } from "./types";

export function TrashPanel() {
  const { t } = useLanguage();
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<TrashItem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await listTrashItems());
    } catch {
      setError(t.settings.trashLoadError);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t.settings.trashLoadError]);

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
    title: t.settings.tabTrash,
    filename: "trash",
    columns: [
      { key: "table", header: t.settings.auditTable },
      { key: "label", header: t.settings.trashLabel },
      { key: "when", header: t.settings.trashWhen },
    ],
    rows: items.map((row) => ({
      table: row.table,
      label: row.label,
      when: row.deleted_at,
    })),
  }));

  async function onConfirmRestore() {
    if (!confirmTarget) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await restoreTrashItem(confirmTarget);
      setItems((current) =>
        current.filter(
          (row) => !(row.id === confirmTarget.id && row.table === confirmTarget.table),
        ),
      );
      setMessage(t.settings.trashRestored);
      setConfirmTarget(null);
    } catch {
      setError(t.settings.trashRestoreError);
    } finally {
      setBusy(false);
    }
  }

  function tableLabel(table: TrashItem["table"]): string {
    switch (table) {
      case "employees":
        return t.settings.trashEmployees;
      case "stores":
        return t.settings.trashShops;
      case "vehicles":
        return t.settings.trashVehicles;
      case "expenses":
        return t.settings.trashExpenses;
      case "tax_companies":
        return t.settings.trashCompanies;
      case "user_profiles":
        return t.settings.trashUsers;
      case "stakeholders":
        return t.settings.trashStakeholders;
      default:
        return table;
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{t.settings.tabTrash}</h2>
        <p className="mt-1 text-sm text-slate-600">{t.settings.trashSubtitle}</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </p>
      ) : null}

      {items.length >= TRASH_LIST_CAP ? (
        <p className="text-sm text-amber-700">
          {/* API hard-caps at 50; at exact cap we may have truncated silently. */}
          {t.common.exportTruncated.replace("{n}", String(TRASH_LIST_CAP))}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.settings.trashEmpty}
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={`${item.table}-${item.id}`}
              className="flex flex-col gap-3 rounded-xl border border-[var(--erp-border)] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {tableLabel(item.table)}
                </p>
                <p className="font-semibold text-slate-900">{item.label}</p>
                <p className="text-xs tabular-nums text-slate-500" dir="ltr">
                  {item.deleted_at.replace("T", " ").slice(0, 19)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(item)}
                className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
              >
                {t.settings.trashRestore}
              </button>
            </div>
          ))}
        </div>
      )}

      {confirmTarget ? (
        <TrashRestoreDialog
          label={confirmTarget.label}
          table={tableLabel(confirmTarget.table)}
          busy={busy}
          onClose={() => {
            if (!busy) setConfirmTarget(null);
          }}
          onConfirm={() => void onConfirmRestore()}
        />
      ) : null}
    </div>
  );
}

function TrashRestoreDialog({
  label,
  table,
  busy,
  onClose,
  onConfirm,
}: {
  label: string;
  table: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLanguage();
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, busy);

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
        aria-labelledby="trash-restore-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="trash-restore-title" className="text-lg font-semibold text-slate-900">
          {t.settings.trashRestoreTitle}
        </h2>
        <p className="text-sm text-slate-600">
          {t.settings.trashRestoreBody.replace("{label}", label).replace("{table}", table)}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-60"
          >
            {t.settings.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? t.common.loading : t.settings.trashRestore}
          </button>
        </div>
      </div>
    </div>
  );
}
