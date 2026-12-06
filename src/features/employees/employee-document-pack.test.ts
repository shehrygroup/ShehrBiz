import { describe, expect, it } from "vitest";
import {
  buildEmployeeProfileFacts,
  buildMandoobPackPlan,
  canExportEmployeeDocuments,
  employeeDocumentFilename,
  resolveMandoobPage,
  type EmployeeDocLabels,
} from "./employee-document-pack";
import type { Employee } from "./types";

const labels: EmployeeDocLabels = {
  profileTitle: "Employee profile",
  packTitle: "Mandoob document pack",
  code: "Employee ID",
  nameEn: "Name (English)",
  nameAr: "Name (Arabic)",
  shop: "Shop",
  job: "Job",
  phone: "Mobile",
  email: "Email",
  joining: "Joining",
  iqama: "Iqama",
  iqamaExpiry: "Iqama expiry",
  baladiyaExpiry: "Baladiya expiry",
  bank: "Bank",
  bankCode: "Bank code",
  iban: "IBAN",
  employer: "Employer",
  employerPhone: "Employer phone",
  careOf: "Care of",
  passport: "Passport photo",
  iqamaCard: "Iqama card",
  baladiyaCard: "Baladiya card",
  missing: "Not on file",
};

function employee(partial: Partial<Employee> = {}): Employee {
  return {
    id: "emp-1",
    employee_code: "EMP-0001",
    name_en: "Ana Saleh",
    name_ar: "آنا صالح",
    email: "ana@example.com",
    date_of_joining: "2024-03-01",
    iqama_number: "1234567890",
    bank_name: "Al Rajhi",
    bank_code: "RJHI",
    iban: "SA0000000000000000000000",
    photo_key: "photos/ana.webp",
    phone: "0550000000",
    address: "Riyadh",
    store_id: "store-1",
    job_position: "Cashier",
    saudi_id_key: null,
    saudi_id_expiry: "2026-06-15",
    baladiya_key: "cards/baladiya.webp",
    baladiya_expiry: "2027-01-01",
    is_external: false,
    external_employer_name: "Acme",
    external_employer_phone: "050",
    care_of_details: "Office",
    approval_status: "approved",
    rejection_reason: null,
    employment_status: "active",
    created_at: "2024-03-01",
    store: {
      id: "store-1",
      store_code: "SHP-001",
      name_en: "Olaya",
      name_ar: "العليا",
    },
    ...partial,
  };
}

describe("employee document pack", () => {
  it("allows document export only for admin", () => {
    expect(canExportEmployeeDocuments("admin")).toBe(true);
    expect(canExportEmployeeDocuments("store_user")).toBe(false);
    expect(canExportEmployeeDocuments(null)).toBe(false);
  });

  it("includes bank fields for admin and hides them otherwise", () => {
    const admin = buildEmployeeProfileFacts(employee(), labels, {
      includeBank: true,
      locale: "en",
    });
    const store = buildEmployeeProfileFacts(employee(), labels, {
      includeBank: false,
      locale: "en",
    });
    expect(admin.map((fact) => fact.key)).toContain("iban");
    expect(store.map((fact) => fact.key)).not.toContain("iban");
    expect(store.map((fact) => fact.key)).not.toContain("bank");
    expect(admin.find((fact) => fact.key === "shop")?.value).toBe("SHP-001 · Olaya");
    expect(admin.find((fact) => fact.key === "iqamaExpiry")?.value).toContain("/");
    expect(admin.map((fact) => fact.key)).not.toContain("employer");
  });

  it("adds employer details only for external people and uses the Arabic shop name", () => {
    const facts = buildEmployeeProfileFacts(employee({ is_external: true }), labels, {
      includeBank: true,
      locale: "ar",
    });
    expect(facts.find((fact) => fact.key === "shop")?.value).toBe("SHP-001 · العليا");
    expect(facts.find((fact) => fact.key === "employer")?.value).toBe("Acme");
    expect(facts.find((fact) => fact.key === "careOf")?.value).toBe("Office");
    expect(employeeDocumentFilename("profile", "EMP-0001", "emp-1")).toBe(
      "employee-profile-emp0001",
    );
  });

  it("plans a Mandoob page for every card and labels missing files", () => {
    const plan = buildMandoobPackPlan(employee(), labels);
    expect(plan.map((page) => page.slot)).toEqual(["passport", "iqama", "baladiya"]);
    expect(plan[0]?.objectKey).toBe("photos/ana.webp");
    expect(plan[1]?.objectKey).toBeNull();
    expect(plan[1]?.missingLabel).toBe("Iqama card: Not on file");

    const missing = resolveMandoobPage(plan[1]!, "data:image/webp;base64,abc");
    expect(missing.missing).toBe(true);
    expect(missing.imageSrc).toBeNull();

    const failedFetch = resolveMandoobPage(plan[0]!, null);
    expect(failedFetch.missing).toBe(true);

    const ready = resolveMandoobPage(plan[2]!, "data:image/webp;base64,abc");
    expect(ready.missing).toBe(false);
    expect(ready.imageSrc).toContain("base64");
    expect(employeeDocumentFilename("mandoob", null, "emp-1")).toBe("mandoob-pack-emp1");
  });
});
