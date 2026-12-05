export type EmploymentStatus = "active" | "inactive" | "terminated";

export type ShopOption = {
  id: string;
  store_code: string | null;
  name_en: string;
  name_ar: string | null;
};

/** Store-facing employee picker row (no salary fields). */
export type StoreEmployeeRef = {
  id: string;
  employee_code: string | null;
  name_en: string;
  name_ar: string | null;
};

export type EmployeeCardState = {
  saudi_id_key: string | null;
  saudi_id_expiry: string | null;
  baladiya_key: string | null;
  baladiya_expiry: string | null;
  cleanup_pending?: boolean;
};

export type Employee = {
  id: string;
  employee_code: string | null;
  name_en: string;
  name_ar: string | null;
  email: string | null;
  date_of_joining: string | null;
  iqama_number: string | null;
  bank_name: string | null;
  bank_code: string | null;
  iban: string | null;
  photo_key: string | null;
  phone: string | null;
  address: string | null;
  store_id: string | null;
  job_position: string | null;
  saudi_id_key: string | null;
  saudi_id_expiry: string | null;
  baladiya_key: string | null;
  baladiya_expiry: string | null;
  is_external: boolean;
  external_employer_name: string | null;
  external_employer_phone: string | null;
  care_of_details: string | null;
  approval_status: "pending" | "approved" | "rejected" | string;
  rejection_reason: string | null;
  employment_status: EmploymentStatus;
  created_at: string;
  store: ShopOption | null;
};

export type EmployeeInput = {
  name_en: string;
  name_ar: string;
  email: string;
  date_of_joining: string;
  iqama_number: string;
  bank_name: string;
  bank_code: string;
  iban: string;
  phone: string;
  address: string;
  store_id: string;
  job_position: string;
  saudi_id_expiry: string;
  baladiya_expiry: string;
  is_external: boolean;
  external_employer_name: string;
  external_employer_phone: string;
  care_of_details: string;
  employment_status: EmploymentStatus;
};

export type PendingEmployeeInput = Omit<EmployeeInput, "store_id">;
