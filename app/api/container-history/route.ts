import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedUser } from "@/lib/auth";
import { findSequenceErrors, movementActionLabel } from "@/lib/movement-sequence";
import { adminClient } from "@/lib/supabase";

type State = { current_branch_id?: string | null; current_customer_id?: string | null; gas_type_id?: string | null; owner_id?: string | null; capacity_value?: number | null; capacity_unit?: string | null; }; 

// Supabase caps each response; fetch all pages before producing totals.
async function allPages<T>(query: (from: number, to: number) => PromiseLike<{data: T[] | null; error: {message:string} | null}>): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await query(offset, offset + 499);
    if (result.error) throw new Error(result.error.message);
    const batch = result.data ?? [];
    rows.push(...batch);
    if (batch.length < 500) return rows;
    if (rows.length >= 50000) throw new Error("履歴件数が多すぎます。検索条件を絞ってください。");
  }
}
function chunks<T>(items: T[], size = 50): T[][] { const out:T[][]=[]; for(let i=0;i<items.length;i+=size)out.push(items.slice(i,i+size));return out; }

function location(state: State, branches: Map<string, string>, customers: Map<string, string>) {
  if (state.current_branch_id) return branches.get(state.current_branch_id) ?? "営業所（削除済み）";
  if (state.current_customer_id) return customers.get(state.current_customer_id) ?? "顧客（削除済み）";
  return "－";
}

