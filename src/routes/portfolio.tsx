import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections, usePageHasSections } from "@/components/page-sections";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { Suspense } from "react";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

const listPortfolio = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await supabase
    .from("portfolio_projects")
    .select("slug, title, subtitle, client_name, activity_type, cover_url, year, tags")
    .eq("is_published", true)
    .order("position", { ascending: true });
  return data ?? [];
});

const portfolioQuery = queryOptions({
  queryKey: ["portfolio"],
  queryFn: () => listPortfolio(),
});

export const Route = createFileRoute("/portfolio")({
  loader: async ({ context }) => {
    const [_, page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(portfolioQuery),
      context.queryClient.ensureQueryData(pageSeoQueryOptions("portfolio")).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalSeoQueryOptions()).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalBrandQueryOptions()).catch(() => ({} as BrandData)),
    ]);
    return { seo: { page, global, brand } };
  },
  head: ({ loaderData }) => ({
    meta: [
      ...buildSeoMeta({
        page: loaderData?.seo?.page ?? {},
        global: loaderData?.seo?.global,
        brand: loaderData?.seo?.brand,
        fallback: {
          title: "Portfolio — Studio OS",
          description: "Une sélection de projets récents : identités, campagnes, contenus, tournées.",
        },
      }),
      { property: "og:url", content: "/portfolio" },
    ],
    links: [{ rel: "canonical", href: "/portfolio" }],
    scripts: [
      webPageJsonLd({
        type: "CollectionPage",
        name: loaderData?.seo?.page?.title ?? "Portfolio",
        description: loaderData?.seo?.page?.description,
        path: "/portfolio",
        image: loaderData?.seo?.page?.og_image ?? loaderData?.seo?.global?.og_image,
      }),
    ],
  }),
  component: PortfolioPage,
});

function PortfolioPage() {
  const hasSections = usePageHasSections("portfolio");
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="portfolio" />
      <main className="container-studio py-20">
        {!hasSections && <>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Portfolio</p>
          <h1 className="font-serif text-5xl mb-12 max-w-2xl">Une sélection de projets récents.</h1>
        </>}
        <Suspense fallback={null}>
          <PortfolioGrid />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

function PortfolioGrid() {
  const { data } = useSuspenseQuery(portfolioQuery);
  if (!data.length) {
    return (
      <div className="p-12 text-center border border-dashed border-border rounded-lg text-muted-foreground">
        Les projets publiés apparaîtront ici. Publiez un projet depuis le back-office pour l'afficher.
      </div>
    );
  }
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
      {data.map((p: any) => (
        <Link key={p.slug} to="/portfolio/$slug" params={{ slug: p.slug }} className="group block">
          <div className="aspect-[4/3] bg-muted rounded-lg overflow-hidden mb-3">
            {p.cover_url ? (
              <img src={p.cover_url} alt={p.title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-secondary to-muted" />
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-accent uppercase tracking-widest mb-1">
            <span>{p.activity_type ?? "Projet"}</span>
            {p.year ? <span className="text-muted-foreground">· {p.year}</span> : null}
          </div>
          <h3 className="font-serif text-xl">{p.title}</h3>
          {p.client_name ? <p className="text-sm text-muted-foreground">{p.client_name}</p> : null}
        </Link>
      ))}
    </div>
  );
}
