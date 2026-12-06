import { createClient } from "@/lib/supabase/client";
import {
  EXPORT_LIST_CAP,
  normalizeListPage,
  orIlikeColumns,
  sliceListPage,
  type ListExportResult,
  type ListPageParams,
  type ListPageResult,
} from "@/lib/list-page";
import { computeVatReturn } from "@/lib/vat-return";
import { fetchAllPages } from "@/lib/supabase/fetch-all";
import {
  defaultPaidAmount,
  defaultStatusForMethod,
  quarterDateRange,
  round2,
} from "./calc";
import type {
  Bill,
  BillCompanyRef,
  BillInput,
  BillPaymentMethod,
  BillPaymentStatus,
  ShopRef,
  TaxCompany,
  TaxCompanyHit,
  TaxCompanyInput,
  VatQuarter,
  VatSummary,
} from "./types";

const companyColumns = `
  id, company_code, name_en, name_ar, tax_id, cr_number, address, phone, phone_alt,
  email, salesperson_phone, deleted_at, created_at
`;

const billColumns = `
  id, bill_code, store_id, company_id, bill_number, bill_date, payment_method,
  payment_status, paid_amount, amount_excl_tax, tax_amount, total_amount, zatca_qr_raw, created_at,
  store:stores!bills_store_id_fkey(id, store_code, name_en, name_ar),
  company:tax_companies!bills_company_id_fkey(id, company_code, name_en, name_ar, tax_id)
`;

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function asShop(value: unknown): ShopRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as ShopRef;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asCompanyRef(value: unknown): BillCompanyRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const company = row as BillCompanyRef;
  if (!company.id || !company.name_en) return null;
  return company;
}

function asPaymentMethod(value: unknown): BillPaymentMethod {
  const method = String(value);
  if (method === "Card" || method === "Cash" || method === "Transfer" || method === "Credit") {
    return method;
  }
  return "Cash";
}

function asPaymentStatus(value: unknown): BillPaymentStatus {
  const status = String(value);
  if (status === "unpaid" || status === "partial" || status === "paid") return status;
  return "paid";
}

function asCompany(row: Record<string, unknown>): TaxCompany {
  return {
    id: String(row.id),
    company_code: row.company_code ? String(row.company_code) : null,
    name_en: String(row.name_en ?? ""),
    name_ar: row.name_ar ? String(row.name_ar) : null,
    tax_id: row.tax_id ? String(row.tax_id) : null,
    cr_number: row.cr_number ? String(row.cr_number) : null,
    address: row.address ? String(row.address) : null,
    phone: row.phone ? String(row.phone) : null,
    phone_alt: row.phone_alt ? String(row.phone_alt) : null,
    email: row.email ? String(row.email) : null,
    salesperson_phone: row.salesperson_phone ? String(row.salesperson_phone) : null,
    deleted_at: row.deleted_at ? String(row.deleted_at) : null,
    created_at: String(row.created_at ?? ""),
  };
}

function asHit(row: Record<string, unknown>): TaxCompanyHit {
  return {
    id: String(row.id),
    company_code: row.company_code ? String(row.company_code) : null,
    name_en: String(row.name_en ?? ""),
    name_ar: row.name_ar ? String(row.name_ar) : null,
    tax_id: row.tax_id ? String(row.tax_id) : null,
  };
}

function asBill(row: Record<string, unknown>): Bill {
  return {
    id: String(row.id),
    bill_code: row.bill_code ? String(row.bill_code) : null,
    store_id: String(row.store_id),
    company_id: row.company_id ? String(row.company_id) : null,
    bill_number: row.bill_number ? String(row.bill_number) : null,
    bill_date: String(row.bill_date),
    payment_method: asPaymentMethod(row.payment_method),
    payment_status: asPaymentStatus(row.payment_status),
    paid_amount: num(row.paid_amount),
    amount_excl_tax: num(row.amount_excl_tax),
    tax_amount: num(row.tax_amount),
    total_amount: num(row.total_amount),
    zatca_qr_raw: row.zatca_qr_raw ? String(row.zatca_qr_raw) : null,
    created_at: String(row.created_at ?? ""),
    store: asShop(row.store),
    company: asCompanyRef(row.company),
  };
}

export async function getAssignedShop(): Promise<ShopRef | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("user_profiles")
    .select(
      "store:stores!user_profiles_assigned_store_id_fkey(id, store_code, name_en, name_ar)",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return asShop(data?.store);
}

