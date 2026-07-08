import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SiteHeader } from "@/components/site-header";

export const Route = createFileRoute("/portal/$clientId")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
    return { user: data.user };
  },
  head: () => ({ meta: [{ title: "Espace client — Studio OS" }, { name: "robots", content: "noindex" }] }),
  component: PortalPage,
});

function PortalPage() {
  const { clientId } = Route.useParams();
  const [client, setClient] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [c, p, i] = await Promise.all([
        supabase.from("clients").select("*").eq("id", clientId).maybeSingle(),
        supabase.from("projects").select("*").eq("client_id", clientId).order("created_at", { ascending: false }),
        supabase.from("invoices").select("*").eq("client_id", clientId).order("issue_date", { ascending: false }),
      ]);
      setClient(c.data);
      setProjects(p.data ?? []);
      setInvoices(i.data ?? []);
      setLoading(false);
    })();
  }, [clientId]);

  if (loading) return <div className="p-20 text-center text-muted-foreground">Chargement…</div>;
  if (!client) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="container-studio py-20 text-center">
          <h1 className="font-serif text-3xl mb-4">Accès non autorisé</h1>
          <p className="text-muted-foreground">Cet espace client ne vous est pas accessible.</p>
          <Link to="/" className="text-accent hover:underline mt-6 inline-block">Retour à l'accueil</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container-studio py-12 max-w-5xl">
        <p className="text-xs uppercase tracking-[0.2em] text-accent mb-2">Espace client</p>
        <h1 className="font-serif text-4xl mb-8">Bienvenue, {client.name}.</h1>

        <section className="mb-10">
          <h2 className="font-serif text-2xl mb-4">Vos projets</h2>
          {projects.length === 0 ? (
            <p className="text-muted-foreground">Aucun projet partagé pour l'instant.</p>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {projects.map((p) => (
                <Card key={p.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="font-serif text-xl">{p.title}</CardTitle>
                      <Badge variant="secondary">{p.status}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">{p.brief?.slice(0, 140) ?? "—"}</CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-serif text-2xl mb-4">Vos factures</h2>
          {invoices.length === 0 ? (
            <p className="text-muted-foreground">Aucune facture.</p>
          ) : (
            <div className="border border-border/60 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-secondary/50 text-xs uppercase tracking-widest text-muted-foreground">
                  <tr><th className="text-left px-4 py-3">Numéro</th><th className="text-left px-4 py-3">Statut</th><th className="text-left px-4 py-3">Émission</th><th className="text-right px-4 py-3">Total</th></tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {invoices.map((i: any) => (
                    <tr key={i.id}>
                      <td className="px-4 py-3 font-mono text-xs">{i.number}</td>
                      <td className="px-4 py-3"><Badge variant="secondary">{i.status}</Badge></td>
                      <td className="px-4 py-3 text-muted-foreground">{new Date(i.issue_date).toLocaleDateString("fr-FR")}</td>
                      <td className="px-4 py-3 text-right font-medium">{Number(i.total).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
