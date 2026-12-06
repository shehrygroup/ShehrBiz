"use client";

import { useEffect, useState } from "react";
import { PhotoField } from "@/components/media/photo-field";
import { useLanguage } from "@/contexts/language-context";
import { deleteR2Object, uploadEntityImage } from "@/lib/r2/upload-client";
import {
  defaultIdCardLayout,
  getIdCardTemplate,
  saveIdCardTemplate,
} from "./id-card-templates-api";
import type { IdCardLayout, IdCardTemplate } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function IdCardTemplatesPanel() {
  const { t } = useLanguage();
  const [template, setTemplate] = useState<IdCardTemplate | null>(null);
  const [name, setName] = useState("default");
  const [layout, setLayout] = useState<IdCardLayout>(defaultIdCardLayout());
  const [frontKey, setFrontKey] = useState<string | null>(null);
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getIdCardTemplate();
        if (!active) return;
        setTemplate(data);
        setName(data?.name ?? "default");
        setLayout(data?.layout ?? defaultIdCardLayout());
        setFrontKey(data?.front_background_key ?? null);
      } catch {
        if (active) setError(t.settings.idCardLoadError);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [t.settings.idCardLoadError]);

  async function clearBackground() {
    setError(null);
    setSaved(false);
    setFrontFile(null);

    if (!frontKey && !template?.id) return;

    try {
      const previousKey = frontKey;
      if (!template?.id) {
        setFrontKey(null);
        return;
      }
      const next = await saveIdCardTemplate(
        {
          name,
          layout,
          front_background_key: null,
        },
        template.id,
      );
      setTemplate(next);
      setFrontKey(next.front_background_key);
      setSaved(true);
      if (previousKey) await deleteR2Object(previousKey).catch(() => undefined);
    } catch {
      setError(t.settings.idCardSaveError);
    }
  }

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      let next = await saveIdCardTemplate(
        {
          name,
          layout,
          front_background_key: frontKey,
        },
        template?.id || undefined,
      );

      if (frontFile) {
        const nextFront = await uploadEntityImage({
          file: frontFile,
          prefix: "templates",
          entityId: next.id,
          filename: `id-card-front-${Date.now()}.webp`,
          preset: "document",
        });
        const previousFrontKey = next.front_background_key;
        next = await saveIdCardTemplate(
          {
            name,
            layout,
            front_background_key: nextFront,
          },
          next.id,
        );
        if (previousFrontKey && previousFrontKey !== nextFront) {
          await deleteR2Object(previousFrontKey);
        }
      }

      setTemplate(next);
      setFrontKey(next.front_background_key);
      setFrontFile(null);
      setSaved(true);
    } catch {
      setError(t.settings.idCardSaveError);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-500">{t.common.loading}</p>;

  return (
    <form
      onSubmit={(event) => void onSave(event)}
      className="space-y-4 rounded-xl border border-[var(--erp-border)] bg-white p-4"
    >
      <p className="text-sm text-slate-500">{t.settings.idCardSubtitle}</p>
      <p className="text-sm text-slate-500">{t.settings.idCardDefaultHint}</p>

      <div
        className="mx-auto h-48 w-[120px] rounded-xl border border-[var(--erp-border)] bg-cover bg-center"
        style={{ backgroundImage: "url(/brand/id-card-front-template.png)" }}
        aria-hidden
      />

      {error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {t.settings.idCardSaved}
        </p>
      ) : null}

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-700">{t.settings.idCardName}</span>
        <input
          className={fieldClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <PhotoField
        objectKey={frontKey}
        pendingFile={frontFile}
        onPick={setFrontFile}
        preset="document"
        label={t.settings.idCardFront}
        pendingLabel={t.settings.idCardBgPending}
        uploadLabel={t.settings.idCardBgUpload}
        changeLabel={t.settings.idCardBgChange}
        clearLabel={t.settings.idCardBgClear}
        onClear={() => void clearBackground()}
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{t.settings.idCardFields}</legend>
        {(
          [
            ["show_job", t.settings.idCardShowJob],
            ["show_shop", t.settings.idCardShowShop],
            ["show_phone", t.settings.idCardShowPhone],
            ["show_email", t.settings.idCardShowEmail],
            ["show_iqama", t.settings.idCardShowIqama],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex min-h-11 items-center gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={layout[key]}
              onChange={(event) =>
                setLayout((current) => ({ ...current, [key]: event.target.checked }))
              }
              className="size-4 rounded border-slate-300"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-700">
          {t.settings.idCardCompanyOverride}
        </span>
        <input
          className={fieldClass}
          value={layout.company_override}
          onChange={(event) =>
            setLayout((current) => ({ ...current, company_override: event.target.value }))
          }
          placeholder={t.settings.idCardCompanyPlaceholder}
        />
      </label>

      <button
        type="submit"
        disabled={saving}
        className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {saving ? t.common.loading : t.settings.save}
      </button>
    </form>
  );
}
