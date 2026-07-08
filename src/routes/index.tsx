import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Palette, Megaphone, Instagram, Music2 } from "lucide-react";

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  component: Index,
});

const activities = [
  {
    icon: Palette,
    title: "Graphisme",
    body: "Identité visuelle, éditorial, packaging, direction artistique. Pour marques qui refusent le générique.",
  },
  {
    icon: Megaphone,
    title: "Direction marketing",
    body: "Stratégie, positionnement, campagnes multi-canal, pilotage complet des équipes créatives.",
  },
  {
    icon: Instagram,
    title: "Community management",
    body: "Ligne éditoriale, création de contenu, calendrier et animation quotidienne des communautés.",
  },
  {
    icon: Music2,
    title: "Booking & tournées",
    body: "Prospection, planification de tournées, relations promoteurs et suivi des groupes de musique.",
  },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="container-studio py-24 md:py-36">
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-6">Studio indépendant</p>
          <h1 className="font-serif text-5xl md:text-7xl leading-[1.05] max-w-4xl">
            Un studio, quatre métiers, une seule signature.
          </h1>
          <p className="mt-8 text-lg text-muted-foreground max-w-2xl">
            Direction artistique, marketing, community management et booking pour des marques et des groupes qui veulent une présence à la hauteur de leur ambition.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Link to="/contact">
                Démarrer un projet <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/portfolio">Voir le portfolio</Link>
            </Button>
          </div>
        </section>

        {/* Activities */}
        <section className="border-t border-border/60 bg-secondary/30">
          <div className="container-studio py-20">
            <div className="flex items-end justify-between mb-12">
              <h2 className="font-serif text-3xl md:text-4xl max-w-md">Quatre expertises complémentaires.</h2>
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

        {/* CTA */}
        <section className="container-studio py-24 text-center">
          <h2 className="font-serif text-4xl md:text-5xl max-w-2xl mx-auto">
            Une idée précise, un chantier ouvert, une tournée à monter ?
          </h2>
          <Button asChild size="lg" className="mt-8 bg-accent hover:bg-accent/90 text-accent-foreground">
            <Link to="/contact">Prenons contact</Link>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
