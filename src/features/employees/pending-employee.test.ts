import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingEmployeeInput } from "./types";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  single: vi.fn(),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      insert: mocks.insert,
    }),
  }),
}));

import { saveEmployee, submitPendingEmployee } from "./api";

const input: PendingEmployeeInput & {
  salary: number;
  store_id: string;
  approval_status: string;
} = {
  name_en: "  Example Employee  ",
  name_ar: " Arabic name ",
  email: " person@example.test ",
  date_of_joining: "2026-01-02",
  iqama_number: "1234567890",
  bank_name: " Bank ",
  bank_code: "RJHI",
  iban: "sa12 12345678901234567890",
  phone: "+966555555555",
  address: " Address ",
  store_id: "untrusted-store",
  job_position: "Manager",
  saudi_id_expiry: "2028-01-01",
  baladiya_expiry: "2027-01-01",
  is_external: true,
  external_employer_name: " Employer ",
  external_employer_phone: "123",
  care_of_details: " Care ",
  employment_status: "inactive",
  salary: 12345,
  approval_status: "approved",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.single.mockResolvedValue({
    data: { id: "employee-1", employee_code: "E-1", store: null },
    error: null,
  });
  mocks.insert.mockReturnValue({ select: () => ({ single: mocks.single }) });
});

describe("pending employee creation", () => {
  it("writes all permitted details while excluding salary and untrusted approval/store fields", async () => {
    await submitPendingEmployee(input, "assigned-store");

    expect(mocks.insert).toHaveBeenCalledWith({
      name_en: "Example Employee",
      name_ar: "Arabic name",
      email: "person@example.test",
      date_of_joining: "2026-01-02",
      iqama_number: "1234567890",
      bank_name: "Bank",
      bank_code: "RJHI",
      iban: "SA1212345678901234567890",
      phone: "+966555555555",
      address: "Address",
      job_position: "Manager",
      saudi_id_expiry: "2028-01-01",
      baladiya_expiry: "2027-01-01",
      is_external: true,
      external_employer_name: "Employer",
      external_employer_phone: "123",
      care_of_details: "Care",
      employment_status: "inactive",
      store_id: "assigned-store",
      approval_status: "pending",
      rejection_reason: null,
    });
    expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty("salary");
    expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty("base_salary");
  });

  it("clears external details when the employee is not external", async () => {
    await submitPendingEmployee({ ...input, is_external: false }, "assigned-store");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      is_external: false,
      external_employer_name: null,
      external_employer_phone: null,
      care_of_details: null,
    }));
  });

  it("propagates database permission failures", async () => {
    const error = new Error("not allowed");
    mocks.single.mockResolvedValue({ data: null, error });
    await expect(submitPendingEmployee(input, "other-store")).rejects.toBe(error);
  });

  it("does not let untrusted salary-shaped metadata alter the employee payload", async () => {
    await submitPendingEmployee(
      {
        ...input,
        base_salary: 99999,
        employee_salaries: [{ base_salary: 99999 }],
      } as PendingEmployeeInput,
      "assigned-store",
    );

    const payload = mocks.insert.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.salary).toBeUndefined();
    expect(payload.base_salary).toBeUndefined();
    expect(payload.employee_salaries).toBeUndefined();
    expect(payload.approval_status).toBe("pending");
  });

  it("creates admin-form employees as pending so approval owns salary creation", async () => {
    await saveEmployee({
      ...input,
      store_id: "assigned-store",
    });

    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        store_id: "assigned-store",
        approval_status: "pending",
      }),
    );
    expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty("salary");
  });
});
