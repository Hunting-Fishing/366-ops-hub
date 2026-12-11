import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DB_URL = Deno.env.get("SUPABASE_DB_URL") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const sql = postgres(DB_URL, { prepare: false, max: 3 });

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toNullableUuid(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s : null;
}

function toNullableDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (!s) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "method_not_allowed" }, 405);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ error: "missing_token" }, 401);
  }

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: userData, error: userErr } = await authClient.auth.getUser(token);
  const email = userData?.user?.email?.toLowerCase();
  if (userErr || !email) {
    return jsonResponse({ error: "invalid_token" }, 401);
  }

  try {
    const membersFound = await sql`
      select email, display_name, role, created_at
      from ops_hub.team_members
      where lower(email) = ${email}
      limit 1
    `;
    const caller = membersFound[0];
    if (!caller) {
      return jsonResponse({ error: "not_authorized", email: userData.user?.email }, 403);
    }

    const body = (await req.json()) as {
      action?: string;
      payload?: Record<string, unknown>;
    };
    const action = body?.action ?? "";
    const p = body?.payload ?? {};

    if (action === "load_all") {
      const [
        team_members,
        projectsRaw,
        tasksRaw,
        sections,
        stepsRaw,
        contacts,
        locations,
        costsRaw,
        filesRaw,
        whiteboards,
      ] = await Promise.all([
        sql`select email, display_name, role, created_at from ops_hub.team_members order by created_at`,
        sql`select * from ops_hub.projects order by sort_order, created_at`,
        sql`select * from ops_hub.tasks order by sort_order, created_at`,
        sql`select * from ops_hub.task_sections order by sort_order, created_at`,
        sql`select * from ops_hub.task_steps order by sort_order, created_at`,
        sql`select * from ops_hub.contacts order by created_at`,
        sql`select * from ops_hub.locations order by sort_order, created_at`,
        sql`select * from ops_hub.costs order by created_at`,
        sql`select * from ops_hub.files order by created_at desc`,
        sql`select * from ops_hub.whiteboards`,
      ]);

      const projects = projectsRaw.map((row) => ({
        ...row,
        exchange_rate_php: toNum(row.exchange_rate_php, 58),
      }));
      const tasks = tasksRaw.map((row) => ({
        ...row,
        fee_estimate: toNullableNum(row.fee_estimate),
      }));
      const steps = stepsRaw.map((row) => ({
        ...row,
        quote_price: toNullableNum(row.quote_price),
      }));
      const costs = costsRaw.map((row) => ({
        ...row,
        amount: toNum(row.amount, 0),
      }));
      const files = filesRaw.map((row) => ({
        ...row,
        size_bytes: toNum(row.size_bytes, 0),
      }));

      return jsonResponse({
        team_members,
        projects,
        tasks,
        sections,
        steps,
        contacts,
        locations,
        costs,
        files,
        whiteboards,
      });
    }

    if (action === "create_project") {
      const targetDate = toNullableDate(p.target_date);
      const [created] = await sql`
        insert into ops_hub.projects (
          slug, name, subtitle, country_region, accent_color, default_currency, target_date, sort_order
        )
        values (
          ${String(p.slug ?? "")},
          ${String(p.name ?? "")},
          ${String(p.subtitle ?? "")},
          ${String(p.country_region ?? "")},
          ${String(p.accent_color ?? "#007AFF")},
          ${String(p.default_currency ?? "PHP")},
          ${targetDate}::date,
          ${toNum(p.sort_order, 1)}
        )
        returning *
      `;
      return jsonResponse({ project: created });
    }

    if (action === "update_project") {
      const id = String(p.id ?? "");
      if (!id) return jsonResponse({ error: "missing_id" }, 400);

      const existingRows = await sql`
        select * from ops_hub.projects where id = ${id}::uuid limit 1
      `;
      const cur = existingRows[0];
      if (!cur) return jsonResponse({ error: "not_found" }, 404);

      const nextName = "name" in p ? String(p.name ?? cur.name) : cur.name;
      const nextSubtitle = "subtitle" in p ? String(p.subtitle ?? "") : cur.subtitle;
      const nextRegion = "country_region" in p ? String(p.country_region ?? "") : cur.country_region;
      const nextCurrency = "default_currency" in p ? String(p.default_currency ?? cur.default_currency) : cur.default_currency;
      const nextRate = "exchange_rate_php" in p ? toNum(p.exchange_rate_php, 58) : toNum(cur.exchange_rate_php, 58);
      const nextNotes = "notes" in p ? String(p.notes ?? "") : cur.notes;
      const nextTargetDate = "target_date" in p ? toNullableDate(p.target_date) : toNullableDate(cur.target_date);

      const [updated] = await sql`
        update ops_hub.projects
        set
          name = ${nextName},
          subtitle = ${nextSubtitle},
          country_region = ${nextRegion},
          default_currency = ${nextCurrency},
          exchange_rate_php = ${nextRate},
          notes = ${nextNotes},
          target_date = ${nextTargetDate}::date,
          updated_at = now()
        where id = ${id}::uuid
        returning *
      `;
      return jsonResponse({ project: updated });
    }

    if (action === "update_display_name") {
      const [updated] = await sql`
        update ops_hub.team_members
        set display_name = ${String(p.display_name ?? caller.display_name)}
        where lower(email) = ${email}
        returning *
      `;
      return jsonResponse({ member: updated });
    }

    if (action === "add_team_member") {
      if (caller.role !== "admin") {
        return jsonResponse({ error: "admin_required" }, 403);
      }
      const targetEmail = String(p.email ?? "").trim().toLowerCase();
      if (!targetEmail) return jsonResponse({ error: "missing_email" }, 400);
      const [inserted] = await sql`
        insert into ops_hub.team_members (email, display_name, role)
        values (${targetEmail}, ${String(p.display_name ?? targetEmail.split("@")[0])}, 'member')
        on conflict (email) do update set display_name = excluded.display_name
        returning *
      `;
      return jsonResponse({ member: inserted });
    }

    if (action === "create_task") {
      const projectId = String(p.project_id ?? "");
      const fee = toNullableNum(p.fee_estimate);
      const locId = toNullableUuid(p.location_id);
      const dueDate = toNullableDate(p.due_date);
      const dueTime = String(p.due_time ?? "").trim();
      const [task] = await sql`
        insert into ops_hub.tasks (
          project_id, title, category, agency, fee_estimate, fee_currency,
          location_id, contact_name, contact_phone, contact_email, price_paid,
          due_date, due_time, notes, sort_order
        )
        values (
          ${projectId}::uuid,
          ${String(p.title ?? "")},
          ${String(p.category ?? "task")},
          ${String(p.agency ?? "")},
          ${fee},
          ${String(p.fee_currency ?? "PHP")},
          ${locId}::uuid,
          ${String(p.contact_name ?? "")},
          ${String(p.contact_phone ?? "")},
          ${String(p.contact_email ?? "")},
          ${Boolean(p.price_paid)},
          ${dueDate}::date,
          ${dueTime},
          ${String(p.notes ?? "")},
          ${toNum(p.sort_order, 1)}
        )
        returning *
      `;

      if (p.create_default_sections && task?.id) {
        await sql`
          insert into ops_hub.task_sections (task_id, project_id, title, sort_order)
          values
            (${task.id}::uuid, ${projectId}::uuid, 'Section 1', 1),
            (${task.id}::uuid, ${projectId}::uuid, 'Section 2', 2),
            (${task.id}::uuid, ${projectId}::uuid, 'Section 3', 3)
        `;
      }
      return jsonResponse({ task });
    }

    if (action === "update_task") {
      const id = String(p.id ?? "");
      if (!id) return jsonResponse({ error: "missing_id" }, 400);

      const existingRows = await sql`
        select * from ops_hub.tasks where id = ${id}::uuid limit 1
      `;
      const cur = existingRows[0];
      if (!cur) return jsonResponse({ error: "not_found" }, 404);

      const nextTitle = "title" in p ? String(p.title ?? cur.title) : cur.title;
      const nextCategory = "category" in p ? String(p.category ?? cur.category) : cur.category;
      const nextStatus = "status" in p ? String(p.status ?? cur.status) : cur.status;
      const nextAgency = "agency" in p ? String(p.agency ?? "") : cur.agency;
      const nextLocationId = "location_id" in p ? toNullableUuid(p.location_id) : cur.location_id;
      const nextContactName = "contact_name" in p ? String(p.contact_name ?? "") : cur.contact_name;
      const nextContactPhone = "contact_phone" in p ? String(p.contact_phone ?? "") : cur.contact_phone;
      const nextContactEmail = "contact_email" in p ? String(p.contact_email ?? "") : cur.contact_email;
      const nextFee = "fee_estimate" in p ? toNullableNum(p.fee_estimate) : toNullableNum(cur.fee_estimate);
      const nextFeeCurrency = "fee_currency" in p ? String(p.fee_currency ?? cur.fee_currency) : cur.fee_currency;
      const nextPricePaid = "price_paid" in p ? Boolean(p.price_paid) : Boolean(cur.price_paid);
      const nextDueDate = "due_date" in p ? toNullableDate(p.due_date) : toNullableDate(cur.due_date);
      const nextDueTime = "due_time" in p ? String(p.due_time ?? "").trim() : String(cur.due_time ?? "");
      const nextCompleted = "is_completed" in p ? Boolean(p.is_completed) : Boolean(cur.is_completed);
      const nextCompletedBy = "completed_by" in p
        ? (p.completed_by === null ? null : String(p.completed_by))
        : cur.completed_by;
      const nextCompletedAt = "completed_at" in p
        ? (p.completed_at === null ? null : String(p.completed_at))
        : cur.completed_at;
      const nextNotes = "notes" in p ? String(p.notes ?? "") : cur.notes;

      const [updated] = await sql`
        update ops_hub.tasks
        set
          title = ${nextTitle},
          category = ${nextCategory},
          status = ${nextStatus},
          agency = ${nextAgency},
          location_id = ${nextLocationId}::uuid,
          contact_name = ${nextContactName},
          contact_phone = ${nextContactPhone},
          contact_email = ${nextContactEmail},
          fee_estimate = ${nextFee},
          fee_currency = ${nextFeeCurrency},
          price_paid = ${nextPricePaid},
          due_date = ${nextDueDate}::date,
          due_time = ${nextDueTime},
          is_completed = ${nextCompleted},
          completed_by = ${nextCompletedBy},
          completed_at = ${nextCompletedAt},
          notes = ${nextNotes},
          updated_at = now()
        where id = ${id}::uuid
        returning *
      `;
      return jsonResponse({ task: updated });
    }

    if (action === "delete_task") {
      await sql`delete from ops_hub.tasks where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "create_section") {
      const [sec] = await sql`
        insert into ops_hub.task_sections (task_id, project_id, title, sort_order)
        values (
          ${String(p.task_id ?? "")}::uuid,
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.title ?? "")},
          ${toNum(p.sort_order, 1)}
        )
        returning *
      `;
      return jsonResponse({ section: sec });
    }

    if (action === "create_step") {
      const locId = toNullableUuid(p.location_id);
      const quotePrice = toNullableNum(p.quote_price);
      const dueDate = toNullableDate(p.due_date);
      const dueTime = String(p.due_time ?? "").trim();
      const [step] = await sql`
        insert into ops_hub.task_steps (
          section_id, project_id, title, location_id,
          contact_name, contact_phone, contact_email,
          quote_price, quote_currency, price_paid, due_date, due_time, notes, sort_order
        )
        values (
          ${String(p.section_id ?? "")}::uuid,
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.title ?? "")},
          ${locId}::uuid,
          ${String(p.contact_name ?? "")},
          ${String(p.contact_phone ?? "")},
          ${String(p.contact_email ?? "")},
          ${quotePrice},
          ${String(p.quote_currency ?? "PHP")},
          ${Boolean(p.price_paid)},
          ${dueDate}::date,
          ${dueTime},
          ${String(p.notes ?? "")},
          ${toNum(p.sort_order, 1)}
        )
        returning *
      `;
      return jsonResponse({ step });
    }

    if (action === "update_step") {
      const id = String(p.id ?? "");
      if (!id) return jsonResponse({ error: "missing_id" }, 400);

      const existingRows = await sql`
        select * from ops_hub.task_steps where id = ${id}::uuid limit 1
      `;
      const cur = existingRows[0];
      if (!cur) return jsonResponse({ error: "not_found" }, 404);

      const nextTitle = "title" in p ? String(p.title ?? cur.title) : cur.title;
      const nextLocationId = "location_id" in p ? toNullableUuid(p.location_id) : cur.location_id;
      const nextContactName = "contact_name" in p ? String(p.contact_name ?? "") : cur.contact_name;
      const nextContactPhone = "contact_phone" in p ? String(p.contact_phone ?? "") : cur.contact_phone;
      const nextContactEmail = "contact_email" in p ? String(p.contact_email ?? "") : cur.contact_email;
      const nextQuotePrice = "quote_price" in p ? toNullableNum(p.quote_price) : toNullableNum(cur.quote_price);
      const nextQuoteCurrency = "quote_currency" in p ? String(p.quote_currency ?? cur.quote_currency) : cur.quote_currency;
      const nextPricePaid = "price_paid" in p ? Boolean(p.price_paid) : Boolean(cur.price_paid);
      const nextDueDate = "due_date" in p ? toNullableDate(p.due_date) : toNullableDate(cur.due_date);
      const nextDueTime = "due_time" in p ? String(p.due_time ?? "").trim() : String(cur.due_time ?? "");
      const nextCompleted = "is_completed" in p ? Boolean(p.is_completed) : Boolean(cur.is_completed);
      const nextCompletedBy = "completed_by" in p
        ? (p.completed_by === null ? null : String(p.completed_by))
        : cur.completed_by;
      const nextCompletedAt = "completed_at" in p
        ? (p.completed_at === null ? null : String(p.completed_at))
        : cur.completed_at;
      const nextNotes = "notes" in p ? String(p.notes ?? "") : cur.notes;

      const [updated] = await sql`
        update ops_hub.task_steps
        set
          title = ${nextTitle},
          location_id = ${nextLocationId}::uuid,
          contact_name = ${nextContactName},
          contact_phone = ${nextContactPhone},
          contact_email = ${nextContactEmail},
          quote_price = ${nextQuotePrice},
          quote_currency = ${nextQuoteCurrency},
          price_paid = ${nextPricePaid},
          due_date = ${nextDueDate}::date,
          due_time = ${nextDueTime},
          is_completed = ${nextCompleted},
          completed_by = ${nextCompletedBy},
          completed_at = ${nextCompletedAt},
          notes = ${nextNotes}
        where id = ${id}::uuid
        returning *
      `;
      return jsonResponse({ step: updated });
    }

    if (action === "delete_step") {
      await sql`delete from ops_hub.task_steps where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "bulk_delete") {
      const taskIds = Array.isArray(p.task_ids)
        ? p.task_ids.map((id) => String(id).trim()).filter(Boolean)
        : [];
      const stepIds = Array.isArray(p.step_ids)
        ? p.step_ids.map((id) => String(id).trim()).filter(Boolean)
        : [];

      if (stepIds.length > 0) {
        await sql`delete from ops_hub.task_steps where id = any(${stepIds}::uuid[])`;
      }
      if (taskIds.length > 0) {
        await sql`delete from ops_hub.tasks where id = any(${taskIds}::uuid[])`;
      }
      return jsonResponse({
        ok: true,
        deleted_tasks: taskIds.length,
        deleted_steps: stepIds.length,
      });
    }

    if (action === "create_contact") {
      const [contact] = await sql`
        insert into ops_hub.contacts (project_id, name, role_org, phone, email, notes)
        values (
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.name ?? "")},
          ${String(p.role_org ?? "")},
          ${String(p.phone ?? "")},
          ${String(p.email ?? "")},
          ${String(p.notes ?? "")}
        )
        returning *
      `;
      return jsonResponse({ contact });
    }

    if (action === "delete_contact") {
      await sql`delete from ops_hub.contacts where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "create_location") {
      const openDays = Array.isArray(p.open_days)
        ? p.open_days.map((d) => String(d))
        : ["Mon", "Tue", "Wed", "Thu", "Fri"];
      const [location] = await sql`
        insert into ops_hub.locations (
          project_id, name, city, address, maps_url, open_days, open_hours, phone, notes, sort_order
        )
        values (
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.name ?? "")},
          ${String(p.city ?? "")},
          ${String(p.address ?? "")},
          ${String(p.maps_url ?? "")},
          ${openDays},
          ${String(p.open_hours ?? "8:00 AM - 5:00 PM")},
          ${String(p.phone ?? "")},
          ${String(p.notes ?? "")},
          ${toNum(p.sort_order, 1)}
        )
        returning *
      `;
      return jsonResponse({ location });
    }

    if (action === "update_location") {
      const id = String(p.id ?? "");
      if (!id) return jsonResponse({ error: "missing_id" }, 400);
      const openDays = Array.isArray(p.open_days)
        ? p.open_days.map((d) => String(d))
        : ["Mon", "Tue", "Wed", "Thu", "Fri"];
      const [location] = await sql`
        update ops_hub.locations
        set
          name = ${String(p.name ?? "")},
          city = ${String(p.city ?? "")},
          address = ${String(p.address ?? "")},
          maps_url = ${String(p.maps_url ?? "")},
          open_days = ${openDays},
          open_hours = ${String(p.open_hours ?? "8:00 AM - 5:00 PM")},
          phone = ${String(p.phone ?? "")},
          notes = ${String(p.notes ?? "")},
          sort_order = ${toNum(p.sort_order, 1)}
        where id = ${id}::uuid
        returning *
      `;
      return jsonResponse({ location });
    }

    if (action === "delete_location") {
      await sql`delete from ops_hub.locations where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "create_cost") {
      const [cost] = await sql`
        insert into ops_hub.costs (project_id, title, category, currency, amount, status, paid_by, paid_date, notes)
        values (
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.title ?? "")},
          ${String(p.category ?? "General")},
          ${String(p.currency ?? "PHP")},
          ${toNum(p.amount, 0)},
          ${String(p.status ?? "estimated")},
          ${p.paid_by === null || p.paid_by === undefined ? null : String(p.paid_by)},
          ${p.paid_date === null || p.paid_date === undefined ? null : String(p.paid_date)},
          ${String(p.notes ?? "")}
        )
        returning *
      `;
      return jsonResponse({ cost });
    }

    if (action === "update_cost") {
      const [cost] = await sql`
        update ops_hub.costs
        set
          status = ${String(p.status ?? "estimated")},
          paid_by = ${p.paid_by === null || p.paid_by === undefined ? null : String(p.paid_by)},
          paid_date = ${p.paid_date === null || p.paid_date === undefined ? null : String(p.paid_date)}
        where id = ${String(p.id ?? "")}::uuid
        returning *
      `;
      return jsonResponse({ cost });
    }

    if (action === "delete_cost") {
      await sql`delete from ops_hub.costs where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "create_file") {
      const [file] = await sql`
        insert into ops_hub.files (
          project_id, file_name, storage_path, file_type, mime_type, size_bytes,
          uploaded_by, notes, location_id, task_id, step_id, doc_tag
        )
        values (
          ${String(p.project_id ?? "")}::uuid,
          ${String(p.file_name ?? "")},
          ${String(p.storage_path ?? "")},
          ${String(p.file_type ?? "document")},
          ${String(p.mime_type ?? "")},
          ${toNum(p.size_bytes, 0)},
          ${String(p.uploaded_by ?? caller.display_name)},
          ${String(p.notes ?? "")},
          ${toNullableUuid(p.location_id)}::uuid,
          ${toNullableUuid(p.task_id)}::uuid,
          ${toNullableUuid(p.step_id)}::uuid,
          ${String(p.doc_tag ?? "receipt")}
        )
        returning *
      `;
      return jsonResponse({ file });
    }

    if (action === "delete_file") {
      await sql`delete from ops_hub.files where id = ${String(p.id ?? "")}::uuid`;
      return jsonResponse({ ok: true });
    }

    if (action === "upsert_whiteboard") {
      const strokesJson = JSON.stringify(Array.isArray(p.strokes) ? p.strokes : []);
      const [wb] = await sql`
        insert into ops_hub.whiteboards (project_id, strokes, updated_by, updated_at)
        values (
          ${String(p.project_id ?? "")}::uuid,
          ${strokesJson}::jsonb,
          ${String(p.updated_by ?? caller.display_name)},
          now()
        )
        on conflict (project_id) do update
        set
          strokes = excluded.strokes,
          updated_by = excluded.updated_by,
          updated_at = now()
        returning *
      `;
      return jsonResponse({ whiteboard: wb });
    }

    return jsonResponse({ error: "unknown_action" }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database error";
    return jsonResponse({ error: message }, 500);
  }
});
