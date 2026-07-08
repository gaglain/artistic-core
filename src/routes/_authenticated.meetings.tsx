import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";

const meetingsQuery = queryOptions({
  queryKey: ["meetings"],
  queryFn: async () => (await supabase.from("meetings").select("*, client:clients(name), project:projects(title)").order("scheduled_at", { ascending: false, nullsFirst: false })).data ?? [],
});
const clientsMini = queryOptions({
  queryKey: ["clients-mini"],
  queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/meetings")({
  head: () => ({ meta: [{ title: "Réunions — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(meetingsQuery), context.queryClient.ensureQueryData(clientsMini)]);
  },
  component: MeetingsPage,
});

function MeetingsPage() {
  return (
    <div className="p-8 max-w-7xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Notes intelligentes</p>
      <h1 className="font-serif text-4xl mb-8">Réunions</h1>
      <Suspense fallback={null}><MeetingsList /></Suspense>
    </div>
  );
}

function MeetingsList() {
  const { data } = useSuspenseQuery(meetingsQuery);
  const { data: clients } = useSuspenseQuery(clientsMini);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const { error } = await supabase.from("meetings").insert({
      title: String(form.get("title") ?? ""),
      client_id: String(form.get("client_id") || "") || null,
      scheduled_at: form.get("scheduled_at") ? new Date(String(form.get("scheduled_at"))).toISOString() : null,
      meeting_url: String(form.get("meeting_url") || "") || null,
      summary: String(form.get("summary") || "") || null,
      decisions: String(form.get("decisions") || "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Note créée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["meetings"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouvelle réunion</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouvelle réunion</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label>Titre</Label><Input name="title" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Client</Label>
                  <select name="client_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="">—</option>
                    {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div><Label>Date</Label><Input name="scheduled_at" type="datetime-local" /></div>
              </div>
              <div><Label>Lien visio (Google Meet, Zoom…)</Label><Input name="meeting_url" type="url" /></div>
              <div><Label>Résumé</Label><Textarea name="summary" rows={3} /></div>
              <div><Label>Décisions</Label><Textarea name="decisions" rows={3} /></div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg text-muted-foreground">Aucune réunion enregistrée.</div>
      ) : (
        <div className="space-y-4">
          {data.map((m: any) => (
            <Card key={m.id}>
              <CardContent className="p-6">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-serif text-2xl">{m.title}</h3>
                    <div className="text-sm text-muted-foreground">
                      {m.client?.name ? `${m.client.name} · ` : ""}
                      {m.scheduled_at ? new Date(m.scheduled_at).toLocaleString("fr-FR") : "Non planifiée"}
                    </div>
                  </div>
                  {m.meeting_url && <a href={m.meeting_url} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">Rejoindre →</a>}
                </div>
                {m.summary && <p className="text-sm mb-3 whitespace-pre-wrap">{m.summary}</p>}
                {m.decisions && (
                  <div className="p-3 bg-secondary/50 rounded-md">
                    <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Décisions</div>
                    <p className="text-sm whitespace-pre-wrap">{m.decisions}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
