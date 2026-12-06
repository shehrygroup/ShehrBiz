import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(() => {
    throw new Error("database should not be called for invalid input");
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: mocks.createClient,
}));

import { saveAdvance } from "./advances/api";
import { updateBillCredit } from "./billing/api";
import { createHandover } from "./cash-handover/api";
import { saveExpense } from "./expenses/api";
import { savePayroll } from "./payroll/api";
import { saveShop } from "./shops/api";
import { addTransaction } from "./stakeholders/api";
import { saveVehicle } from "./vehicles/api";

describe("CRUD input validation", () => {
  it("rejects invalid expense, advance, and handover amounts before I/O", async () => {
    await expect(
      saveExpense({
        store_id: "store-1",
        category: "Other",
        payment_method: "Cash",
        amount: 0,
        notes: "",
      }),
    ).rejects.toThrow("invalid_expense");
    await expect(
      saveAdvance({
        employeeId: "employee-1",
        storeId: "store-1",
        amount: Number.NaN,
        paymentMethod: "Cash",
        notes: "",
      }),
    ).rejects.toThrow("invalid_advance");
    await expect(
      createHandover({
        storeId: "store-1",
        handoverType: "bank_deposit",
        amount: -1,
      }),
    ).rejects.toThrow("invalid_handover");
  });

  it("rejects invalid bill settlement without trusting a client total", async () => {
    await expect(updateBillCredit("bill-1", "partial", -1)).rejects.toThrow(
      "invalid_bill_payment",
    );
  });

  it("rejects invalid payroll components, net, and period", async () => {
    const valid = {
      employeeId: "employee-1",
      employeeCode: null,
      nameEn: "Employee",
      nameAr: null,
      iqama: null,
      bank: null,
      bankCode: null,
      iban: null,
      phone: null,
      email: null,
      storeId: null,
      storeCode: null,
      storeNameEn: null,
      storeNameAr: null,
      payrollId: null,
      base: 100,
      bonus: 0,
      advances: 0,
      deductions: 101,
      saved: false,
    };

    await expect(savePayroll(2026, 1, [valid])).rejects.toThrow(
      "invalid_payroll",
    );
    await expect(
      savePayroll(2026, 13, [{ ...valid, deductions: 0 }]),
    ).rejects.toThrow("invalid_payroll");
  });

  it("rejects blank core entity names and invalid stakeholder amounts", async () => {
    await expect(
      saveShop({
        name_en: " ",
        name_ar: "",
        category: "",
        google_map_url: "",
        cr_expiry: "",
        license_expiry: "",
        rent_expiry: "",
      }),
    ).rejects.toThrow("shop_name_required");
    await expect(
      saveVehicle({
        plate_en: "",
        plate_ar: " ",
        model: "",
        chassis_no: "",
        store_id: "",
        assigned_employee_id: "",
        status: "active",
        istimara_expiry: "",
        insurance_expiry: "",
        fahas_expiry: "",
        operating_card_expiry: "",
      }),
    ).rejects.toThrow("vehicle_plate_required");
    await expect(
      addTransaction({
        stakeholder_id: "stakeholder-1",
        txn_type: "Capital",
        amount: 0,
        txn_date: "2026-01-01",
        notes: "",
      }),
    ).rejects.toThrow("invalid_stakeholder_transaction");
  });
});
