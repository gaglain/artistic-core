import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "À propos — Studio OS" },
      { name: "description", content: "Un studio indépendant qui croise direction artistique, marketing, community management et booking." },
      { property: "og:title", content: "À propos — Studio OS" },
      { property: "og:description", content: "L'histoire et l'approche du studio." },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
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
