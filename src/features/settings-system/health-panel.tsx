"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/language-context";
import { formatBytes } from "@/lib/format-bytes";
import { loadGovernanceHealth } from "./governance-api";
import type { GovernanceHealth } from "./types";

type StorageHealth = {
  databaseBytes: number | null;
  databaseLimitBytes: number;
  filesBytes: number | null;
  filesMinimum: boolean;
  filesLimitBytes: number;
  filesStatus?: "available" | "not_configured" | "unavailable";
  filesMissingConfig?: string[];
};

export function HealthPanel() {
  const { t } = useLanguage();
  const [health, setHealth] = useState<GovernanceHealth | null>(null);
  const [storage, setStorage] = useState<StorageHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadGovernanceHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setError(t.settings.healthLoadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    fetch("/api/admin/storage")
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as StorageHealth;
      })
      .then((usage) => {
        if (active) setStorage(usage);
      })
      .catch(() => {
        if (active) setStorage(null);
      });
    return () => {
      active = false;
    };
  }, [t.settings.healthLoadError]);

  const keepAliveValue = health?.keepAliveAt
    ? health.keepAliveAt.replace("T", " ").slice(0, 19)
    : t.settings.healthKeepAliveNever;

  const keepAliveHint = health?.keepAliveStatus
    ? t.settings.healthKeepAliveStatus.replace("{status}", health.keepAliveStatus)
    : t.settings.healthKeepAliveHint;

  const database = storageCard(
    storage?.databaseBytes ?? null,
    storage?.databaseLimitBytes ?? 500 * 1024 * 1024,
    false,
    t.settings.storageUsed,
    t.settings.storageMinimum,
    t.settings.storagePercent,
    t.settings.storageWarning,
    t.settings.storageUnavailable,
  );
  const files = storageCard(
    storage?.filesBytes ?? null,
    storage?.filesLimitBytes ?? 10 * 1024 * 1024 * 1024,
    storage?.filesMinimum ?? false,
    t.settings.storageUsed,
    t.settings.storageMinimum,
    t.settings.storagePercent,
    t.settings.storageWarning,
    t.settings.storageUnavailable,
  );
  const filesHint =
    storage?.filesStatus === "not_configured" &&
    storage.filesMissingConfig?.length
      ? t.settings.storageMissingConfiguration.replace(
          "{names}",
          storage.filesMissingConfig.join(", "),
        )
      : storage?.filesStatus === "unavailable"
        ? t.settings.storageConnectionError
        : files.hint;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{t.settings.tabHealth}</h2>
        <p className="mt-1 text-sm text-slate-600">{t.settings.healthSubtitle}</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {loading || !health ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <HealthCard
              label={t.settings.healthKeepAlive}
              value={keepAliveValue}
              hint={keepAliveHint}
            />
            <HealthCard
              label={t.settings.healthTrashTotal}
              value={String(health.trashTotal)}
              hint={t.settings.healthTrashHint}
            />
            <HealthCard
              label={t.settings.healthAudit}
              value={String(health.auditLast7d)}
              hint={t.settings.healthAuditHint}
            />
            <HealthCard
              label={t.settings.trashEmployees}
              value={String(health.employeesArchived)}
              hint={t.settings.healthArchivedOnly}
            />
            <HealthCard
              label={t.settings.trashShops}
              value={String(health.shopsArchived)}
              hint={t.settings.healthArchivedOnly}
            />
            <HealthCard
              label={t.settings.trashVehicles}
              value={String(health.vehiclesArchived)}
              hint={t.settings.healthArchivedOnly}
            />
            <HealthCard
              label={t.settings.trashUsers}
              value={String(health.usersArchived)}
              hint={t.settings.healthArchivedOnly}
            />
            <HealthCard label={t.settings.storageDatabase} value={database.value} hint={database.hint} />
            <HealthCard label={t.settings.storageFiles} value={files.value} hint={filesHint} />
          </div>
          <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-3 text-sm text-slate-600">
            {t.settings.healthCronNote}
          </p>
        </>
      )}
    </div>
  );
}

function storageCard(
  used: number | null,
  limit: number,
  minimum: boolean,
  usedLabel: string,
  minimumLabel: string,
  percentLabel: string,
  warningLabel: string,
  unavailableLabel: string,
): { value: string; hint: string } {
  if (used === null || limit <= 0) {
    return { value: "—", hint: unavailableLabel };
  }
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const amount = (minimum ? minimumLabel : usedLabel)
    .replace("{used}", formatBytes(used))
    .replace("{limit}", formatBytes(limit));
  const hint = percent >= 75 ? `${amount} · ${warningLabel}` : amount;
  return { value: percentLabel.replace("{n}", String(percent)), hint };
}

function HealthCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--erp-border)] bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
