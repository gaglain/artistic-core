import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      { title: "Mentions légales — Studio OS" },
      { name: "description", content: "Informations légales et politique de confidentialité." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LegalPage,
});

function LegalPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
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
