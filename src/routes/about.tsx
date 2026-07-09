import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections } from "@/components/page-sections";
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
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="about" />
      <main className="container-studio py-20 max-w-3xl">
        <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">À propos</p>
        <h1 className="font-serif text-5xl mb-8">Un studio, plusieurs terrains de jeu.</h1>
        <div className="prose prose-neutral space-y-6 text-lg text-foreground/85">
          <p>Je suis graphiste indépendant, directeur marketing, community manager et booker. Ce studio existe parce qu'aucune de ces disciplines n'est vraiment isolée dans la vraie vie.</p>
          <p>Ma pratique croise la direction artistique et la stratégie : une identité doit tenir dans un feed, une campagne doit avoir un point de vue, une tournée mérite d'être orchestrée avec autant de soin qu'une pochette d'album.</p>
          <p>Je travaille avec des marques, des institutions culturelles et des groupes de musique. Toujours en direct, toujours avec un engagement long.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
