import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections } from "@/components/page-sections";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Suspense } from "react";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

const servicesQuery = queryOptions({
  queryKey: ["public-services"],
  queryFn: async () => {
    const { data } = await supabase.from("services").select("*").eq("is_published", true).order("position");
    return data ?? [];
  },
});

export const Route = createFileRoute("/services")({
  loader: async ({ context }) => {
    const [_, page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(servicesQuery),
      context.queryClient.ensureQueryData(pageSeoQueryOptions("services")).catch(() => ({} as SeoData)),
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
          title: "Services — Studio OS",
          description: "Graphisme, direction marketing, community management, booking.",
        },
      }),
      { property: "og:url", content: "/services" },
    ],
    links: [{ rel: "canonical", href: "/services" }],
    scripts: [
      webPageJsonLd({
        type: "CollectionPage",
        name: loaderData?.seo?.page?.title ?? "Services",
        description: loaderData?.seo?.page?.description,
        path: "/services",
        image: loaderData?.seo?.page?.og_image ?? loaderData?.seo?.global?.og_image,
      }),
    ],
  }),
  component: ServicesPage,
});

const fallback = [
  { slug: "brand", title: "Direction artistique", activity_type: "Graphisme", short_description: "Identité visuelle, logotype, éditorial, packaging, systèmes complets." },
  { slug: "marketing", title: "Direction marketing", activity_type: "Marketing", short_description: "Positionnement, campagnes, pilotage d'équipes internes ou d'agences." },
  { slug: "social", title: "Community management", activity_type: "Social", short_description: "Ligne éditoriale, contenus, calendrier, animation quotidienne." },
  { slug: "booking", title: "Booking & tournée", activity_type: "Musique", short_description: "Prospection, plannings, logistique, relations promoteurs." },
];

function ServicesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="services" />
      <main className="container-studio py-20">
        <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Services</p>
        <h1 className="font-serif text-5xl mb-12 max-w-2xl">Ce que je peux orchestrer pour vous.</h1>
        <Suspense fallback={null}>
          <ServicesList />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

function ServicesList() {
  const { data } = useSuspenseQuery(servicesQuery);
  const items = data.length ? data : fallback;
  return (
    <div className="grid md:grid-cols-2 gap-6 max-w-5xl">
      {items.map((s: any) => (
        <article key={s.slug ?? s.id} className="p-8 border border-border/60 rounded-lg bg-card">
          <div className="text-xs uppercase tracking-widest text-accent mb-3">{s.activity_type}</div>
          <h2 className="font-serif text-2xl mb-3">{s.title}</h2>
          <p className="text-muted-foreground">{s.short_description}</p>
        </article>
      ))}
    </div>
  );
}
