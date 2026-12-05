import { createClient } from "@/lib/supabase/client";
import type {
  AuditLogFilters,
  AuditLogPage,
  AuditLogRow,
  GovernanceHealth,
  TrashEntityTable,
  TrashItem,
} from "./types";

const AUDIT_COLUMNS =
  "id, actor_id, action, entity_table, entity_id, before_data, after_data, created_at";

function asAuditRow(row: Record<string, unknown>): AuditLogRow {
  return {
    id: String(row.id),
    actor_id: row.actor_id ? String(row.actor_id) : null,
    action: String(row.action),
    entity_table: String(row.entity_table),
    entity_id: row.entity_id ? String(row.entity_id) : null,
    before_data: row.before_data ?? null,
    after_data: row.after_data ?? null,
    created_at: String(row.created_at),
  };
}

export async function listAuditLogs(
  filters: AuditLogFilters = {},
): Promise<AuditLogPage> {
  const supabase = createClient();
  const pageSize = Math.min(Math.max(filters.pageSize ?? 25, 1), 100);
  const page = Math.max(filters.page ?? 1, 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize; // fetch one extra to detect hasMore

  let query = supabase
    .from("audit_logs")
    .select(AUDIT_COLUMNS)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (filters.entityTable?.trim()) {
    query = query.eq("entity_table", filters.entityTable.trim());
  }
  if (filters.action?.trim()) {
    query = query.eq("action", filters.action.trim());
  }
  if (filters.entityId?.trim()) {
    query = query.eq("entity_id", filters.entityId.trim());
  }
  if (filters.fromDate?.trim()) {
    query = query.gte("created_at", `${filters.fromDate.trim()}T00:00:00.000Z`);
  }
  if (filters.toDate?.trim()) {
    query = query.lte("created_at", `${filters.toDate.trim()}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const raw = data ?? [];
  const hasMore = raw.length > pageSize;
  const rows = (hasMore ? raw.slice(0, pageSize) : raw).map((row) =>
    asAuditRow(row as Record<string, unknown>),
  );

  return { rows, page, pageSize, hasMore };
}

export async function getAuditLog(id: string): Promise<AuditLogRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select(AUDIT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? asAuditRow(data as Record<string, unknown>) : null;
}

async function loadTrashTable(
  table: TrashEntityTable,
  labelKeys: string[],
): Promise<TrashItem[]> {
  const supabase = createClient();
  const select = ["id", "deleted_at", ...labelKeys].join(", ");
  const { data, error } = await supabase
    .from(table)
    .select(select)
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const record = row as unknown as Record<string, unknown>;
    const parts = labelKeys
      .map((key) => (record[key] != null ? String(record[key]) : ""))
      .filter(Boolean);
    return {
      id: String(record.id),
      table,
      label: parts.join(" · ") || String(record.id),
      deleted_at: String(record.deleted_at),
    };
  });
}

export async function listAutomationLogs(limit = 40): Promise<
  import("./types").SystemAutomationLog[]
> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("system_automation_logs")
    .select("id, job_name, ran_at, status, detail")
    .order("ran_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    job_name: String(row.job_name),
    ran_at: String(row.ran_at),
    status: String(row.status),
    detail: row.detail != null ? String(row.detail) : null,
  }));
}

export async function listTrashItems(): Promise<TrashItem[]> {
  const chunks = await Promise.all([
    loadTrashTable("employees", ["employee_code", "name_en"]),
    loadTrashTable("stores", ["store_code", "name_en"]),
    loadTrashTable("vehicles", ["plate_en", "model"]),
    loadTrashTable("expenses", ["category", "amount"]),
    loadTrashTable("stakeholders", ["name_en"]),
    loadTrashTable("tax_companies", ["company_code", "name_en"]),
    loadTrashTable("user_profiles", ["full_name"]),
  ]);
  return chunks
    .flat()
    .sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
    .slice(0, 100);
}

export async function restoreTrashItem(item: TrashItem): Promise<void> {
  const supabase = createClient();
  const payload = { deleted_at: null };

  const { data, error } = await supabase
    .from(item.table)
    .update(payload)
    .eq("id", item.id)
    .not("deleted_at", "is", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("trash_item_not_found");
}

async function countArchived(table: string): Promise<number> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .not("deleted_at", "is", null);
  if (error) throw error;
  return count ?? 0;
}

export async function loadGovernanceHealth(): Promise<GovernanceHealth> {
  const supabase = createClient();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    employeesArchived,
    shopsArchived,
    vehiclesArchived,
    expensesArchived,
    companiesArchived,
    usersArchived,
    stakeholdersArchived,
    auditRes,
    keepAliveRes,
  ] = await Promise.all([
    countArchived("employees"),
    countArchived("stores"),
    countArchived("vehicles"),
    countArchived("expenses"),
    countArchived("tax_companies"),
    countArchived("user_profiles"),
    countArchived("stakeholders"),
    supabase
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since),
    supabase
      .from("system_automation_logs")
      .select("ran_at, status")
      .eq("job_name", "keep_alive")
      .order("ran_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (auditRes.error) throw auditRes.error;
  if (keepAliveRes.error) throw keepAliveRes.error;

  const trashTotal =
    employeesArchived +
    shopsArchived +
    vehiclesArchived +
    expensesArchived +
    companiesArchived +
    usersArchived +
    stakeholdersArchived;

  return {
    trashTotal,
    employeesArchived,
    shopsArchived,
    vehiclesArchived,
    expensesArchived,
    companiesArchived,
    usersArchived,
    stakeholdersArchived,
    auditLast7d: auditRes.count ?? 0,
    keepAliveAt: keepAliveRes.data?.ran_at
      ? String(keepAliveRes.data.ran_at)
      : null,
    keepAliveStatus: keepAliveRes.data?.status
      ? String(keepAliveRes.data.status)
      : null,
    note: "cron_ready",
  };
}