export async function GET(request: NextRequest) {
  try {
    if (!await requireAuthorizedUser()) return NextResponse.json({ error: "ログインが必要です。" }, { status: 401 });
    const containerId = request.nextUrl.searchParams.get("containerId");
    const customerId = request.nextUrl.searchParams.get("customerId");
    const supplierId = request.nextUrl.searchParams.get("supplierId");
    const handledBranchId = request.nextUrl.searchParams.get("handledBranchId");
    const db = adminClient();
    const selectAudits = () => {
      let q = db.from("container_audit_logs").select("id, container_id, action, occurred_on, created_at, before_state, after_state, handled_branch_id, customer_id, supplier_id");
      if (containerId) q = q.eq("container_id", containerId);
      if (customerId) q = q.eq("customer_id", customerId);
      if (supplierId) q = q.eq("supplier_id", supplierId);
      if (handledBranchId) q = q.eq("handled_branch_id", handledBranchId);
      return q;
    };
    const [audits, branches, customers, suppliers, owners, gases] = await Promise.all([
      allPages((from,to)=>selectAudits().order("id").range(from,to)),
      allPages((from,to)=>db.from("branches").select("id,name").order("id").range(from,to)),
      allPages((from,to)=>db.from("customers").select("id,name").order("id").range(from,to)),
      allPages((from,to)=>db.from("suppliers").select("id,name").order("id").range(from,to)),
      allPages((from,to)=>db.from("container_owners").select("id,name,kind").order("id").range(from,to)),
      allPages((from,to)=>db.from("gas_types").select("id,name").order("id").range(from,to))
    ]);
    const branchNames = new Map(branches.map(item=>[item.id,item.name]));
    const customerNames = new Map(customers.map(item=>[item.id,item.name]));
    const supplierNames = new Map(suppliers.map(item=>[item.id,item.name]));
    const ownerMap = new Map(owners.map(item=>[item.id,item]));
    const gasNames = new Map(gases.map(item=>[item.id,item.name]));
    const containerIds = [...new Set(audits.map(audit=>audit.container_id))];
    const groups = chunks(containerIds);
    const [containers, allContainerAudits, reviews, imported] = await Promise.all([
      Promise.all(groups.map(ids=>allPages((from,to)=>db.from("containers").select("id,serial_number,management_number,barcode,gas_type_id,owner_id,capacity_value,capacity_unit").in("id",ids).order("id").range(from,to)))).then(x=>x.flat()),
      Promise.all(groups.map(ids=>allPages((from,to)=>db.from("container_audit_logs").select("id,container_id,action,occurred_on").in("container_id",ids).order("id").range(from,to)))).then(x=>x.flat()),
      Promise.all(groups.map(ids=>allPages((from,to)=>db.from("container_history_order_reviews").select("id,container_id,occurred_on,ordered_audit_ids,reason,reviewed_at").in("container_id",ids).order("reviewed_at",{ascending:false}).order("id",{ascending:false}).range(from,to)))).then(x=>x.flat()),
      Promise.all(groups.map(ids=>allPages((from,to)=>db.from("handheld_import_rows").select("id,container_id,action,occurred_on").in("container_id",ids).eq("status","applied").order("id").range(from,to)))).then(x=>x.flat())
    ]);
    const importedKeys = new Set(imported.map(item=>`${item.container_id}:${item.action}:${item.occurred_on}`));
    const latestReviews = new Map<string, { ordered_audit_ids: number[]; reason: string }>();
    for (const item of reviews) {
      const key = `${item.container_id}:${item.occurred_on}`;
      if (!latestReviews.has(key)) latestReviews.set(key, item);
    }
    const orderIndex = (item: { id: number; container_id: string; occurred_on: string }) => {
      const selected = latestReviews.get(`${item.container_id}:${item.occurred_on}`)?.ordered_audit_ids;
      return selected ? selected.indexOf(Number(item.id)) : -1;
    };
    const sortAudits = <T extends { id: number; container_id: string; occurred_on: string }>(items: T[]) => [...items].sort((a, b) => {
      const byDate = a.occurred_on.localeCompare(b.occurred_on);
      if (byDate) return byDate;
      if (a.container_id !== b.container_id) return a.container_id.localeCompare(b.container_id);
      const aPos = orderIndex(a);
      const bPos = orderIndex(b);
      return aPos >= 0 && bPos >= 0 ? aPos - bPos : Number(a.id) - Number(b.id);
    });
    const containerMap = new Map((containers).map((item) => [item.id, item]));
    const sequenceErrors = new Map<number, string>();
    const auditsByContainer = new Map<string, { id: number; action: string }[]>();
    for (const audit of sortAudits(allContainerAudits)) auditsByContainer.set(audit.container_id, [...(auditsByContainer.get(audit.container_id) ?? []), audit]);
    for (const items of auditsByContainer.values()) findSequenceErrors(items).forEach((error, index) => { if (error) sequenceErrors.set(items[index].id, error); });
    const history = sortAudits(audits).map((audit) => {
      const before = (audit.before_state ?? {}) as State;
      const after = (audit.after_state ?? {}) as State;
      const supplier = audit.supplier_id ? supplierNames.get(audit.supplier_id) ?? "仕入れ先（削除済み）" : "－";
      const from = audit.action === "received" ? supplier : location(before, branchNames, customerNames);
      const to = audit.action === "supplier_return" ? supplier : location(after, branchNames, customerNames);
      const container = containerMap.get(audit.container_id);
      const gasId = "gas_type_id" in after ? after.gas_type_id : "gas_type_id" in before ? before.gas_type_id : container?.gas_type_id;
      const ownerId = "owner_id" in after ? after.owner_id : "owner_id" in before ? before.owner_id : container?.owner_id;
      const owner = ownerId ? ownerMap.get(ownerId) : undefined;
      const capacity = "capacity_value" in after ? after.capacity_value : "capacity_value" in before ? before.capacity_value : container?.capacity_value;
      const unit = "capacity_unit" in after ? after.capacity_unit : "capacity_unit" in before ? before.capacity_unit : container?.capacity_unit;
      return {
        gasName: gasId ? gasNames.get(gasId) ?? "未設定" : "未設定", ownerName: owner?.name ?? "未設定", ownerKind: ({self:"自社瓶",manufacturer:"メーカー瓶",user:"ユーザー瓶",other:"その他"} as Record<string,string>)[owner?.kind??""] ?? "未設定", capacity: capacity == null ? "－" : String(capacity)+(unit??""),
        id: audit.id, containerId: audit.container_id, containerSerialNumber: container?.serial_number ?? "容器（削除済み）",
        managementNumber: container?.management_number ?? null, occurredOn: audit.occurred_on, action: audit.action,
        actionLabel: movementActionLabel[audit.action as keyof typeof movementActionLabel] ?? audit.action,
        from, to, customer: audit.customer_id ? customerNames.get(audit.customer_id) ?? "得意先（削除済み）" : "－",
        supplier, handledBranch: audit.handled_branch_id ? branchNames.get(audit.handled_branch_id) ?? "営業所（削除済み）" : "－",
        source: importedKeys.has(`${audit.container_id}:${audit.action}:${audit.occurred_on}`) ? "ハンディCSV" : "画面入力",
        registeredAt: audit.created_at, sequenceError: sequenceErrors.get(audit.id) ?? null,
        orderAdjusted: latestReviews.has(`${audit.container_id}:${audit.occurred_on}`)
      };
    }).reverse();
    return NextResponse.json({ history });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "移動履歴を読み込めませんでした。" }, { status: 500 });
  }
}
