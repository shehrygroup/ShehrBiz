export type PayrollShop = {
  id: string;
  store_code: string | null;
  name_en: string;
  name_ar: string | null;
};

export type PayrollEmployee = {
  id: string;
  employee_code: string | null;
  name_en: string;
  name_ar: string | null;
  iqama_number: string | null;
  bank_name: string | null;
  bank_code: string | null;
  iban: string | null;
  date_of_joining: string | null;
  phone: string | null;
  email: string | null;
  store_id: string | null;
  store_code: string | null;
  store_name_en: string | null;
  store_name_ar: string | null;
};

export type SalaryRow = {
  employee_id: string;
  base_salary: number;
  effective_from: string;
};

export type PayrollDraft = {
  employeeId: string;
  employeeCode: string | null;
  nameEn: string;
  nameAr: string | null;
  iqama: string | null;
  bank: string | null;
  bankCode: string | null;
  iban: string | null;
  phone: string | null;
  email: string | null;
  storeId: string | null;
  storeCode: string | null;
  storeNameEn: string | null;
  storeNameAr: string | null;
  payrollId: string | null;
  base: number;
  bonus: number;
  advances: number;
  deductions: number;
  saved: boolean;
};
