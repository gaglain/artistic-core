import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Globe, Pencil, Trash2, LayoutDashboard } from "lucide-react";
import { useState, Suspense } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyValidation } from "@/lib/push.functions";

const STATUSES = [
  { key: "lead", label: "Lead" },
  { key: "quote", label: "Devis" },
  { key: "confirmed", label: "Confirmé" },
  { key: "in_production", label: "En production" },
  { key: "awaiting_client", label: "Attente client" },
  { key: "in_review", label: "En validation" },
  { key: "validated", label: "Validé" },
  { key: "invoiced", label: "Facturé" },
  { key: "delivered", label: "Livré" },
  { key: "published", label: "Publié" },
  { key: "archived", label: "Archivé" },
];

const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: async () => {
    const { data } = await supabase.from("projects").select("*, client:clients(name)").order("created_at", { ascending: false });
    return data ?? [];
  },
});
const clientsListQuery = queryOptions({
  queryKey: ["clients-simple"],
  queryFn: async () => (await supabase.from("clients").select("id,name,default_hourly_rate").order("name")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [{ title: "Projets — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(projectsQuery), context.queryClient.ensureQueryData(clientsListQuery)]);
  },
  component: ProjectsPage,
});

function ProjectsPage() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Production</p>
          <h1 className="font-serif text-4xl">Projets</h1>
        </div>
      </div>
      <Suspense fallback={null}><ProjectsBoard /></Suspense>
    </div>
  );
}

