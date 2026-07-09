import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/notion/v1";

function gatewayHeaders() {
  const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
  const NOTION_API_KEY = process.env.NOTION_API_KEY;
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");
  if (!NOTION_API_KEY) throw new Error("NOTION_API_KEY is not configured");
  return {
    Authorization: `Bearer ${LOVABLE_API_KEY}`,
    "X-Connection-Api-Key": NOTION_API_KEY,
    "Content-Type": "application/json",
  } as Record<string, string>;
}

async function notionFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    ...init,
    headers: { ...gatewayHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Notion gateway [${res.status}]: ${body}`);
    throw new Error(`Notion request failed [${res.status}]: ${body}`);
  }
  return res.json();
}

function plainText(rich: any[]): string {
  if (!Array.isArray(rich)) return "";
  return rich.map((r) => r?.plain_text ?? "").join("").trim();
}

function extractTitle(props: Record<string, any>): string {
  for (const key of Object.keys(props ?? {})) {
    const p = props[key];
    if (p?.type === "title") return plainText(p.title) || "(sans titre)";
  }
  return "(sans titre)";
}

function findProp(props: Record<string, any>, types: string[], nameHints: string[]) {
  const entries = Object.entries(props ?? {});
  // Prefer name hints
  for (const [name, p] of entries) {
    if (!types.includes((p as any)?.type)) continue;
    const lower = name.toLowerCase();
    if (nameHints.some((h) => lower.includes(h))) return p;
  }
  for (const [, p] of entries) {
    if (types.includes((p as any)?.type)) return p;
  }
  return null;
}

function mapPriority(v: string | null): string {
  if (!v) return "normal";
  const s = v.toLowerCase();
  if (s.includes("urgent")) return "urgent";
  if (s.includes("high") || s.includes("haut")) return "high";
  if (s.includes("low") || s.includes("bas")) return "low";
  return "normal";
}

function mapStatus(v: string | null): string {
  if (!v) return "todo";
  const s = v.toLowerCase();
  if (s.includes("done") || s.includes("termin") || s.includes("complete")) return "done";
  if (s.includes("review") || s.includes("revue")) return "review";
  if (s.includes("progress") || s.includes("cours") || s.includes("doing")) return "in_progress";
  return "todo";
}

export const listNotionDatabases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const data = await notionFetch("/search", {
      method: "POST",
      body: JSON.stringify({
        filter: { value: "database", property: "object" },
        page_size: 100,
      }),
    });
    const results = (data.results ?? []).map((db: any) => ({
      id: db.id as string,
      title: plainText(db.title) || "(sans titre)",
    }));
    return { databases: results as { id: string; title: string }[] };
  });

export const importNotionDatabase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { databaseId: string; projectId?: string | null }) => {
    if (!data?.databaseId || typeof data.databaseId !== "string") {
      throw new Error("databaseId is required");
    }
    return {
      databaseId: data.databaseId,
      projectId: data.projectId ?? null,
    };
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const pages: any[] = [];
    let hasMore = true;
    let startCursor: string | undefined;
    while (hasMore) {
      const body: Record<string, unknown> = { page_size: 100 };
      if (startCursor) body.start_cursor = startCursor;
      const res = await notionFetch(`/databases/${data.databaseId}/query`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      pages.push(...(res.results ?? []));
      hasMore = Boolean(res.has_more);
      startCursor = res.next_cursor;
      if (pages.length > 500) break;
    }

    const rows = pages.map((page: any) => {
      const props = page.properties ?? {};
      const title = extractTitle(props);

      const dueProp: any = findProp(props, ["date"], ["due", "échéance", "echeance", "date"]);
      const dueDate: string | null = dueProp?.date?.start ?? null;

      const statusProp: any = findProp(props, ["status", "select"], ["status", "statut", "état", "etat"]);
      const statusRaw = statusProp?.status?.name ?? statusProp?.select?.name ?? null;

      const priorityProp: any = findProp(props, ["select"], ["priorit"]);
      const priorityRaw = priorityProp?.select?.name ?? null;

      const descProp: any = findProp(props, ["rich_text"], ["description", "notes", "détail", "detail"]);
      const description = descProp ? plainText(descProp.rich_text) : null;

      return {
        title,
        description: description || `Importé depuis Notion — ${page.url ?? ""}`.trim(),
        status: mapStatus(statusRaw),
        priority: mapPriority(priorityRaw),
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        project_id: data.projectId || null,
        assignee_id: userId,
      };
    });

    if (rows.length === 0) return { inserted: 0 };

    const { error, count } = await supabase
      .from("tasks")
      .insert(rows, { count: "exact" });
    if (error) throw new Error(error.message);
    return { inserted: count ?? rows.length };
  });