"use client";

import { useEffect, useRef, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useReactToPrint } from "react-to-print";
import { PrivateR2Image } from "@/components/media/private-r2-image";
import { useLanguage } from "@/contexts/language-context";
import {
  downloadIdCardPdf,
  qrDataUrlForText,
  urlToDataUrl,
  type IdCardPdfInput,
} from "@/features/printing/id-card-pdf";
import {
  defaultIdCardLayout,
  getIdCardTemplate,
} from "@/features/settings-system/id-card-templates-api";
import type { IdCardLayout } from "@/features/settings-system/types";
import { fetchViewUrl } from "@/lib/r2/upload-client";
import type { Employee } from "./types";

const DEFAULT_FRONT = "/brand/id-card-front-template.png";
const ACCENT_RED = "#C8102E";

/** CR80 portrait — system printer, not PDF. */
const ID_CARD_PRINT_STYLES = `
  @page { size: 54mm 85.6mm; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; }
  .id-card-print-root {
    width: 54mm !important;
    height: 85.6mm !important;
    max-width: none !important;
    margin: 0 !important;
    border-radius: 0 !important;
    border: none !important;
    box-shadow: none !important;
    overflow: hidden !important;
    position: relative !important;
  }
`;

async function objectKeyToDataUrl(objectKey: string | null): Promise<string | null> {
  if (!objectKey) return null;
  try {
    const viewUrl = await fetchViewUrl(objectKey);
    return urlToDataUrl(viewUrl);
  } catch {
    return null;
  }
}

