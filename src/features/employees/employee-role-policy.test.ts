import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const insertPolicy = readFileSync(
  new URL(
    "../../../supabase/migrations/011_security_lockdown.sql",
    import.meta.url,
  ),
  "utf8",
);
const approvalFunction = readFileSync(
  new URL(
    "../../../supabase/migrations/013_prelaunch_audit_fixes.sql",
    import.meta.url,
  ),
  "utf8",
);
const updateHardening = readFileSync(
  new URL(
    "../../../supabase/migrations/016_employee_store_update_hardening.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("employee database role protections", () => {
  it("requires a pending employee in the standard user's assigned store", () => {
    expect(insertPolicy).toContain("store_id = public.current_store_id()");
    expect(insertPolicy).toContain("approval_status = 'pending'");
    expect(insertPolicy).toContain(
      "NEW.store_id IS DISTINCT FROM public.current_store_id()",
    );
    expect(insertPolicy).toContain(
      "NEW.approval_status IS DISTINCT FROM 'pending'",
    );
  });

  it("allows only a first pending photo and validates employee attachment keys", () => {
    expect(updateHardening).toContain("OLD.photo_key IS NULL");
    expect(updateHardening).toContain("OLD.approval_status = 'pending'");
    expect(updateHardening).toContain("NEW.photo_key IS DISTINCT FROM OLD.photo_key");
    expect(updateHardening).toContain("/passport-[0-9]+");
    expect(updateHardening).toContain("/saudi-id-[0-9]+");
    expect(updateHardening).toContain("/baladiya-[0-9]+");
  });

  it("blocks salary access to admins and protects approval status", () => {
    expect(updateHardening).toContain(
      "CREATE POLICY employee_salaries_admin_all",
    );
    expect(updateHardening).toContain("USING (public.is_admin())");
    expect(approvalFunction).toContain("NOT public.is_admin()");
    expect(updateHardening).toContain(
      "NEW.approval_status IS DISTINCT FROM OLD.approval_status",
    );
    expect(updateHardening).toContain(
      "NEW.employment_status NOT IN ('active', 'inactive', 'terminated')",
    );
  });
});
