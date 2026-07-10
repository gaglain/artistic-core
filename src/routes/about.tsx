import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections, usePageHasSections } from "@/components/page-sections";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

export const Route = createFileRoute("/about")({
  loader: async ({ context }) => {
    const [page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(pageSeoQueryOptions("about")).catch(() => ({} as SeoData)),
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
          title: "À propos — Studio OS",
          description: "Un studio indépendant qui croise direction artistique, marketing, community management et booking.",
        },
      }),
      { property: "og:url", content: "/about" },
    ],
    links: [{ rel: "canonical", href: "/about" }],
    scripts: [
      webPageJsonLd({
        type: "AboutPage",
        name: loaderData?.seo?.page?.title ?? "À propos",
        description: loaderData?.seo?.page?.description,
        path: "/about",
        image: loaderData?.seo?.page?.og_image ?? loaderData?.seo?.global?.og_image,
      }),
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  const hasSections = usePageHasSections("about");
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="about" />
      {!hasSections && <main>
        <section className="container-studio py-20">
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">À propos</p>
          <h1 className="font-serif text-5xl md:text-6xl leading-[1.05] max-w-3xl">
            Un studio né entre une table à dessin<br className="hidden md:block" /> et une régie de festival.
          </h1>
          <p className="mt-8 text-lg text-muted-foreground max-w-2xl">
            J'ai grandi entre les vinyles de mon père et les carnets de croquis de ma mère. Ce studio, c'est la suite logique&nbsp;: un endroit où l'image d'une marque se pense comme une pochette d'album, et où une tournée se prépare avec le même soin qu'une identité visuelle.
          </p>
        </section>

        <section className="border-t border-border/60 bg-secondary/30">
          <div className="container-studio py-20 grid md:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Origine</p>
              <h2 className="font-serif text-3xl md:text-4xl mb-6">D'un métier de graphiste à un studio complet.</h2>
              <div className="space-y-4 text-foreground/85 leading-relaxed">
                <p>Au départ, il n'y avait qu'une table lumineuse, un iMac et une envie&nbsp;: faire des images qui tiennent debout. Puis les marques ont demandé plus qu'un logo, les groupes ont demandé plus qu'une pochette.</p>
                <p>Alors j'ai appris la stratégie, le community management, puis le booking, un métier à la fois, en refusant de sous-traiter ce que je pouvais faire moi-même.</p>
              </div>
            </div>
            <div className="aspect-[4/5] rounded-lg overflow-hidden border border-border/60 bg-gradient-to-br from-muted via-secondary to-background flex items-center justify-center">
              <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Photo — atelier</span>
            </div>
          </div>
        </section>

        <section className="container-studio py-20 grid md:grid-cols-2 gap-12 items-center">
          <div className="order-2 md:order-1 aspect-[4/5] rounded-lg overflow-hidden border border-border/60 bg-gradient-to-br from-background via-secondary to-muted flex items-center justify-center">
            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Photo — backstage</span>
          </div>
          <div className="order-1 md:order-2">
            <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Méthode</p>
            <h2 className="font-serif text-3xl md:text-4xl mb-6">Un seul cerveau, quatre disciplines qui se répondent.</h2>
            <div className="space-y-4 text-foreground/85 leading-relaxed">
              <p>La direction artistique tient la ligne. Le marketing garde le cap. Le community management fait vivre la marque tous les jours. Le booking transforme tout ça en dates, en scènes, en tournées.</p>
              <p>Aucun de ces métiers n'existe seul. Les faire dialoguer, c'est là que quelque chose de juste apparaît.</p>
            </div>
          </div>
        </section>

        <section className="border-t border-border/60">
          <div className="container-studio py-20">
            <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Engagements</p>
            <h2 className="font-serif text-3xl md:text-4xl mb-12 max-w-2xl">Trois principes qui ne bougent pas.</h2>
            <div className="grid md:grid-cols-3 gap-6">
              <div className="p-6 border border-border/60 rounded-lg bg-card">
                <div className="font-serif text-4xl text-accent mb-3">01</div>
                <h3 className="font-serif text-xl mb-2">En direct.</h3>
                <p className="text-sm text-muted-foreground">Pas d'agence intermédiaire. Vous parlez à celui qui exécute.</p>
              </div>
              <div className="p-6 border border-border/60 rounded-lg bg-card">
                <div className="font-serif text-4xl text-accent mb-3">02</div>
                <h3 className="font-serif text-xl mb-2">Dans la durée.</h3>
                <p className="text-sm text-muted-foreground">Les identités mûrissent, les tournées s'enchaînent. Je préfère les relations longues aux missions ponctuelles.</p>
              </div>
              <div className="p-6 border border-border/60 rounded-lg bg-card">
                <div className="font-serif text-4xl text-accent mb-3">03</div>
                <h3 className="font-serif text-xl mb-2">Avec un point de vue.</h3>
                <p className="text-sm text-muted-foreground">Le générique et le tiède, très peu pour moi. Chaque projet mérite un angle.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="container-studio py-24">
          <blockquote className="max-w-3xl">
            <p className="font-serif text-2xl md:text-3xl leading-relaxed italic text-foreground/90">
              "Une marque, c'est un morceau qu'on écoute en boucle. Un morceau, c'est une marque qu'on n'oublie plus. Mon job, c'est de faire tenir les deux dans la même main."
            </p>
            <footer className="mt-6 text-sm uppercase tracking-[0.2em] text-muted-foreground">— Le studio</footer>
          </blockquote>
        </section>
      </main>}
      <SiteFooter />
    </div>
  );
}
