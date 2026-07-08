import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SeoData = {
  title?: string;
  description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  focus_keyword?: string;
  robots?: string;
  canonical?: string;
};

export type BrandData = {
  name?: string;
  initial?: string;
  logo_url?: string;
  favicon_url?: string;
  site_name?: string;
};

function normalizeUrl(u?: string): string | undefined {
  if (!u) return undefined;
  if (u.startsWith("http") || u.startsWith("/")) return u;
  return `/api/public/site-image/${u}`;
}

/** Fetch a { page, block_key: "seo" } row. Falls back to empty object. */
export function pageSeoQueryOptions(page: string) {
  return queryOptions({
    queryKey: ["seo", page],
    queryFn: async (): Promise<SeoData> => {
      const { data } = await supabase
        .from("content_blocks")
        .select("data")
        .eq("page", page)
        .eq("block_key", "seo")
        .maybeSingle();
      return ((data?.data as SeoData) ?? {}) as SeoData;
    },
    staleTime: 30_000,
  });
}

export function globalBrandQueryOptions() {
  return queryOptions({
    queryKey: ["seo", "global.brand"],
    queryFn: async (): Promise<BrandData> => {
      const { data } = await supabase
        .from("content_blocks")
        .select("data")
        .eq("page", "global")
        .eq("block_key", "brand")
        .maybeSingle();
      return ((data?.data as BrandData) ?? {}) as BrandData;
    },
    staleTime: 30_000,
  });
}

export function globalSeoQueryOptions() {
  return queryOptions({
    queryKey: ["seo", "global.seo"],
    queryFn: async (): Promise<SeoData> => {
      const { data } = await supabase
        .from("content_blocks")
        .select("data")
        .eq("page", "global")
        .eq("block_key", "seo")
        .maybeSingle();
      return ((data?.data as SeoData) ?? {}) as SeoData;
    },
    staleTime: 30_000,
  });
}

/** Build a meta[] array merging page + global + fallbacks. */
export function buildSeoMeta(opts: {
  page: SeoData;
  global?: SeoData;
  brand?: BrandData;
  fallback: { title: string; description: string };
}) {
  const { page, global, brand, fallback } = opts;
  const siteName = brand?.name || brand?.site_name || "Studio OS";
  const title = page.title || fallback.title;
  const description = page.description || global?.description || fallback.description;
  const ogTitle = page.og_title || title;
  const ogDescription = page.og_description || description;
  const ogImage = normalizeUrl(page.og_image || global?.og_image);

  const meta: Array<Record<string, string>> = [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: ogTitle },
    { property: "og:description", content: ogDescription },
    { property: "og:site_name", content: siteName },
  ];
  if (ogImage) {
    meta.push({ property: "og:image", content: ogImage });
    meta.push({ name: "twitter:image", content: ogImage });
    meta.push({ name: "twitter:card", content: "summary_large_image" });
  }
  if (page.robots) meta.push({ name: "robots", content: page.robots });
  if (page.focus_keyword) meta.push({ name: "keywords", content: page.focus_keyword });
  return meta;
}

/** Yoast-style score. Returns { score 0-100, checks[] }. */
export function computeSeoScore(seo: SeoData) {
  const checks: Array<{ label: string; ok: boolean; hint?: string }> = [];
  const t = (seo.title ?? "").trim();
  const d = (seo.description ?? "").trim();
  const kw = (seo.focus_keyword ?? "").trim().toLowerCase();

  checks.push({
    label: "Titre présent",
    ok: t.length > 0,
    hint: t.length === 0 ? "Ajoutez un titre." : undefined,
  });
  checks.push({
    label: "Longueur du titre (30–60 caractères)",
    ok: t.length >= 30 && t.length <= 60,
    hint: t.length < 30 ? `Trop court (${t.length}).` : t.length > 60 ? `Trop long (${t.length}).` : undefined,
  });
  checks.push({
    label: "Description présente",
    ok: d.length > 0,
    hint: d.length === 0 ? "Ajoutez une meta-description." : undefined,
  });
  checks.push({
    label: "Longueur de description (50–160 caractères)",
    ok: d.length >= 50 && d.length <= 160,
    hint: d.length < 50 ? `Trop court (${d.length}).` : d.length > 160 ? `Trop long (${d.length}).` : undefined,
  });
  checks.push({ label: "Image de partage (og:image)", ok: !!seo.og_image, hint: !seo.og_image ? "Ajoutez une image OG." : undefined });
  checks.push({
    label: "Mot-clé principal défini",
    ok: kw.length > 0,
    hint: kw.length === 0 ? "Ajoutez un mot-clé principal." : undefined,
  });
  if (kw) {
    checks.push({ label: "Mot-clé dans le titre", ok: t.toLowerCase().includes(kw), hint: t.toLowerCase().includes(kw) ? undefined : "Intégrez le mot-clé dans le titre." });
    checks.push({ label: "Mot-clé dans la description", ok: d.toLowerCase().includes(kw), hint: d.toLowerCase().includes(kw) ? undefined : "Intégrez le mot-clé dans la description." });
  }
  const passed = checks.filter((c) => c.ok).length;
  const score = Math.round((passed / checks.length) * 100);
  return { score, checks };
}

export function faviconUrl(brand?: BrandData): string {
  return normalizeUrl(brand?.favicon_url) || "/favicon.ico";
}

export function brandImageUrl(path?: string): string | undefined {
  return normalizeUrl(path);
}

// ---- JSON-LD builders --------------------------------------------------

function ldScript(data: unknown) {
  return { type: "application/ld+json" as const, children: JSON.stringify(data) };
}

export function organizationJsonLd(brand?: BrandData) {
  const name = brand?.name || brand?.site_name || "Studio OS";
  const logo = normalizeUrl(brand?.logo_url);
  return ldScript({
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    ...(logo ? { logo } : {}),
    url: "/",
  });
}

export function webSiteJsonLd(brand?: BrandData) {
  const name = brand?.name || brand?.site_name || "Studio OS";
  return ldScript({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name,
    url: "/",
  });
}

export function webPageJsonLd(opts: {
  name: string;
  description?: string;
  path: string;
  image?: string;
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage";
}) {
  const image = normalizeUrl(opts.image);
  return ldScript({
    "@context": "https://schema.org",
    "@type": opts.type ?? "WebPage",
    name: opts.name,
    url: opts.path,
    ...(opts.description ? { description: opts.description } : {}),
    ...(image ? { image } : {}),
  });
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return ldScript({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.path,
    })),
  });
}

export function creativeWorkJsonLd(opts: {
  name: string;
  description?: string;
  path: string;
  image?: string;
  creatorName?: string;
  datePublished?: string;
  keywords?: string[];
}) {
  const image = normalizeUrl(opts.image) || opts.image;
  return ldScript({
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: opts.name,
    url: opts.path,
    ...(opts.description ? { description: opts.description } : {}),
    ...(image ? { image } : {}),
    ...(opts.creatorName ? { creator: { "@type": "Organization", name: opts.creatorName } } : {}),
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.keywords && opts.keywords.length ? { keywords: opts.keywords.join(", ") } : {}),
  });
}

/** Common leaf-route head merging: canonical + og:url + WebPage JSON-LD. */
export function leafLinksAndOgUrl(path: string) {
  return {
    links: [{ rel: "canonical", href: path }],
    meta: [{ property: "og:url", content: path }],
  };
}