import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Instagram, Music2, Twitter, Linkedin, Facebook } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { notifyValidation } from "@/lib/push.functions";

const postsQuery = queryOptions({
  queryKey: ["social-posts"],
  queryFn: async () => (await supabase.from("social_posts").select("*, client:clients(name)").order("scheduled_for", { ascending: true, nullsFirst: false })).data ?? [],
});
const clientsMiniQuery = queryOptions({
  queryKey: ["clients-mini"],
  queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/content")({
  head: () => ({ meta: [{ title: "Contenu & social — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(postsQuery), context.queryClient.ensureQueryData(clientsMiniQuery)]);
  },
  component: ContentPage,
});

const STATUSES = ["idea", "draft", "in_review", "validated", "scheduled", "published"];
const STATUS_LABEL: Record<string, string> = { idea: "Idée", draft: "Brouillon", in_review: "Validation", validated: "Validé", scheduled: "Programmé", published: "Publié" };
const NET_ICONS: Record<string, any> = { instagram: Instagram, tiktok: Music2, twitter: Twitter, linkedin: Linkedin, facebook: Facebook };

function ContentPage() {
  return (
    <div className="p-8 max-w-7xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Éditorial</p>
      <h1 className="font-serif text-4xl mb-8">Calendrier social</h1>
      <Suspense fallback={null}><PostsBoard /></Suspense>
    </div>
  );
}

function PostsBoard() {
  const { data } = useSuspenseQuery(postsQuery);
  const { data: clients } = useSuspenseQuery(clientsMiniQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const notify = useServerFn(notifyValidation);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const title = String(form.get("title") || "") || null;
    const status = String(form.get("status") || "idea");
    const { error } = await supabase.from("social_posts").insert({
      title,
      caption: String(form.get("caption") || "") || null,
      network: String(form.get("network") || "instagram"),
      client_id: String(form.get("client_id") || "") || null,
      status,
      scheduled_for: form.get("scheduled_for") ? new Date(String(form.get("scheduled_for"))).toISOString() : null,
    });
    if (error) return toast.error(error.message);
    toast.success("Post créé.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["social-posts"] });
    if (status === "in_review") {
      notify({
        data: {
          title: `Validation demandée : ${title ?? "post social"}`,
          body: "Un post attend votre validation.",
          link: "/content",
        },
      }).catch(() => {});
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouveau post</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouveau post</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label htmlFor="sp-title">Titre interne</Label><Input id="sp-title" name="title" /></div>
              <div><Label htmlFor="sp-caption">Légende</Label><Textarea id="sp-caption" name="caption" rows={3} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="sp-network">Réseau</Label>
                  <select name="network" defaultValue="instagram" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="instagram">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="linkedin">LinkedIn</option>
                    <option value="twitter">X / Twitter</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="sp-status">Statut</Label>
                  <select name="status" defaultValue="idea" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <Label htmlFor="sp-client">Client</Label>
                <select name="client_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><Label htmlFor="sp-date">Programmation</Label><Input id="sp-date" name="scheduled_for" type="datetime-local" /></div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {STATUSES.map((s) => (
          <div key={s} className="bg-secondary/40 rounded-lg p-3 min-h-[300px]">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">{STATUS_LABEL[s]}</div>
            <div className="space-y-2">
              {data.filter((p: any) => p.status === s).map((p: any) => {
                const Icon = NET_ICONS[p.network] ?? Instagram;
                return (
                  <div key={p.id} className="p-3 bg-card rounded-md border border-border/60">
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="h-3.5 w-3.5 text-accent" />
                      <span className="text-xs text-muted-foreground">{p.client?.name ?? "—"}</span>
                    </div>
                    <div className="text-sm">{p.title ?? p.caption?.slice(0, 60) ?? "Sans titre"}</div>
                    {p.scheduled_for && <div className="text-xs text-muted-foreground mt-1">{new Date(p.scheduled_for).toLocaleDateString("fr-FR")}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
