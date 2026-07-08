import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Suspense } from "react";
import { creativeWorkJsonLd, breadcrumbJsonLd } from "@/lib/seo-content";

const getProject = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const supabase = createClient<Database>(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
    );
    const { data: row } = await supabase
      .from("portfolio_projects")
      .select("slug, title, subtitle, client_name, activity_type, sector, cover_url, gallery, description, results, year, tags")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!row) throw notFound();
    return row;
  });

const projectQuery = (slug: string) =>
  queryOptions({ queryKey: ["portfolio", slug], queryFn: () => getProject({ data: { slug } }) });

export const Route = createFileRoute("/portfolio/$slug")({
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: "Projet introuvable" }, { name: "robots", content: "noindex" }] };
    }
    const p = loaderData as any;
    const path = `/portfolio/${p.slug}`;
    return {
      meta: [
        { title: `${p.title} — Studio OS` },
        { name: "description", content: p.subtitle || p.description?.slice(0, 160) || "Projet du studio." },
        { property: "og:title", content: p.title },
        { property: "og:description", content: p.subtitle || "" },
        ...(p.cover_url ? [{ property: "og:image", content: p.cover_url }] : []),
        { property: "og:type", content: "article" },
        { property: "og:url", content: path },
      ],
      links: [{ rel: "canonical", href: path }],
      scripts: [
        creativeWorkJsonLd({
          name: p.title,
          description: p.subtitle || (p.description?.slice(0, 300) ?? undefined),
          path,
          image: p.cover_url,
          creatorName: p.client_name || "Studio OS",
          datePublished: p.year ? String(p.year) : undefined,
          keywords: Array.isArray(p.tags) ? p.tags : undefined,
        }),
        breadcrumbJsonLd([
          { name: "Accueil", path: "/" },
          { name: "Portfolio", path: "/portfolio" },
          { name: p.title, path },
        ]),
      ],
    };
  },
  loader: ({ params, context }) => context.queryClient.ensureQueryData(projectQuery(params.slug)),
  notFoundComponent: () => (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container-studio py-32 text-center">
        <h1 className="font-serif text-4xl mb-4">Projet introuvable</h1>
        <Link to="/portfolio" className="text-accent hover:underline">Retour au portfolio</Link>
      </main>
      <SiteFooter />
    </div>
  ),
  component: ProjectPage,
});

function ProjectPage() {
  const { slug } = Route.useParams();
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <Suspense fallback={null}>
        <ProjectBody slug={slug} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}

function ProjectBody({ slug }: { slug: string }) {
  const { data } = useSuspenseQuery(projectQuery(slug));
  const p = data as any;
  return (
    <main className="container-studio py-16 max-w-4xl">
      <Link to="/portfolio" className="text-sm text-accent hover:underline">← Portfolio</Link>
      <p className="text-xs uppercase tracking-[0.2em] text-accent mt-8 mb-4">
        {p.activity_type} {p.year ? `· ${p.year}` : ""}
      </p>
      <h1 className="font-serif text-5xl mb-4">{p.title}</h1>
      {p.subtitle && <p className="text-xl text-muted-foreground mb-8">{p.subtitle}</p>}
      {p.cover_url && (
        <div className="aspect-[16/9] rounded-lg overflow-hidden bg-muted my-12">
          <img src={p.cover_url} alt={p.title} className="w-full h-full object-cover" />
        </div>
      )}
      {p.description && <div className="prose prose-neutral max-w-none whitespace-pre-wrap">{p.description}</div>}
      {p.results && (
        <div className="mt-12 p-8 bg-secondary/50 rounded-lg">
          <h3 className="font-serif text-2xl mb-3">Résultats</h3>
          <p className="text-muted-foreground whitespace-pre-wrap">{p.results}</p>
        </div>
      )}
    </main>
  );
}
