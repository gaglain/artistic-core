import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections } from "@/components/page-sections";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

export const Route = createFileRoute("/legal")({
  loader: async ({ context }) => {
    const [page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(pageSeoQueryOptions("legal")).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalSeoQueryOptions()).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalBrandQueryOptions()).catch(() => ({} as BrandData)),
    ]);
    return { seo: { page, global, brand } };
  },
  head: ({ loaderData }) => ({
    meta: [
      ...buildSeoMeta({
        page: { robots: "noindex", ...(loaderData?.seo?.page ?? {}) },
        global: loaderData?.seo?.global,
        brand: loaderData?.seo?.brand,
        fallback: {
          title: "Mentions légales — Studio OS",
          description: "Informations légales et politique de confidentialité.",
        },
      }),
      { property: "og:url", content: "/legal" },
    ],
    links: [{ rel: "canonical", href: "/legal" }],
  }),
  component: LegalPage,
});

function LegalPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="legal" />
      <main className="container-studio py-20 max-w-3xl prose prose-neutral">
        <h1 className="font-serif text-4xl mb-6">Mentions légales</h1>
        <p className="text-muted-foreground">Studio OS — freelance indépendant. Coordonnées, SIRET, hébergement à compléter avant publication.</p>
        <h2 className="font-serif text-2xl mt-10 mb-3">Confidentialité</h2>
        <p className="text-muted-foreground">Les données saisies via le formulaire de contact ne sont utilisées que pour répondre à votre demande. Elles ne sont ni vendues, ni transmises à des tiers.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
