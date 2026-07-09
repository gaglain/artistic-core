import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight, Palette, Megaphone, Instagram, Music2 } from "lucide-react";

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { useSiteContent, pick } from "@/lib/use-site-content";
import { SiteBlocks } from "@/components/site-block-renderer";
import type { Section } from "@/lib/site-blocks";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const [page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(pageSeoQueryOptions("home")).catch(() => ({} as SeoData)),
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
        title: "Studio OS — Direction créative, CRM & production",
        description: "L'espace de travail complet pour freelances créatifs.",
      },
      }),
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      webPageJsonLd({
        name: loaderData?.seo?.page?.title ?? loaderData?.seo?.brand?.name ?? "Accueil",
        description: loaderData?.seo?.page?.description ?? loaderData?.seo?.global?.description,
        path: "/",
        image: loaderData?.seo?.page?.og_image ?? loaderData?.seo?.global?.og_image,
      }),
    ],
  }),
  component: Index,
});

const activities = [
  {
    icon: Palette,
    title: "Graphisme",
    body: "Identités qui tiennent debout, pochettes qu'on épingle au mur, éditorial qui a une voix. Pour marques et artistes qui refusent le générique.",
  },
  {
    icon: Megaphone,
    title: "Direction marketing",
    body: "Positionnement clair, campagnes qui laissent une trace, pilotage des équipes créatives comme un chef de projet remplit une salle.",
  },
  {
    icon: Instagram,
    title: "Community management",
    body: "Une ligne éditoriale qui ressemble à quelqu'un, du contenu qu'on regarde jusqu'au bout, une communauté qui répond vraiment.",
  },
  {
    icon: Music2,
    title: "Booking & tournées",
    body: "Prospection de dates, planification de tournées, relations promoteurs. Des groupes bien programmés, bien accueillis, bien payés.",
  },
];

function Index() {
  const { data: sections } = useQuery({
    queryKey: ["public-home-sections"],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("page_sections")
        .select("*")
        .eq("page", "home")
        .eq("is_published", true)
        .order("position", { ascending: true });
      return (data ?? []) as Section[];
    },
  });
  const { data: content } = useSiteContent();
  const hasSections = (sections?.length ?? 0) > 0;
  const heroEyebrow = pick(content, "home.hero", "eyebrow", "Studio indépendant");
  const heroTitle = pick(content, "home.hero", "title", "Un studio, quatre métiers, une seule signature.");
  const heroSubtitle = pick(content, "home.hero", "subtitle", "Direction artistique, marketing, community management et booking pour des marques et des groupes qui veulent une présence à la hauteur de leur ambition.");
  const ctaPrimary = pick(content, "home.hero", "cta_primary_label", "Démarrer un projet");
  const ctaSecondary = pick(content, "home.hero", "cta_secondary_label", "Voir le portfolio");
  const actTitle = pick(content, "home.activities", "title", "Quatre expertises complémentaires.");
  const finalTitle = pick(content, "home.cta", "title", "Une idée précise, un chantier ouvert, une tournée à monter ?");
  const finalCta = pick(content, "home.cta", "button_label", "Prenons contact");
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        {hasSections ? (
          <SiteBlocks sections={sections!} />
        ) : (
          <>
        {/* Hero */}
        <section className="container-studio py-24 md:py-36">
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-6">{heroEyebrow}</p>
          <h1 className="font-serif text-5xl md:text-7xl leading-[1.05] max-w-4xl">
            {heroTitle}
          </h1>
          <p className="mt-8 text-lg text-muted-foreground max-w-2xl">
            {heroSubtitle}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Link to="/contact">
                {ctaPrimary} <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/portfolio">{ctaSecondary}</Link>
            </Button>
          </div>
        </section>

        {/* Hero visual placeholder */}
        <section className="container-studio pb-8">
          <div className="aspect-[21/9] rounded-lg overflow-hidden border border-border/60 bg-gradient-to-br from-secondary via-muted to-background flex items-center justify-center">
            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Photo — visuel signature du studio</span>
          </div>
        </section>

        {/* Manifesto */}
        <section className="border-t border-border/60">
          <div className="container-studio py-24 grid md:grid-cols-12 gap-10">
            <div className="md:col-span-4">
              <p className="text-xs uppercase tracking-[0.2em] text-accent">Manifeste</p>
            </div>
            <div className="md:col-span-8">
              <p className="font-serif text-3xl md:text-4xl leading-tight">
                Une image qui tient dans un feed, une marque qui tient sur scène, une tournée qui tient la route. Le studio travaille à ce que tout ça sonne juste ensemble.
              </p>
              <p className="mt-8 text-muted-foreground max-w-2xl">
                Ni agence, ni freelance isolé. Un studio hybride, à cheval entre le monde de l'art et celui de la musique, qui prend en charge les projets de bout en bout&mdash;du premier croquis à la dernière date.
              </p>
            </div>
          </div>
        </section>

        {/* Activities */}
        <section className="border-t border-border/60 bg-secondary/30">
          <div className="container-studio py-20">
            <div className="flex items-end justify-between mb-12">
              <h2 className="font-serif text-3xl md:text-4xl max-w-md">{actTitle}</h2>
              <Link to="/services" className="text-sm text-accent hover:underline hidden md:inline">
                Voir tous les services →
              </Link>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {activities.map((a) => (
                <div key={a.title} className="p-6 bg-card border border-border/60 rounded-lg">
                  <a.icon className="h-6 w-6 text-accent mb-4" />
                  <h3 className="font-serif text-xl mb-2">{a.title}</h3>
                  <p className="text-sm text-muted-foreground">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Split image + story */}
        <section className="container-studio py-24 grid md:grid-cols-2 gap-12 items-center">
          <div className="aspect-[4/5] rounded-lg overflow-hidden border border-border/60 bg-gradient-to-br from-muted via-secondary to-background flex items-center justify-center">
            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Photo — coulisses / atelier</span>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">L'atelier</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-[1.05] mb-6">
              Là où l'image et le son se rencontrent.
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>Les meilleures identités que j'ai faites, je les ai pensées comme des morceaux&nbsp;: un rythme, une signature, un refrain. Les meilleures tournées que j'ai montées, je les ai bookées comme un directeur artistique choisit ses couleurs.</p>
              <p>Ce studio, c'est cet aller-retour permanent. Une manière de travailler qui refuse les cloisons entre disciplines.</p>
            </div>
            <Button asChild variant="outline" className="mt-8">
              <Link to="/about">Lire l'histoire du studio <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </div>
        </section>

        {/* Numbers */}
        <section className="border-y border-border/60 bg-secondary/30">
          <div className="container-studio py-16 grid grid-cols-2 md:grid-cols-4 gap-8">
            {[
              { n: "10+", l: "années de terrain" },
              { n: "60", l: "identités livrées" },
              { n: "150", l: "dates programmées" },
              { n: "4", l: "métiers dans une seule tête" },
            ].map((s) => (
              <div key={s.l}>
                <div className="font-serif text-4xl md:text-5xl text-accent">{s.n}</div>
                <div className="mt-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">{s.l}</div>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="container-studio py-24 text-center">
          <h2 className="font-serif text-4xl md:text-5xl max-w-2xl mx-auto">
            {finalTitle}
          </h2>
          <Button asChild size="lg" className="mt-8 bg-accent hover:bg-accent/90 text-accent-foreground">
            <Link to="/contact">{finalCta}</Link>
          </Button>
        </section>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
