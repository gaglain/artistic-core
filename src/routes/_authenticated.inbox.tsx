import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Mail, Archive, MailOpen, RefreshCw } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { replyInboundEmail } from "@/lib/mail.functions";

const inboxQuery = queryOptions({
  queryKey: ["inbound-emails"],
  queryFn: async () => {
    const { data } = await (supabase as any)
      .from("inbound_emails")
      .select("*, client:clients(name)")
      .eq("is_archived", false)
      .order("received_at", { ascending: false });
    return data ?? [];
  },
});

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [{ title: "Boîte de réception — Studio OS" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(inboxQuery);
  },
  component: InboxPage,
});

function InboxPage() {
  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Communication</p>
          <h1 className="font-serif text-4xl">Boîte de réception</h1>
        </div>
      </div>
      <Suspense fallback={null}><InboxList /></Suspense>
    </div>
  );
}

function InboxList() {
  const { data } = useSuspenseQuery(inboxQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [polling, setPolling] = useState(false);
  const doReply = useServerFn(replyInboundEmail);

  async function poll() {
    setPolling(true);
    try {
      const res = await fetch("/api/public/hooks/inbox-poll", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
      });
      const json = (await res.json().catch(() => null)) as null | {
        fetched?: number;
        inserted?: number;
        skipped?: number;
        errors?: string[];
      };
      if (!res.ok) {
        throw new Error(json?.errors?.[0] ?? "Impossible de relever la boîte.");
      }
      toast.success(
        (json?.inserted ?? 0) > 0
          ? `${json?.inserted} nouvel(s) email(s) affichable(s).`
          : `Aucun nouvel email affichable${json?.fetched ? ` (${json.fetched} mail(s) lu(s), ${json.skipped ?? 0} ignoré(s))` : ""}.`,
      );
      await qc.invalidateQueries({ queryKey: ["inbound-emails"] });
      await qc.invalidateQueries({ queryKey: ["inbox-recent"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Impossible de relever la boîte.");
    } finally {
      setPolling(false);
    }
  }

  async function sendReply() {
    if (!selected || !replyText.trim()) return;
    setSending(true);
    try {
      await doReply({ data: { inboundId: selected.id, message: replyText } });
      toast.success("Réponse envoyée.");
      setReplyText("");
      setSelected(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Envoi impossible.");
    } finally {
      setSending(false);
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { error } = await (supabase as any).from("inbound_emails").insert({
      from_email: String(f.get("from_email") || ""),
      from_name: String(f.get("from_name") || "") || null,
      subject: String(f.get("subject") || "") || null,
      body_text: String(f.get("body_text") || "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Email enregistré.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
  }

  async function openMail(m: any) {
    setSelected(m);
    if (!m.is_read) {
      await (supabase as any).from("inbound_emails").update({ is_read: true }).eq("id", m.id);
      qc.invalidateQueries({ queryKey: ["inbound-emails"] });
    }
  }
  async function archive(id: string) {
    await (supabase as any).from("inbound_emails").update({ is_archived: true }).eq("id", id);
    setSelected(null);
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" disabled={polling} onClick={poll} className="mr-2">
          <RefreshCw className={`h-4 w-4 mr-1 ${polling ? "animate-spin" : ""}`} /> {polling ? "Relève…" : "Relever IMAP"}
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Plus className="h-4 w-4 mr-1" /> Enregistrer un email
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Enregistrer un email reçu</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Nom</Label><Input name="from_name" /></div>
                <div><Label>Email</Label><Input name="from_email" type="email" required /></div>
              </div>
              <div><Label>Sujet</Label><Input name="subject" /></div>
              <div><Label>Message</Label><Textarea name="body_text" rows={6} /></div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <Mail className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <h3 className="font-serif text-2xl mb-2">Boîte vide</h3>
          <p className="text-muted-foreground text-sm">
            Enregistrez manuellement un email, ou connectez un webhook Resend/IMAP vers <code>inbound_emails</code> pour recevoir automatiquement.
          </p>
        </div>
      ) : (
        <div className="grid gap-2">
          {data.map((m: any) => (
            <Card key={m.id} className={`cursor-pointer transition-colors ${!m.is_read ? "border-accent/50" : ""}`} onClick={() => openMail(m)}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    {!m.is_read ? <Mail className="h-4 w-4 text-accent" /> : <MailOpen className="h-4 w-4 text-muted-foreground" />}
                    <span className={`text-sm ${!m.is_read ? "font-semibold" : ""}`}>{m.from_name || m.from_email}</span>
                    {m.client && <Badge variant="secondary" className="text-xs">{m.client.name}</Badge>}
                  </div>
                  <div className="text-sm truncate">{m.subject || "(sans sujet)"}</div>
                  <div className="text-xs text-muted-foreground truncate">{m.body_text?.slice(0, 100)}</div>
                </div>
                <div className="text-xs text-muted-foreground shrink-0">{new Date(m.received_at).toLocaleDateString("fr-FR")}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-2xl">{selected.subject || "(sans sujet)"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground">
                  De <span className="text-foreground">{selected.from_name || selected.from_email}</span> · {new Date(selected.received_at).toLocaleString("fr-FR")}
                </div>
                <div className="whitespace-pre-wrap text-sm border-t border-border/60 pt-4">{selected.body_text || "(aucun contenu texte)"}</div>
                <div className="border-t border-border/60 pt-4 space-y-2">
                  <Label className="text-xs uppercase tracking-widest text-muted-foreground">Répondre</Label>
                  <Textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    rows={5}
                    placeholder={`Bonjour ${selected.from_name || ""},`}
                  />
                </div>
                <div className="flex justify-between pt-2">
                  <Button variant="outline" size="sm" onClick={() => archive(selected.id)}>
                    <Archive className="h-4 w-4 mr-1" /> Archiver
                  </Button>
                  <Button
                    size="sm"
                    disabled={sending || !replyText.trim()}
                    onClick={sendReply}
                    className="bg-accent hover:bg-accent/90 text-accent-foreground"
                  >
                    {sending ? "Envoi…" : "Envoyer la réponse"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}