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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function richToHtml(rich: any[]): string {
  if (!Array.isArray(rich)) return "";
  return rich
    .map((r) => {
      let t = escapeHtml(r?.plain_text ?? "");
      const a = r?.annotations ?? {};
      if (a.code) t = `<code>${t}</code>`;
      if (a.bold) t = `<strong>${t}</strong>`;
      if (a.italic) t = `<em>${t}</em>`;
      if (a.underline) t = `<u>${t}</u>`;
      if (a.strikethrough) t = `<s>${t}</s>`;
      const href = r?.href;
      if (href) t = `<a href="${escapeHtml(href)}">${t}</a>`;
      return t;
    })
    .join("");
}

async function fetchAllChildren(blockId: string, depth = 0): Promise<any[]> {
  if (depth > 3) return [];
  const all: any[] = [];
  let cursor: string | undefined;
  let hasMore = true;
  while (hasMore) {
    const qs = cursor ? `?start_cursor=${cursor}&page_size=100` : `?page_size=100`;
    const res = await notionFetch(`/blocks/${blockId}/children${qs}`, { method: "GET" });
    all.push(...(res.results ?? []));
    hasMore = Boolean(res.has_more);
    cursor = res.next_cursor;
    if (all.length > 300) break;
  }
  return all;
}

async function mirrorNotionImage(url: string, pageId: string): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const contentType = res.headers.get("content-type") || "image/jpeg";
    const ext = contentType.split("/")[1]?.split(";")[0] || "jpg";
    const buf = await res.arrayBuffer();
    // stable hash based on url so re-imports don't duplicate
    let hash = 0;
    for (let i = 0; i < url.length; i++) hash = (hash * 31 + url.charCodeAt(i)) | 0;
    const key = `notion/${pageId}/${Math.abs(hash).toString(36)}.${ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage
      .from("site-assets")
      .upload(key, buf, { contentType, upsert: true });
    if (error && !String(error.message).includes("exists")) {
      console.error("mirror upload failed", error);
      return url;
    }
    return `/api/public/site-image/${key}`;
  } catch (e) {
    console.error("mirror image failed", e);
    return url;
  }
}

async function blocksToHtml(blocks: any[], pageId: string, depth = 0): Promise<string> {
  const parts: string[] = [];
  let listBuf: string[] = [];
  let listType: "ul" | "ol" | null = null;
  const flushList = () => {
    if (listType && listBuf.length) {
      parts.push(`<${listType}>${listBuf.join("")}</${listType}>`);
    }
    listBuf = [];
    listType = null;
  };

  for (const b of blocks) {
    const type = b?.type;
    const data = b?.[type] ?? {};
    const rt = richToHtml(data.rich_text ?? []);
    let childrenHtml = "";
    if (b.has_children && depth < 3) {
      const kids = await fetchAllChildren(b.id, depth + 1);
      childrenHtml = await blocksToHtml(kids, pageId, depth + 1);
    }

    if (type === "bulleted_list_item" || type === "numbered_list_item") {
      const wantType = type === "bulleted_list_item" ? "ul" : "ol";
      if (listType !== wantType) flushList();
      listType = wantType;
      listBuf.push(`<li>${rt}${childrenHtml}</li>`);
      continue;
    }
    flushList();

    switch (type) {
      case "paragraph":
        parts.push(rt ? `<p>${rt}</p>` : "");
        break;
      case "heading_1":
        parts.push(`<h1>${rt}</h1>`);
        break;
      case "heading_2":
        parts.push(`<h2>${rt}</h2>`);
        break;
      case "heading_3":
        parts.push(`<h3>${rt}</h3>`);
        break;
      case "to_do": {
        const checked = data.checked ? " checked" : "";
        parts.push(
          `<p data-todo="1"><input type="checkbox" data-todo${checked}/> <span>${rt}</span></p>${childrenHtml}`,
        );
        break;
      }
      case "quote":
        parts.push(`<blockquote>${rt}</blockquote>`);
        break;
      case "callout":
        parts.push(`<blockquote>${rt}</blockquote>`);
        break;
      case "code":
        parts.push(`<pre><code>${escapeHtml(plainText(data.rich_text ?? []))}</code></pre>`);
        break;
      case "divider":
        parts.push(`<hr/>`);
        break;
      case "table": {
        const hasHeader = Boolean(data.has_column_header);
        const kids = b.has_children ? await fetchAllChildren(b.id, depth + 1) : [];
        const rowsHtml: string[] = [];
        let headHtml = "";
        kids.forEach((row: any, idx: number) => {
          if (row?.type !== "table_row") return;
          const cells: any[][] = row.table_row?.cells ?? [];
          const tag = hasHeader && idx === 0 ? "th" : "td";
          const cellsHtml = cells.map((c) => `<${tag}>${richToHtml(c)}</${tag}>`).join("");
          if (hasHeader && idx === 0) headHtml = `<tr>${cellsHtml}</tr>`;
          else rowsHtml.push(`<tr>${cellsHtml}</tr>`);
        });
        const thead = headHtml ? `<thead>${headHtml}</thead>` : "";
        parts.push(`<table>${thead}<tbody>${rowsHtml.join("")}</tbody></table>`);
        // children already consumed
        childrenHtml = "";
        break;
      }
      case "toggle":
        parts.push(`<p>${rt}</p>${childrenHtml}`);
        break;
      case "column_list":
      case "column":
      case "synced_block":
        if (childrenHtml) parts.push(childrenHtml);
        break;
      case "video":
      case "file":
      case "pdf":
      case "audio":
      case "embed": {
        const url = data?.file?.url || data?.external?.url || data?.url;
        if (url) {
          const label = type === "video" ? "Vidéo" : type === "audio" ? "Audio" : type === "pdf" ? "PDF" : type === "embed" ? "Contenu intégré" : "Fichier";
          parts.push(`<p><a href="${escapeHtml(url)}">${label} : ${escapeHtml(url)}</a></p>`);
        }
        break;
      }
      case "equation": {
        const expr = data?.expression;
        if (expr) parts.push(`<pre><code>${escapeHtml(expr)}</code></pre>`);
        break;
      }
      case "image": {
        const url = data?.file?.url || data?.external?.url;
        if (url) {
          const mirrored = await mirrorNotionImage(url, pageId);
          parts.push(`<p><img src="${escapeHtml(mirrored)}" alt=""/></p>`);
        }
        break;
      }
      case "bookmark":
      case "link_preview": {
        const url = data?.url;
        if (url) parts.push(`<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>`);
        break;
      }
      default:
        if (rt) parts.push(`<p>${rt}</p>`);
        if (childrenHtml) parts.push(childrenHtml);
    }
  }
  flushList();
  return parts.filter(Boolean).join("");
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
        pageId: page.id as string,
        url: page.url as string | undefined,
        title,
        propDescription: description || null,
        status: mapStatus(statusRaw),
        priority: mapPriority(priorityRaw),
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        project_id: data.projectId || null,
        assignee_id: userId,
      };
    });

    if (rows.length === 0) return { inserted: 0 };

    // Fetch page body content for each page (with light concurrency) and merge into description as HTML.
    const finalRows: any[] = [];
    const CONCURRENCY = 4;
    for (let i = 0; i < rows.length; i += CONCURRENCY) {
      const slice = rows.slice(i, i + CONCURRENCY);
      const bodies = await Promise.all(
        slice.map(async (r) => {
          try {
            const blocks = await fetchAllChildren(r.pageId);
            return await blocksToHtml(blocks, r.pageId);
          } catch (e) {
            console.error("Notion content fetch failed", r.pageId, e);
            return "";
          }
        }),
      );
      slice.forEach((r, idx) => {
        const body = bodies[idx] ?? "";
        const propHtml = r.propDescription ? `<p>${escapeHtml(r.propDescription)}</p>` : "";
        const source = r.url ? `<p><a href="${escapeHtml(r.url)}">Voir dans Notion</a></p>` : "";
        const html = [propHtml, body, source].filter(Boolean).join("");
        finalRows.push({
          notion_page_id: r.pageId,
          title: r.title,
          description: html || null,
          status: r.status,
          priority: r.priority,
          due_date: r.due_date,
          project_id: r.project_id,
          assignee_id: r.assignee_id,
        });
      });
    }

    const { error, count } = await supabase
      .from("tasks")
      .upsert(finalRows as any, { onConflict: "notion_page_id", count: "exact" });
    if (error) throw new Error(error.message);
    return { inserted: count ?? finalRows.length };
  });