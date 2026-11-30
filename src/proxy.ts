import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { hasSupabaseEnv } from "@/lib/supabase/public-env";
import {
  homePathForRole,
  isAdminPath,
  isStorePath,
} from "@/lib/auth/redirects";
import type { AppRole } from "@/lib/auth/roles";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!hasSupabaseEnv()) {
    if (pathname === "/") {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (isAdminPath(pathname) || isStorePath(pathname)) {
      return new NextResponse("Authentication is not configured.", { status: 503 });
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication is not configured." },
        { status: 503 },
      );
    }
    return NextResponse.next();
  }

  const { supabase, user, getResponse } = await updateSession(request);

  const isPublic =
    pathname === "/login" ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon");

  if (!user) {
    if (pathname === "/" || isAdminPath(pathname) || isStorePath(pathname)) {
      return redirectWithSession(request, getResponse(), "/login");
    }
    return getResponse();
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("role, is_active, deleted_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    await supabase.auth.signOut();
    return redirectWithSession(request, getResponse(), "/login", "profile");
  }

  if (!profile) {
    await supabase.auth.signOut();
    return redirectWithSession(request, getResponse(), "/login", "profile");
  }

  if (!profile.is_active || profile.deleted_at) {
    await supabase.auth.signOut();
    return redirectWithSession(request, getResponse(), "/login", "inactive");
  }

  if (profile.role !== "admin" && profile.role !== "store_user") {
    await supabase.auth.signOut();
    return redirectWithSession(request, getResponse(), "/login", "profile");
  }

  const role = profile.role as AppRole;
  const home = homePathForRole(role);

  if (pathname === "/" || pathname === "/login") {
    return redirectWithSession(request, getResponse(), home);
  }

  // Store users MUST be blocked from all Admin routes
  if (role === "store_user" && isAdminPath(pathname)) {
    return redirectWithSession(request, getResponse(), "/home");
  }

  if (role === "admin" && isStorePath(pathname)) {
    return redirectWithSession(request, getResponse(), "/dashboard");
  }

  if (!isPublic && !isAdminPath(pathname) && !isStorePath(pathname)) {
    if (pathname.startsWith("/api/")) {
      return getResponse();
    }
  }

  return getResponse();
}

function redirectWithSession(
  request: NextRequest,
  supabaseResponse: NextResponse,
  pathname: string,
  error?: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  if (error) url.searchParams.set("error", error);

  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of supabaseResponse.headers.getSetCookie()) {
    redirectResponse.headers.append("set-cookie", cookie);
  }
  return redirectResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
