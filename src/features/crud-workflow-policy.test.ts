import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/017_core_crud_workflow_guards.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("core CRUD database workflow guards", () => {
  it("keeps cash handovers append-only for standard users", () => {
    expect(migration).toContain("cash_handovers_protect_store");
    expect(migration).toContain(
      "NEW.handover_date IS DISTINCT FROM public.current_sale_date()",
    );
    expect(migration).toContain("handovers are immutable");
    expect(migration).toContain("OLD.slip_key IS NOT NULL");
  });

  it("settles credit bills from the locked database row total", () => {
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.settle_credit_bill");
    expect(migration).toContain("FOR UPDATE");
    expect(migration).toContain("v_paid := v_bill.total_amount");
    expect(migration).toContain("v_bill.payment_method <> 'Credit'");
    expect(migration).toContain("bills_validate_payment");
  });

  it("enforces bill uniqueness and nonnegative payroll invariants", () => {
    expect(migration).toContain("CREATE UNIQUE INDEX IF NOT EXISTS bills_company");
    expect(migration).toContain("monthly_payrolls_component_nonnegative");
    expect(migration).toContain("net_salary >= 0");
    expect(migration).toContain("cash_handovers_amount_positive");
    expect(migration).toContain("expenses_amount_positive");
  });

  it("protects vehicle-driver, shop-archive, and ledger state", () => {
    expect(migration).toContain("invalid_vehicle_assignment");
    expect(migration).toContain("employee_has_assigned_vehicle");
    expect(migration).toContain("shop_in_use");
    expect(migration).toContain(
      "ADD COLUMN IF NOT EXISTS deleted_at timestamptz",
    );
    expect(migration).toContain("audit_stakeholder_transactions");
    expect(migration).toContain("user_profiles_protect_last_admin");
    expect(migration).toContain("last_active_admin");
    expect(migration).toContain("list_store_employee_transfers");
  });
});