export async function listShops(): Promise<ShopRef[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .is("deleted_at", null)
    .order("store_code", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ShopRef[];
}

export type TaxCompanyListFilters = ListPageParams & {
  q?: string;
};

export async function listTaxCompanies(
  filters: TaxCompanyListFilters = {},
): Promise<ListPageResult<TaxCompany>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);
  let query = supabase
    .from("tax_companies")
    .select(companyColumns)
    .is("deleted_at", null)
    .order("company_code", { ascending: true })
    .range(from, to);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["company_code", "name_en", "name_ar", "tax_id", "phone", "email"],
        needle,
      ),
    );
  }
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asCompany(row as Record<string, unknown>));
  return sliceListPage(mapped, page, pageSize);
}

export async function listTaxCompaniesForExport(
  filters: Omit<TaxCompanyListFilters, "page" | "pageSize"> = {},
): Promise<ListExportResult<TaxCompany>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  let query = supabase
    .from("tax_companies")
    .select(companyColumns)
    .is("deleted_at", null)
    .order("company_code", { ascending: true })
    .range(0, cap);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["company_code", "name_en", "name_ar", "tax_id", "phone", "email"],
        needle,
      ),
    );
  }
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asCompany(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function saveTaxCompany(input: TaxCompanyInput, id?: string): Promise<TaxCompany> {
  const supabase = createClient();
  const payload = {
    name_en: input.name_en.trim(),
    name_ar: blank(input.name_ar),
    tax_id: blank(input.tax_id),
    cr_number: blank(input.cr_number),
    address: blank(input.address),
    phone: blank(input.phone),
    phone_alt: blank(input.phone_alt),
    email: blank(input.email),
    salesperson_phone: blank(input.salesperson_phone),
  };

  if (id) {
    const { data, error } = await supabase
      .from("tax_companies")
      .update(payload)
      .eq("id", id)
      .select(companyColumns)
      .single();
    if (error) throw error;
    return asCompany(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from("tax_companies")
    .insert(payload)
    .select(companyColumns)
    .single();
  if (error) throw error;
  return asCompany(data as Record<string, unknown>);
}

export async function softDeleteTaxCompany(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("tax_companies")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("tax_company_not_found");
}

export async function searchTaxCompanies(query: string): Promise<TaxCompanyHit[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("search_tax_companies", { q: query.trim() });
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => asHit(row));
}

export async function quickAddTaxCompany(input: {
  nameEn: string;
  nameAr?: string;
  taxId?: string;
}): Promise<TaxCompanyHit> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("quick_add_tax_company", {
    p_name_en: input.nameEn.trim(),
    p_name_ar: blank(input.nameAr ?? ""),
    p_tax_id: blank(input.taxId ?? ""),
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("quick add failed");
  return asHit(row as Record<string, unknown>);
}

export type BillListFilters = ListPageParams & {
  storeId?: string;
  fromDate?: string;
  toDate?: string;
};

export async function listBills(
  filters: BillListFilters = {},
): Promise<ListPageResult<Bill>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);
  let query = supabase
    .from("bills")
    .select(billColumns)
    .order("bill_date", { ascending: false })
    .range(from, to);
  if (filters.storeId) query = query.eq("store_id", filters.storeId);
  if (filters.fromDate) query = query.gte("bill_date", filters.fromDate);
  if (filters.toDate) query = query.lte("bill_date", filters.toDate);
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asBill(row as Record<string, unknown>));
  return sliceListPage(mapped, page, pageSize);
}

