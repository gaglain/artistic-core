import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/resources")({
  head: () => ({ meta: [{ title: "Ressources — Studio OS" }] }),
  component: ResourcesPage,
});

function ResourcesPage() {
  return (
    <div className="p-8 max-w-7xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Documents</p>
      <h1 className="font-serif text-4xl mb-8">Ressources</h1>
      <div className="grid md:grid-cols-3 gap-4">
        {["Contrats", "Templates", "Briefs", "Procédures", "Ressources internes", "Dossiers légaux"].map((cat) => (
          <div key={cat} className="p-6 border border-border/60 rounded-lg bg-card">
            <h3 className="font-serif text-xl mb-2">{cat}</h3>
            <p className="text-sm text-muted-foreground">Upload et partage à venir dans la prochaine itération.</p>
          </div>
        ))}
      </div>
      <div className="mt-8 p-6 border border-dashed border-border rounded-lg text-sm text-muted-foreground">
        Le stockage sécurisé est prêt côté backend. La UI d'upload et de partage arrive dans la phase 3.
      </div>
    </div>
  );
}
