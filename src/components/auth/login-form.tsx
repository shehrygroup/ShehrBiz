"use client";

import { FormEvent, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AppRole } from "@/lib/auth/roles";
import { homePathForRole } from "@/lib/auth/redirects";
import { useLanguage } from "@/contexts/language-context";
import { cn } from "@/lib/utils";
import { classifyAuthError, type LoginError } from "@/components/auth/login-errors";
import {
  getRememberedEmail,
  getRememberedEmailServerSnapshot,
  subscribeRememberedEmail,
  writeRememberedEmail,
} from "@/components/auth/login-remember-email";

export function LoginForm() {
  const { t, setLang } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const inactiveFromRedirect = searchParams.get("error") === "inactive";
  const profileFromRedirect = searchParams.get("error") === "profile";
  const rememberedEmail = useSyncExternalStore(
    subscribeRememberedEmail,
    getRememberedEmail,
    getRememberedEmailServerSnapshot,
  );
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const email = emailDraft ?? rememberedEmail;
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<LoginError | null>(
    inactiveFromRedirect ? "inactive" : profileFromRedirect ? "profile" : null,
  );
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);

  function triggerShake() {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const trimmed = email.trim();

    if (!trimmed || !password) {
      setError("invalid");
      setLoading(false);
      triggerShake();
      return;
    }

    writeRememberedEmail(rememberMe ? trimmed : null);

    try {
      const supabase = createClient();
      const { data, error: signError } = await supabase.auth.signInWithPassword({
        email: trimmed,
        password,
      });

      if (signError || !data.user || !data.session) {
        setError(classifyAuthError(signError ?? {}));
        setLoading(false);
        triggerShake();
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("user_profiles")
        .select("role, is_active, preferred_lang, deleted_at")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError) {
        await supabase.auth.signOut();
        setError("profile");
        setLoading(false);
        triggerShake();
        return;
      }

      if (!profile?.is_active || profile.deleted_at) {
        await supabase.auth.signOut();
        setError("inactive");
        setLoading(false);
        triggerShake();
        return;
      }

      if (profile.role !== "admin" && profile.role !== "store_user") {
        await supabase.auth.signOut();
        setError("profile");
        setLoading(false);
        triggerShake();
        return;
      }

      if (profile.preferred_lang === "en" || profile.preferred_lang === "ar") {
        setLang(profile.preferred_lang);
      }

      router.replace(homePathForRole(profile.role as AppRole));
      router.refresh();
    } catch (err) {
      setError(classifyAuthError(err instanceof Error ? err : {}));
      setLoading(false);
      triggerShake();
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className={cn("space-y-5", shake && "animate-login-shake-card")}
      onAnimationEnd={() => setShake(false)}
      noValidate
    >
      <div>
        <label
          htmlFor="email"
          className="mb-2 block text-start text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300"
        >
          {t.login.email}
        </label>
        <div className="group relative">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex w-11 items-center justify-center text-slate-400 transition-colors group-focus-within:text-[#D97706] dark:text-slate-500 dark:group-focus-within:text-[#F59E0B]">
            <Mail className="size-[18px]" strokeWidth={1.8} aria-hidden />
          </div>
          <input
            id="email"
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmailDraft(e.target.value)}
            placeholder={t.login.emailPlaceholder}
            disabled={loading}
            className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50/90 ps-11 pe-4 text-base text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-[#D97706] focus:ring-2 focus:ring-[#F59E0B]/25 disabled:opacity-80 dark:border-slate-200/15 dark:bg-[#0A1624]/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#F59E0B] sm:h-[50px]"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-2 block text-start text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-300"
        >
          {t.login.password}
        </label>
        <div className="group relative">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex w-11 items-center justify-center text-slate-400 transition-colors group-focus-within:text-[#D97706] dark:text-slate-500 dark:group-focus-within:text-[#F59E0B]">
            <Lock className="size-[18px]" strokeWidth={1.8} aria-hidden />
          </div>
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t.login.passwordPlaceholder}
            disabled={loading}
            className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50/90 px-12 text-start text-base text-slate-900 outline-none transition-all duration-200 placeholder:text-slate-400 focus:border-[#D97706] focus:ring-2 focus:ring-[#F59E0B]/25 disabled:opacity-80 dark:border-slate-200/15 dark:bg-[#0A1624]/90 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#F59E0B] sm:h-[50px]"
          />
          <button
            type="button"
            className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-slate-400 transition-colors hover:text-slate-700 focus:outline-none focus:text-[#D97706] dark:hover:text-slate-200 dark:focus:text-[#F59E0B]"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
          >
            {showPassword ? (
              <EyeOff className="size-[19px]" strokeWidth={1.8} />
            ) : (
              <Eye className="size-[19px]" strokeWidth={1.8} />
            )}
          </button>
        </div>
      </div>

      <div className="flex items-center pt-0.5">
        <label
          htmlFor="rememberMe"
          className="group inline-flex cursor-pointer select-none items-center gap-2.5 py-1.5"
        >
          <span className="relative flex items-center justify-center">
            <input
              id="rememberMe"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="peer sr-only"
            />
            <span className="flex size-[18px] items-center justify-center rounded-[5px] border border-slate-300 bg-slate-50 transition-all duration-150 peer-checked:border-[#F59E0B] peer-checked:bg-gradient-to-br peer-checked:from-[#F59E0B] peer-checked:to-[#D97706] peer-focus-visible:ring-2 peer-focus-visible:ring-[#F59E0B]/50 dark:border-slate-500/70 dark:bg-[#0A1624]" />
            <svg
              className="pointer-events-none absolute size-3 text-[#0A1624] opacity-0 transition-opacity duration-150 peer-checked:opacity-100"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              viewBox="0 0 24 24"
              aria-hidden
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </span>
          <span className="text-sm text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-white">
            {t.login.rememberMe}
          </span>
        </label>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {t.login[error]}
        </p>
      ) : null}

      <div className="pt-1">
        <button
          type="submit"
          disabled={loading}
          className="group relative h-12 w-full overflow-hidden rounded-xl bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FCD34D] px-5 text-[15px] font-semibold text-[#0A1624] shadow-gold-cta transition-all duration-200 hover:-translate-y-0.5 hover:shadow-gold-cta-hover focus:outline-none focus:ring-2 focus:ring-[#FDE68A] focus:ring-offset-2 focus:ring-offset-white active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-80 disabled:hover:translate-y-0 dark:focus:ring-offset-[#0F2136] sm:h-[52px]"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-[-20deg] transition-transform duration-700 ease-out group-hover:translate-x-full"
          />
          {loading ? (
            <span className="relative flex items-center justify-center gap-2.5">
              <svg
                className="size-4 animate-spin text-[#0A1624]"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden
              >
                <circle
                  className="opacity-30"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className="opacity-95"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              <span>{t.login.signingIn}</span>
            </span>
          ) : (
            <span className="relative flex items-center justify-center gap-2">
              <span>{t.login.submit}</span>
              <svg
                className="size-4 transition-transform duration-200 ltr:group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                viewBox="0 0 24 24"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                />
              </svg>
            </span>
          )}
        </button>
      </div>

      <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
        {t.login.noSignup}
      </p>
    </form>
  );
}
