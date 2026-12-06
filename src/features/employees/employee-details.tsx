"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/language-context";
import { getInstitutionSettings } from "@/features/settings-system/api";
import { createClient } from "@/lib/supabase/client";
import { EmployeeAdvances } from "@/features/advances/employee-advances";
import { EmployeeTransfers } from "@/features/transfers/employee-transfers";
import { canExportEmployeeDocuments, type EmployeeDocLabels } from "./employee-document-pack";
import {
  downloadEmployeeProfilePdf,
  downloadMandoobPackPdf,
} from "./employee-documents-pdf";
import { getEmployee } from "./api";
import { bankOptionLabel } from "./saudi-banks";
import { EmployeePhotoSlot } from "./employee-card";
import { ArchiveEmployeeDialog, EmployeeFormDialog } from "./employee-dialogs";
import type { Employee } from "./types";

export function EmployeeDetails({ id }: { id: string }) {
  const { t, dir } = useLanguage();
  const router = useRouter();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [canExport, setCanExport] = useState(false);
  const [exporting, setExporting] = useState<"profile" | "mandoob" | null>(null);

  useEffect(() => {
    let active = true;
    getEmployee(id)
      .then((row) => {
        if (!active) return;
        setEmployee(row);
        if (!row) setError(t.employees.notFound);
      })
      .catch(() => {
        if (active) setError(t.employees.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, t.employees.loadError, t.employees.notFound]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!data.user) return null;
        return supabase
          .from("user_profiles")
          .select("role")
          .eq("id", data.user.id)
          .maybeSingle();
      })
      .then((result) => {
        if (!active) return;
        const role = result && "data" in result ? result.data?.role : null;
        setCanExport(canExportEmployeeDocuments(typeof role === "string" ? role : null));
      })
      .catch(() => {
        if (active) setCanExport(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function documentLabels(): EmployeeDocLabels {
    return {
      profileTitle: t.employees.profilePdfTitle,
      packTitle: t.employees.mandoobTitle,
      code: t.employees.code,
      nameEn: t.employees.nameEn,
      nameAr: t.employees.nameAr,
      shop: t.employees.shop,
      job: t.employees.job,
      phone: t.employees.phone,
      email: t.employees.email,
      joining: t.employees.joining,
      iqama: t.employees.iqama,
      iqamaExpiry: t.employees.iqamaExpiry,
      baladiyaExpiry: t.employees.baladiyaExpiry,
      bank: t.employees.bank,
      bankCode: t.employees.bankCode,
      iban: t.employees.iban,
      employer: t.employees.employer,
      employerPhone: t.employees.employerPhone,
      careOf: t.employees.careOf,
      passport: t.employees.passportDoc,
      iqamaCard: t.employees.iqamaCard,
      baladiyaCard: t.employees.baladiyaCard,
      missing: t.employees.docMissing,
    };
  }

  async function exportDocument(kind: "profile" | "mandoob") {
    if (!employee || !canExport) return;
    setExporting(kind);
    setError(null);
    try {
      const institution = await getInstitutionSettings();
      const labels = documentLabels();
      const locale = dir === "rtl" ? "ar" : "en";
      if (kind === "profile") {
        await downloadEmployeeProfilePdf(employee, labels, locale, institution);
      } else {
        await downloadMandoobPackPdf(employee, labels, locale, institution);
      }
    } catch {
      setError(t.employees.docError);
    } finally {
      setExporting(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">{t.common.loading}</p>;
  }

  if (!employee) {
    return (
      <div className="space-y-4">
        <BackLink />
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error ?? t.employees.notFound}
        </p>
      </div>
    );
  }

  const statusLabel =
    employee.employment_status === "active"
      ? t.employees.statusActive
      : employee.employment_status === "inactive"
        ? t.employees.statusInactive
        : t.employees.statusTerminated;

  const facts = [
    [t.employees.shop, employee.store ? `${employee.store.store_code ?? ""} ${employee.store.name_en}`.trim() : null],
    [t.employees.job, employee.job_position],
    [t.employees.status, statusLabel],
    [t.employees.phone, employee.phone],
    [t.employees.email, employee.email],
    [t.employees.address, employee.address],
    [t.employees.iqama, employee.iqama_number],
    [t.employees.joining, employee.date_of_joining],
    [t.employees.iqamaExpiry, employee.saudi_id_expiry],
    [t.employees.baladiyaExpiry, employee.baladiya_expiry],
    [t.employees.bankCode, bankOptionLabel(employee.bank_code, dir === "rtl") || null],
    [t.employees.bank, employee.bank_name],
    [t.employees.iban, employee.iban],
    [t.employees.external, employee.is_external ? t.employees.external : null],
    [t.employees.employer, employee.external_employer_name],
    [t.employees.employerPhone, employee.external_employer_phone],
    [t.employees.careOf, employee.care_of_details],
  ] as const;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <BackLink />
      <article className="space-y-5 rounded-xl border border-[var(--erp-border)] bg-white p-5">
        <EmployeePhotoSlot
          photoKey={employee.photo_key}
          name={employee.name_en}
        />
        <div className="space-y-2">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">{employee.name_en}</h2>
          {employee.name_ar && <p className="text-lg text-slate-600">{employee.name_ar}</p>}
          <span className="inline-flex rounded-lg bg-slate-100 px-2 py-1 font-mono text-sm tabular-nums text-slate-700">
            {t.employees.code}: {employee.employee_code ?? "—"}
          </span>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="mt-1 font-medium text-slate-900">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        <div className="flex flex-wrap gap-2">
          {canExport ? (
            <>
              <button
                type="button"
                onClick={() => void exportDocument("profile")}
                disabled={exporting !== null}
                className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {exporting === "profile" ? t.common.loading : t.employees.profilePdf}
              </button>
              <button
                type="button"
                onClick={() => void exportDocument("mandoob")}
                disabled={exporting !== null}
                className="min-h-11 rounded-xl border border-[var(--erp-primary)] px-4 text-sm font-semibold text-[var(--erp-primary)] disabled:opacity-60"
              >
                {exporting === "mandoob" ? t.common.loading : t.employees.mandoobPdf}
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.employees.edit}
          </button>
          <button
            type="button"
            onClick={() => setArchiving(true)}
            className="min-h-11 rounded-xl border border-red-200 px-4 text-sm font-medium text-red-700"
          >
            {t.employees.archive}
          </button>
        </div>
      </article>
      <EmployeeAdvances employeeId={employee.id} />
      <EmployeeTransfers employeeId={employee.id} />
      {editing && (
        <EmployeeFormDialog
          employee={employee}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEmployee(saved);
            setEditing(false);
          }}
        />
      )}
      {archiving && (
        <ArchiveEmployeeDialog
          employee={employee}
          onClose={() => setArchiving(false)}
          onArchived={() => router.replace("/employees")}
        />
      )}
    </div>
  );
}

function BackLink() {
  const { t, dir } = useLanguage();
  return (
    <Link
      href="/employees"
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-3 text-sm font-medium text-slate-700"
    >
      <ArrowLeft className={`size-4 ${dir === "rtl" ? "rotate-180" : ""}`} />
      {t.common.back}
    </Link>
  );
}
