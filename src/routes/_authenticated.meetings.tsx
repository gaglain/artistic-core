import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, RefreshCw, Calendar as CalendarIcon, Trash2 } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { pushMeetingFn, deleteMeetingGoogleFn, pullGoogleFn } from "@/lib/gcal.functions";

const meetingsQuery = queryOptions({
  queryKey: ["meetings"],
  queryFn: async () => {
    const now = new Date();
    const in6mo = new Date();
    in6mo.setMonth(in6mo.getMonth() + 6);
    return (
      await supabase
        .from("meetings")
        .select("*, client:clients(name), project:projects(title)")
        .gte("scheduled_at", now.toISOString())
        .lte("scheduled_at", in6mo.toISOString())
        .order("scheduled_at", { ascending: true, nullsFirst: false })
    ).data ?? [];
  },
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
  const [syncing, setSyncing] = useState(false);
  const pushFn = useServerFn(pushMeetingFn);
  const delFn = useServerFn(deleteMeetingGoogleFn);
  const pullFn = useServerFn(pullGoogleFn);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const attendeesRaw = String(form.get("attendees") || "").trim();
    const attendees = attendeesRaw ? attendeesRaw.split(/[,;\s]+/).filter(Boolean) : null;
    const scheduled = form.get("scheduled_at") ? new Date(String(form.get("scheduled_at"))).toISOString() : null;
    const endStr = form.get("end_at") ? new Date(String(form.get("end_at"))).toISOString() : null;
    const { data: inserted, error } = await supabase.from("meetings").insert({
      title: String(form.get("title") ?? ""),
      client_id: String(form.get("client_id") || "") || null,
      scheduled_at: scheduled,
      end_at: endStr,
      location: String(form.get("location") || "") || null,
      meeting_url: String(form.get("meeting_url") || "") || null,
      summary: String(form.get("summary") || "") || null,
      decisions: String(form.get("decisions") || "") || null,
      attendees,
    }).select("id").single();
    if (error) return toast.error(error.message);
    toast.success("Réunion créée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["meetings"] });
    if (inserted?.id && scheduled) {
      try {
        await pushFn({ data: { meetingId: inserted.id } });
        toast.success("Ajoutée à Google Agenda.");
        qc.invalidateQueries({ queryKey: ["meetings"] });
      } catch (err) {
        toast.error("Google Agenda : " + (err instanceof Error ? err.message : "échec"));
      }
    }
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const r = await pullFn();
      toast.success(`Synchronisé — ${r.imported} ajout${r.imported > 1 ? "s" : ""}, ${r.updated} maj, ${r.removed} suppr.`);
      qc.invalidateQueries({ queryKey: ["meetings"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Synchronisation échouée");
    } finally {
      setSyncing(false);
    }
  }

  async function pushOne(id: string) {
    try {
      await pushFn({ data: { meetingId: id } });
      toast.success("Envoyée à Google Agenda.");
      qc.invalidateQueries({ queryKey: ["meetings"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Envoi échoué");
    }
  }

  async function removeMeeting(m: any) {
    if (!confirm("Supprimer cette réunion ?")) return;
    if (m.google_event_id) {
      try { await delFn({ data: { eventId: m.google_event_id, calendarId: m.google_calendar_id ?? "primary" } }); } catch { /* continue */ }
    }
    const { error } = await supabase.from("meetings").delete().eq("id", m.id);
    if (error) return toast.error(error.message);
    toast.success("Supprimée.");
    qc.invalidateQueries({ queryKey: ["meetings"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" onClick={syncNow} disabled={syncing}>
          <RefreshCw className={`h-4 w-4 mr-1 ${syncing ? "animate-spin" : ""}`} /> Synchroniser Google Agenda
        </Button>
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
                <div><Label>Lieu</Label><Input name="location" placeholder="Adresse, salle…" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Début</Label><Input name="scheduled_at" type="datetime-local" required /></div>
                <div><Label>Fin</Label><Input name="end_at" type="datetime-local" /></div>
              </div>
              <div><Label>Lien visio (Google Meet, Zoom…)</Label><Input name="meeting_url" type="url" /></div>
              <div><Label>Invités (emails séparés par virgule)</Label><Input name="attendees" placeholder="a@x.com, b@y.com" /></div>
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
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div className="min-w-0">
                    <h3 className="font-serif text-2xl">{m.title}</h3>
                    <div className="text-sm text-muted-foreground">
                      {m.client?.name ? `${m.client.name} · ` : ""}
                      {m.scheduled_at ? new Date(m.scheduled_at).toLocaleString("fr-FR") : "Non planifiée"}
                      {m.location ? ` · ${m.location}` : ""}
                    </div>
                    {m.google_event_id && (
                      <div className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
                        <CalendarIcon className="h-3 w-3" /> Synchronisée avec Google Agenda
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {m.meeting_url && <a href={m.meeting_url} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">Rejoindre →</a>}
                    {!m.google_event_id && m.scheduled_at && (
                      <Button size="sm" variant="outline" onClick={() => pushOne(m.id)}>
                        <CalendarIcon className="h-4 w-4 mr-1" /> Ajouter à Google
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => removeMeeting(m)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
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