function ProjectsBoard() {
  const { data } = useSuspenseQuery(projectsQuery);
  const { data: clients } = useSuspenseQuery(clientsListQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const notify = useServerFn(notifyValidation);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const title = String(form.get("title") ?? "");
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Math.random().toString(36).slice(2, 6);
    const status = String(form.get("status") || "lead");
    const clientId = String(form.get("client_id") || "") || null;
    const rateRaw = String(form.get("default_hourly_rate") || "").trim();
    const clientRate = clients.find((c: any) => c.id === clientId)?.default_hourly_rate ?? null;
    const rate = rateRaw !== "" ? Number(rateRaw) : clientRate != null ? Number(clientRate) : null;
    const { error } = await supabase.from("projects").insert({
      title,
      slug,
      client_id: clientId,
      default_hourly_rate: rate,
      activity_type: String(form.get("activity_type") || "") || null,
      status,
      brief: String(form.get("brief") || "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Projet créé.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["projects"] });
    if (status === "in_review") {
      notify({ data: { title: `Validation demandée : ${title}`, body: "Un projet attend votre validation.", link: "/projects" } }).catch(() => {});
    }
  }

  async function update(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = new FormData(e.currentTarget);
    const nextStatus = String(form.get("status") || "lead");
    const wasInReview = editing.status === "in_review";
    const { error } = await supabase.from("projects").update({
      title: String(form.get("title") ?? ""),
      client_id: String(form.get("client_id") || "") || null,
      activity_type: String(form.get("activity_type") || "") || null,
      status: nextStatus,
      default_hourly_rate: String(form.get("default_hourly_rate") || "").trim() !== "" ? Number(form.get("default_hourly_rate")) : null,
      brief: String(form.get("brief") || "") || null,
    }).eq("id", editing.id);
    if (error) return toast.error(error.message);
    toast.success("Projet mis à jour.");
    if (nextStatus === "in_review" && !wasInReview) {
      const t = String(form.get("title") ?? editing.title);
      notify({ data: { title: `Validation demandée : ${t}`, body: "Un projet attend votre validation.", link: "/projects" } }).catch(() => {});
    }
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["projects"] });
  }

  async function remove(p: any) {
    if (!confirm(`Supprimer le projet "${p.title}" ? Cette action est irréversible.`)) return;
    const { error } = await supabase.from("projects").delete().eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Projet supprimé.");
    qc.invalidateQueries({ queryKey: ["projects"] });
  }

  async function publish(p: any) {
    if (!p.slug) return;
    const { error } = await supabase.from("portfolio_projects").upsert(
      {
        slug: p.slug,
        title: p.title,
        client_name: p.client?.name ?? null,
        activity_type: p.activity_type,
        cover_url: p.cover_url,
        description: p.brief,
        source_project_id: p.id,
        is_published: true,
      },
      { onConflict: "slug" },
    );
    if (error) return toast.error(error.message);
    await supabase.from("projects").update({ is_public: true, status: "published", published_at: new Date().toISOString() }).eq("id", p.id);
    toast.success("Projet publié sur le site.");
    qc.invalidateQueries({ queryKey: ["projects"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouveau projet</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouveau projet</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label htmlFor="p-title">Titre</Label><Input id="p-title" name="title" required /></div>
              <div>
                <Label htmlFor="p-client">Client</Label>
                <select name="client_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="p-activity">Activité</Label>
                <select name="activity_type" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  <option value="graphisme">Graphisme</option>
                  <option value="marketing">Marketing</option>
                  <option value="social">Community</option>
                  <option value="booking">Booking</option>
                </select>
              </div>
              <div>
                <Label htmlFor="p-status">Statut</Label>
                <select name="status" defaultValue="lead" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div><Label htmlFor="p-brief">Brief</Label><Textarea id="p-brief" name="brief" rows={4} /></div>
              <div>
                <Label htmlFor="p-rate">Tarif horaire (€/h)</Label>
                <Input id="p-rate" name="default_hourly_rate" type="number" step="0.01" min="0" placeholder="Hérite du tarif client si vide" />
              </div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <h3 className="font-serif text-2xl mb-2">Aucun projet</h3>
          <p className="text-muted-foreground">Créez un projet pour ouvrir les phases, la validation et la facturation.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {data.map((p: any) => (
            <Card key={p.id}>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-serif text-xl">{p.title}</h3>
                    <Badge variant="secondary">{STATUSES.find((s) => s.key === p.status)?.label ?? p.status}</Badge>
                    {p.is_public ? <Badge className="bg-accent text-accent-foreground">Publié</Badge> : null}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {p.client?.name ?? "Sans client"} · {p.activity_type ?? "—"}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/projects/$id" params={{ id: p.id }}>
                      <LayoutDashboard className="h-4 w-4 mr-1" /> Tableau de bord
                    </Link>
                  </Button>
                  {["validated", "invoiced", "delivered"].includes(p.status) && !p.is_public && (
                    <Button size="sm" variant="outline" onClick={() => publish(p)}>
                      <Globe className="h-4 w-4 mr-1" /> Publier
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                    <Pencil className="h-4 w-4 mr-1" /> Modifier
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(p)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-serif text-2xl">Modifier le projet</DialogTitle></DialogHeader>
          {editing && (
            <form onSubmit={update} className="space-y-4">
              <div><Label>Titre</Label><Input name="title" defaultValue={editing.title} required /></div>
              <div>
                <Label>Client</Label>
                <select name="client_id" defaultValue={editing.client_id ?? ""} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Activité</Label>
                <select name="activity_type" defaultValue={editing.activity_type ?? ""} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  <option value="graphisme">Graphisme</option>
                  <option value="marketing">Marketing</option>
                  <option value="social">Community</option>
                  <option value="booking">Booking</option>
                </select>
              </div>
              <div>
                <Label>Statut</Label>
                <select name="status" defaultValue={editing.status} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div><Label>Brief</Label><Textarea name="brief" rows={4} defaultValue={editing.brief ?? ""} /></div>
              <div>
                <Label>Tarif horaire (€/h)</Label>
                <Input
                  name="default_hourly_rate"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={editing.default_hourly_rate != null ? String(editing.default_hourly_rate) : ""}
                  placeholder="Hérite du tarif client si vide"
                />
              </div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