export function IdCardDialog({
  employee,
  onClose,
}: {
  employee: Employee;
  onClose: () => void;
}) {
  const { t, dir } = useLanguage();
  const printRef = useRef<HTMLDivElement>(null);
  const [companyOverlay, setCompanyOverlay] = useState("");
  const [layout, setLayout] = useState<IdCardLayout>(defaultIdCardLayout());
  const [frontKey, setFrontKey] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  const name =
    dir === "rtl" && employee.name_ar ? employee.name_ar : employee.name_en;
  const shopName =
    dir === "rtl" && employee.store?.name_ar ? employee.store.name_ar : employee.store?.name_en;
  const shop = employee.store?.store_code
    ? `${employee.store.store_code}${shopName ? ` · ${shopName}` : ""}`
    : shopName ?? "";

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `id-card-${employee.employee_code ?? employee.id}`,
    pageStyle: ID_CARD_PRINT_STYLES,
    onPrintError: () => setError(t.employees.idCardError),
  });

  useEffect(() => {
    let active = true;
    void getIdCardTemplate()
      .then((template) => {
        if (!active) return;
        // Logo is baked into the artwork; only overlay text when override is set.
        setCompanyOverlay(template?.layout.company_override?.trim() ?? "");
        setLayout(template?.layout ?? defaultIdCardLayout());
        setFrontKey(template?.front_background_key ?? null);
      })
      .catch(() => {
        /* keep defaults */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void qrDataUrlForText(employee.employee_code || employee.id).then((url) => {
      if (active) setQrPreview(url);
    });
    return () => {
      active = false;
    };
  }, [employee.employee_code, employee.id]);

  async function buildCardInput(): Promise<IdCardPdfInput> {
    const [photo, backgroundFromR2, qr] = await Promise.all([
      objectKeyToDataUrl(employee.photo_key),
      objectKeyToDataUrl(frontKey),
      qrDataUrlForText(employee.employee_code || employee.id),
    ]);
    const background = backgroundFromR2 || (await urlToDataUrl(DEFAULT_FRONT));
    return {
      name: employee.name_en,
      code: employee.employee_code ?? "—",
      job: employee.job_position ?? "",
      shop: employee.store?.store_code
        ? `${employee.store.store_code}${employee.store.name_en ? ` · ${employee.store.name_en}` : ""}`
        : employee.store?.name_en ?? "",
      phone: employee.phone ?? "",
      email: employee.email ?? "",
      iqama: employee.iqama_number ?? "",
      company: companyOverlay,
      photoDataUrl: photo,
      backgroundDataUrl: background,
      qrDataUrl: qr,
      filename: `id-card-${employee.employee_code ?? employee.id}`,
      layout,
    };
  }

  async function download() {
    setSaving(true);
    setError(null);
    try {
      await downloadIdCardPdf(await buildCardInput());
      setSaving(false);
    } catch {
      setError(t.employees.idCardError);
      setSaving(false);
    }
  }

  function printCard() {
    setError(null);
    handlePrint();
  }

  const previewBg = !frontKey
    ? { backgroundImage: `url(${DEFAULT_FRONT})`, backgroundSize: "cover" as const }
    : undefined;

  const showJob = Boolean(layout.show_job && employee.job_position);
  const showShop = Boolean(layout.show_shop && shop);
  const showPhone = Boolean(layout.show_phone && employee.phone);
  const showEmail = Boolean(layout.show_email && employee.email);
  const showIqama = Boolean(layout.show_iqama && employee.iqama_number);
  const detailCount =
    Number(showJob) + Number(showShop) + Number(showPhone) + Number(showEmail) + Number(showIqama);
  const sparseText = detailCount === 0 && !companyOverlay;
  /** Pull code/name up under the photo when optional lines are missing. */
  const textTop = sparseText ? "48%" : detailCount <= 2 ? "50%" : "52%";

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
        aria-labelledby="id-card-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="id-card-title" className="text-lg font-semibold text-slate-900">
          {t.employees.idCard}
        </h2>

        <div
          ref={printRef}
          className="id-card-print-root relative mx-auto mt-4 w-full max-w-[216px] overflow-hidden rounded-xl border border-[var(--erp-border)] shadow-sm"
          style={{ aspectRatio: "54 / 85.6", ...previewBg }}
        >
          {frontKey ? (
            <PrivateR2Image
              objectKey={frontKey}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              fallback={<div className="absolute inset-0 bg-white" />}
            />
          ) : null}

          <div
            className="absolute left-1/2 top-[18.5%] h-[30%] w-[48%] -translate-x-1/2 overflow-hidden rounded-full border-2 bg-slate-900"
            style={{ borderColor: ACCENT_RED }}
          >
            <PrivateR2Image
              objectKey={employee.photo_key}
              alt={name}
              className="h-full w-full object-cover"
              fallback={
                <div className="flex h-full items-center justify-center px-2 text-center text-[9px] text-white/70">
                  {t.employees.photoPending}
                </div>
              }
            />
          </div>

          <div
            className="absolute inset-x-3 flex flex-col items-center text-center"
            style={{ top: textTop, gap: sparseText ? 1 : 2 }}
          >
            {companyOverlay ? (
              <p className="w-full truncate text-[9px] font-semibold leading-tight text-[#8B1A1A]">
                {companyOverlay}
              </p>
            ) : null}
            <p className="w-full truncate text-[10px] uppercase leading-tight tracking-wide text-slate-900">
              {employee.employee_code ?? "—"}
            </p>
            <p
              className={`w-full truncate font-bold leading-tight text-slate-900 ${
                sparseText ? "text-base" : "text-sm"
              }`}
            >
              {name}
            </p>
            {showJob ? (
              <p
                className="mt-0.5 inline-block max-w-[95%] truncate rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white"
                style={{ backgroundColor: ACCENT_RED }}
              >
                {employee.job_position}
              </p>
            ) : null}
            {showShop ? (
              <p className="w-full truncate text-[10px] leading-tight text-slate-800">{shop}</p>
            ) : null}
            {showPhone ? (
              <p className="w-full truncate text-[10px] leading-tight tabular-nums text-slate-800">
                {employee.phone}
              </p>
            ) : null}
            {showEmail ? (
              <p className="w-full truncate text-[10px] leading-tight text-slate-800">
                {employee.email}
              </p>
            ) : null}
            {showIqama ? (
              <p className="w-full truncate text-[10px] leading-tight tabular-nums text-slate-800">
                {employee.iqama_number}
              </p>
            ) : null}
          </div>

          {qrPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrPreview}
              alt=""
              className="absolute bottom-[5%] right-[6%] h-[15%] w-[15%] bg-white object-contain p-0.5"
            />
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.employees.cancel}
          </button>
          <button
            type="button"
            onClick={printCard}
            disabled={saving}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
          >
            {t.employees.idCardPrint}
          </button>
          <button
            type="button"
            onClick={() => void download()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.employees.idCardDownload}
          </button>
        </div>
      </div>
    </div>
  );
}