export async function listBillsForExport(
  filters: Omit<BillListFilters, "page" | "pageSize"> = {},
): Promise<ListExportResult<Bill>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  let query = supabase
    .from("bills")
    .select(billColumns)
    .order("bill_date", { ascending: false })
    .range(0, cap);
  if (filters.storeId) query = query.eq("store_id", filters.storeId);
  if (filters.fromDate) query = query.gte("bill_date", filters.fromDate);
  if (filters.toDate) query = query.lte("bill_date", filters.toDate);
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asBill(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function findDuplicateBillNumber(
  companyId: string,
  billNumber: string,
  excludeId?: string,
): Promise<boolean> {
  if (!companyId || !billNumber.trim()) return false;
  const supabase = createClient();
  let query = supabase
    .from("bills")
    .select("id")
    .eq("company_id", companyId)
    .eq("bill_number", billNumber.trim())
    .limit(1);
  if (excludeId) query = query.neq("id", excludeId);
  const { data, error } = await query;
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

export async function createBill(input: BillInput): Promise<Bill> {
  if (
    !Number.isFinite(input.amountExclTax) ||
    !Number.isFinite(input.taxAmount) ||
    !Number.isFinite(input.totalAmount) ||
    input.amountExclTax < 0 ||
    input.taxAmount < 0 ||
    input.totalAmount <= 0 ||
    round2(input.amountExclTax + input.taxAmount) !== round2(input.totalAmount)
  ) {
    throw new Error("invalid_bill_amounts");
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const status =
    input.paymentMethod === "Credit"
      ? input.paymentStatus
      : defaultStatusForMethod(input.paymentMethod);
  const paid =
    input.paymentMethod === "Credit"
      ? round2(input.paidAmount)
      : defaultPaidAmount(input.paymentMethod, input.totalAmount, status);

  const { data, error } = await supabase
    .from("bills")
    .insert({
      store_id: input.storeId,
      company_id: input.companyId,
      bill_number: blank(input.billNumber),
      bill_date: input.billDate,
      payment_method: input.paymentMethod,
      payment_status: status,
      paid_amount: paid,
      amount_excl_tax: round2(input.amountExclTax),
      tax_amount: round2(input.taxAmount),
      total_amount: round2(input.totalAmount),
      zatca_qr_raw: input.zatcaQrRaw,
      created_by: user?.id ?? null,
    })
    .select(billColumns)
    .single();

  if (error) throw error;
  return asBill(data as Record<string, unknown>);
}

export async function updateBillCredit(
  id: string,
  paymentStatus: BillPaymentStatus,
  paidAmount: number,
): Promise<Bill> {
  if (
    !id?.trim() ||
    !Number.isFinite(paidAmount) ||
    paidAmount < 0 ||
    !["unpaid", "partial", "paid"].includes(paymentStatus)
  ) {
    throw new Error("invalid_bill_payment");
  }

  const supabase = createClient();
  const { error } = await supabase.rpc("settle_credit_bill", {
    p_bill_id: id,
    p_payment_status: paymentStatus,
    p_paid_amount: round2(paidAmount),
  });
  if (error) throw error;
  const saved = await getBillById(id);
  if (!saved) throw new Error("bill_not_found");
  return saved;
}

async function getBillById(id: string): Promise<Bill | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("bills")
    .select(billColumns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? asBill(data as Record<string, unknown>) : null;
}

export async function getVatSummary(input: {
  year: number;
  quarter: VatQuarter;
  storeId?: string;
}): Promise<VatSummary> {
  const supabase = createClient();
  const { from, to } = quarterDateRange(input.year, input.quarter);

  const [sales, bills] = await Promise.all([
    fetchAllPages(async (fromRow, toRow) => {
      let query = supabase
        .from("daily_sales")
        .select("total_gross, total_commission_vat")
        .gte("sale_date", from)
        .lte("sale_date", to)
        .order("id", { ascending: true });
      if (input.storeId) query = query.eq("store_id", input.storeId);
      return await query.range(fromRow, toRow);
    }),
    fetchAllPages(async (fromRow, toRow) => {
      let query = supabase
        .from("bills")
        .select("tax_amount")
        .gte("bill_date", from)
        .lte("bill_date", to)
        .order("id", { ascending: true });
      if (input.storeId) query = query.eq("store_id", input.storeId);
      return await query.range(fromRow, toRow);
    }),
  ]);

  const grossSales = round2(
    sales.reduce((sum, row) => sum + num(row.total_gross), 0),
  );
  const commissionVat = round2(
    sales.reduce((sum, row) => sum + num(row.total_commission_vat), 0),
  );
  const billTax = round2(
    bills.reduce((sum, row) => sum + num(row.tax_amount), 0),
  );

  const vat = computeVatReturn({
    grossSales,
    billTax,
    commissionVat,
  });

  return {
    year: input.year,
    quarter: input.quarter,
    storeId: input.storeId ?? null,
    outputVat: vat.outputVat,
    inputVatBills: vat.inputVatBills,
    inputVatCommission: vat.inputVatCommission,
    inputVat: vat.inputVat,
    netVat: vat.netVat,
  };
}
