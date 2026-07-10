import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections, usePageHasSections } from "@/components/page-sections";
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
  const hasSections = usePageHasSections("services");
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="services" />
      {!hasSections && <main>
        <section className="container-studio py-20">
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Services</p>
          <h1 className="font-serif text-5xl md:text-6xl leading-[1.05] max-w-3xl">
            Quatre expertises. Un même geste.
          </h1>
          <p className="mt-8 text-lg text-muted-foreground max-w-2xl">
            Pensez le studio comme un groupe de musique&nbsp;: la direction artistique donne le ton, le marketing choisit la salle, le community management fait la promo, le booking remplit le calendrier. On peut jouer un titre, ou l'album entier.
          </p>
        </section>

        <section className="container-studio pb-8">
          <div className="aspect-[21/9] rounded-lg overflow-hidden border border-border/60 bg-gradient-to-br from-secondary via-muted to-background flex items-center justify-center">
            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Photo — atmosphère studio</span>
          </div>
        </section>

        <section className="container-studio py-16">
          <div className="flex items-end justify-between mb-10">
            <h2 className="font-serif text-3xl md:text-4xl max-w-md">Le catalogue.</h2>
            <p className="hidden md:block text-sm text-muted-foreground max-w-xs">Tarifs sur devis. Chaque projet est calibré selon l'ambition, le tempo et le terrain de jeu.</p>
          </div>
          <Suspense fallback={null}>
            <ServicesList />
          </Suspense>
        </section>

        <section className="border-t border-border/60 bg-secondary/30">
          <div className="container-studio py-20">
            <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Méthode</p>
            <h2 className="font-serif text-3xl md:text-4xl mb-12 max-w-2xl">Comment on travaille ensemble.</h2>
            <div className="grid md:grid-cols-4 gap-6">
              {[
                { n: "01", t: "Écoute", b: "Un premier rendez-vous. On parle du projet, du contexte, de ce qui vous empêche de dormir." },
                { n: "02", t: "Cadrage", b: "Une note d'intention et un planning. Pas de belle promesse sans engagement clair." },
                { n: "03", t: "Exécution", b: "Le studio livre, itère, ajuste. Vous voyez tout, vous décidez le rythme." },
                { n: "04", t: "Suivi", b: "Après la sortie, on regarde ce qui fonctionne et on affine. Un studio, ce n'est pas un one-shot." },
              ].map((s) => (
                <div key={s.n} className="p-6 bg-card border border-border/60 rounded-lg">
                  <div className="font-serif text-4xl text-accent mb-3">{s.n}</div>
                  <h3 className="font-serif text-xl mb-2">{s.t}</h3>
                  <p className="text-sm text-muted-foreground">{s.b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>}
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
