"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useReactToPrint } from "react-to-print";
import { useLanguage } from "@/contexts/language-context";
import {
  defaultLabelPrintSettings,
  getLabelPrintSettings,
} from "@/features/settings-system/api";
import type { LabelPrintMode, LabelPrintSettings } from "@/features/settings-system/types";
import {
  A4LabelSheet,
  LABEL_PRINT_STYLES,
  ThermalLabelStrip,
} from "./address-labels";
import { A4_LABEL_COUNT, type LabelEmployee } from "./label-types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

function toLabelEmployee(row: {
  id: string;
  employee_code: string | null;
  name_en: string;
  name_ar: string | null;
  job_position: string | null;
  store: { store_code: string | null; name_en: string; name_ar: string | null } | null;
}): LabelEmployee {
  return {
    id: row.id,
    employee_code: row.employee_code,
    name_en: row.name_en,
    name_ar: row.name_ar,
    job_position: row.job_position,
    store_code: row.store?.store_code ?? null,
    store_name_en: row.store?.name_en ?? null,
    store_name_ar: row.store?.name_ar ?? null,
  };
}

export function LabelsDialog({
  employees,
  onClose,
}: {
  employees: Array<{
    id: string;
    employee_code: string | null;
    name_en: string;
    name_ar: string | null;
    job_position: string | null;
    store: { store_code: string | null; name_en: string; name_ar: string | null } | null;
  }>;
  onClose: () => void;
}) {
  const { t, dir } = useLanguage();
  const printRef = useRef<HTMLDivElement>(null);
  const [settings, setSettings] = useState<LabelPrintSettings>(defaultLabelPrintSettings());
  const [mode, setMode] = useState<LabelPrintMode>("a4_33");
  const [startIndex, setStartIndex] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(employees.map((e) => e.id)));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, false);

  useEffect(() => {
    let active = true;
    getLabelPrintSettings()
      .then((row) => {
        if (!active) return;
        setSettings(row);
        setMode(row.mode);
      })
      .catch(() => {
        if (active) setError(t.labels.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.labels.loadError]);

  const chosen = useMemo(
    () =>
      employees
        .filter((row) => selected.has(row.id))
        .map(toLabelEmployee),
    [employees, selected],
  );

  const thermalPageStyle = `
    @page { size: ${settings.width_mm || 70}mm ${settings.height_mm || 25.4}mm; margin: 0; }
    ${LABEL_PRINT_STYLES.replace("@page { size: A4; margin: 0; }", "")}
  `;

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: "ShehryBiz-labels",
    pageStyle: mode === "thermal" ? thermalPageStyle : LABEL_PRINT_STYLES,
    onPrintError: () => setError(t.labels.printError),
  });

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll(on: boolean) {
    setSelected(on ? new Set(employees.map((row) => row.id)) : new Set());
  }

  function onPrintClick() {
    if (chosen.length === 0) {
      setError(t.labels.noneSelected);
      return;
    }
    setError(null);
    handlePrint();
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
        aria-labelledby="labels-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--erp-border)] bg-white shadow-xl"
      >
        <div className="border-b border-[var(--erp-border)] p-5">
          <h2 id="labels-title" className="text-lg font-semibold text-slate-900">
            {t.labels.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{t.labels.subtitle}</p>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {loading ? (
            <p className="text-sm text-slate-500">{t.common.loading}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-slate-700">{t.labels.mode}</span>
                  <select
                    value={mode}
                    onChange={(event) => setMode(event.target.value as LabelPrintMode)}
                    className={fieldClass}
                  >
                    <option value="a4_33">{t.labels.modeA4}</option>
                    <option value="thermal">{t.labels.modeThermal}</option>
                  </select>
                </label>
                {mode === "a4_33" ? (
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-slate-700">
                      {t.labels.startPosition}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={A4_LABEL_COUNT}
                      value={startIndex}
                      onChange={(event) =>
                        setStartIndex(
                          Math.min(
                            A4_LABEL_COUNT,
                            Math.max(1, Number(event.target.value) || 1),
                          ),
                        )
                      }
                      className={`${fieldClass} tabular-nums`}
                    />
                  </label>
                ) : (
                  <p className="content-end text-sm text-slate-500">
                    {t.labels.thermalSize
                      .replace("{w}", String(settings.width_mm))
                      .replace("{h}", String(settings.height_mm))}
                  </p>
                )}
              </div>
              <p className="text-sm tabular-nums text-slate-500">
                {t.labels.thermalSize
                  .replace("{w}", String(settings.width_mm || 70))
                  .replace("{h}", String(settings.height_mm || 25.4))}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => selectAll(true)}
                  className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                >
                  {t.labels.selectAll}
                </button>
                <button
                  type="button"
                  onClick={() => selectAll(false)}
                  className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-medium text-slate-700"
                >
                  {t.labels.clearSelection}
                </button>
                <span className="content-center text-sm tabular-nums text-slate-500">
                  {t.labels.selectedCount.replace("{n}", String(chosen.length))}
                </span>
              </div>

              <ul className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-[var(--erp-border)] p-2">
                {employees.map((row) => {
                  const name =
                    dir === "rtl" && row.name_ar ? row.name_ar : row.name_en;
                  const label = row.employee_code
                    ? `${row.employee_code} · ${name}`
                    : name;
                  return (
                    <li key={row.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={selected.has(row.id)}
                          onChange={() => toggle(row.id)}
                          className="size-4 accent-[var(--erp-primary)]"
                        />
                        <span className="text-sm font-medium text-slate-800">{label}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          {/* Off-screen print source */}
          <div className="pointer-events-none absolute -left-[9999px] top-0" aria-hidden>
            <div ref={printRef}>
              {mode === "a4_33" ? (
                <A4LabelSheet
                  employees={chosen}
                  startIndex={startIndex}
                  widthMm={settings.width_mm || 70}
                  heightMm={settings.height_mm || 25.4}
                  preferArabic={dir === "rtl"}
                />
              ) : (
                <ThermalLabelStrip
                  employees={chosen}
                  widthMm={settings.width_mm || 70}
                  heightMm={settings.height_mm || 25.4}
                  preferArabic={dir === "rtl"}
                />
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--erp-border)] p-5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.labels.cancel}
          </button>
          <button
            type="button"
            onClick={onPrintClick}
            disabled={loading}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {t.labels.print}
          </button>
        </div>
      </div>
    </div>
  );
}
