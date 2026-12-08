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
import { Plus, Mail, Archive, MailOpen, RefreshCw, Paperclip, X, PenLine, Trash2, UserPlus, Contact } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { sendMailboxEmail, replyInboundEmail, deleteInboundEmail } from "@/lib/mail.functions";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { MailThreadHistory } from "@/components/mail-thread-history";
import { groupMailThreads, correspondent, mailAttachments } from "@/lib/mail-threads";
import { RichTextEditor } from "@/components/rich-text-editor";

type Attachment = { filename: string; contentBase64: string; contentType: string; size: number };
const MAX_ATTACH_BYTES = 8 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => {
      const s = String(r.result || "");
      const idx = s.indexOf(",");
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    r.readAsDataURL(file);
  });
}

const inboxQuery = queryOptions({
  queryKey: ["inbound-emails"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("inbound_emails")
      .select("*, client:clients(name), project:projects(title)")
      .is("deleted_at", null)
      .order("received_at", { ascending: false }).limit(1000);
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  refetchInterval: 60000,
});

const mailLinksQuery = queryOptions({
  queryKey: ["mail-links"],
  queryFn: async () => {
    const [clients, projects] = await Promise.all([
      supabase.from("clients").select("id, name, primary_contact_email").order("name"),
      supabase.from("projects").select("id, title, client_id").order("title"),
    ]);
    if (clients.error || projects.error) throw new Error(clients.error?.message || projects.error?.message);
    return { clients: clients.data ?? [], projects: projects.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [
    { title: "Messagerie clients et projets — Studio OS" },
    { name: "description", content: "Emails, réponses avec pièces jointes et suivi des échanges clients par projet." },
    { property: "og:title", content: "Messagerie clients et projets — Studio OS" },
    { property: "og:description", content: "Retrouvez vos échanges, rédigez vos réponses et suivez vos prospects." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(inboxQuery), context.queryClient.ensureQueryData(mailLinksQuery)]);
  },
  component: InboxPage,
});

function InboxPage() {
  return (
    <div className="p-4 sm:p-8 max-w-6xl">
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
  const { data: links } = useSuspenseQuery(mailLinksQuery);
  const [projectFilter, setProjectFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [replyHtml, setReplyHtml] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [filter, setFilter] = useState<"unread" | "all" | "sent" | "archived">("all");
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; body_html: string; category: string | null }>>([]);
  const doCompose = useServerFn(sendMailboxEmail);
  const doReply = useServerFn(replyInboundEmail);
  const doDelete = useServerFn(deleteInboundEmail);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; subject: string | null } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [clientTarget, setClientTarget] = useState<{ id: string; from_name: string | null; from_email: string; createdClientId?: string } | null>(null);
  const [creatingClient, setCreatingClient] = useState(false);

  function linkedClientId(mail: { client_id: string | null; from_email: string; to_email?: string | null; direction?: string }) {
    return mail.client_id || links.clients.find((client) =>
      client.primary_contact_email?.trim().toLowerCase() === correspondent({ ...mail, direction:mail.direction ?? "inbound", to_email:mail.to_email ?? null }),
    )?.id;
  }

  async function createClientFromMail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clientTarget || creatingClient) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim().toLowerCase();
    if (!name || !email) return;
    setCreatingClient(true);
    try {
      let clientId = clientTarget.createdClientId;
      if (!clientId) {
        const { data: existing, error: lookupError } = await supabase.from("clients")
          .select("id").ilike("primary_contact_email", email).limit(1);
        if (lookupError) throw lookupError;
        clientId = existing?.[0]?.id;
      }
      if (!clientId) {
        const { data: client, error } = await supabase.from("clients").insert({
          name, primary_contact_email: email, status: "prospect",
          sector: String(form.get("sector") || "").trim() || null,
        }).select("id").single();
        if (error) throw error;
        clientId = client.id;
        setClientTarget((current) => current ? { ...current, createdClientId: client.id } : null);
      }
      const { error } = await supabase.from("inbound_emails").update({ client_id: clientId }).eq("id", clientTarget.id);
      if (error) throw error;
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["inbound-emails"] }),
        qc.invalidateQueries({ queryKey: ["mail-links"] }),
        qc.invalidateQueries({ queryKey: ["clients"] }),
      ]);
      setClientTarget(null);
      toast.success("Fiche client liée à cet email.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de créer ou lier la fiche client.");
    } finally { setCreatingClient(false); }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await doDelete({ data: { inboundId: deleteTarget.id } });
      setDeleteTarget(null);
      setSelected(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["inbound-emails"] }),
        qc.invalidateQueries({ queryKey: ["inbox-recent"] }),
      ]);
      toast.success("Email déplacé dans la corbeille de votre boîte principale.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Suppression impossible. L’email a été conservé.");
    } finally { setDeleting(false); }
  }

  useEffect(() => {
    if (!selected) return;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase
        .from("email_templates")
        .select("id, name, body_html, category")
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false });
      setTemplates(data ?? []);
    })();
  }, [selected]);

  function applyTemplate(id: string) {
    if (!id) return;
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setReplyHtml((prev) => (prev && prev.replace(/<[^>]+>/g, "").trim() ? prev + t.body_html : t.body_html));
  }

  useEffect(() => {
    void poll(true);
    // Relève uniquement quand l'onglet est visible ; rattrapage au retour.
    let lastPoll = Date.now();
    const tick = () => {
      if (document.hidden) return;
      lastPoll = Date.now();
      void poll(true);
    };
    const interval = window.setInterval(tick, 120000);
    const onVisible = () => {
      if (!document.hidden && Date.now() - lastPoll >= 120000) tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  async function poll(quiet = false) {
    setPolling(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("Reconnectez-vous pour relever vos emails.");
      const res = await fetch("/api/public/hooks/inbox-poll", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${session.session.access_token}`,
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
      if (!quiet) toast.success(
        (json?.inserted ?? 0) > 0
          ? `${json?.inserted} nouvel(s) email(s) affichable(s).`
          : `Aucun nouvel email affichable${json?.fetched ? ` (${json.fetched} mail(s) lu(s), ${json.skipped ?? 0} ignoré(s))` : ""}.`,
      );
      await qc.invalidateQueries({ queryKey: ["inbound-emails"] });
      await qc.invalidateQueries({ queryKey: ["inbox-recent"] });
      await qc.invalidateQueries({ queryKey: ["mail-links"] });
      await qc.invalidateQueries({ queryKey: ["clients"] });
      await qc.invalidateQueries({ queryKey: ["opportunities"] });
      if (json?.errors?.length) toast.error(json.errors[0]);
    } catch (e: any) {
      toast.error(e?.message ?? "Impossible de relever la boîte.");
    } finally {
      setPolling(false);
    }
  }

  async function sendReply() {
    const plain = replyHtml.replace(/<[^>]+>/g, "").trim();
    if (!selected || !plain) return;
    setSending(true);
    try {
      let result: {historySaved?:boolean;sentSynced?:boolean};
      const payload = {
        message: replyHtml, isHtml: true,
        attachments: attachments.map(({ filename, contentBase64, contentType }) => ({ filename, contentBase64, contentType })),
      };
      if (selected.composing) {
        result = await doCompose({ data: { ...payload, to: selected.from_email, subject: selected.subject,
          clientId: selected.client_id || null, projectId: selected.project_id || null } });
      } else result = await doReply({
        data: {
          inboundId: selected.id,
          message: replyHtml,
          isHtml: true,
          attachments: attachments.map((a) => ({
            filename: a.filename,
            contentBase64: a.contentBase64,
            contentType: a.contentType,
          })),
        },
      });
      toast.success(selected.composing ? "Email envoyé." : "Réponse envoyée.");
      if(result.historySaved===false) toast.warning("Email envoyé, mais l’historique local n’a pas été enregistré. Relevez la boîte pour le retrouver.");
      if(result.sentSynced===false) toast.warning("Email envoyé ; sa copie Infomaniak reste en attente. La prochaine relève réessaiera sans renvoyer l’email.");
      await qc.invalidateQueries({queryKey:["inbound-emails"]});
      setReplyHtml("");
      setAttachments([]);
      setSelected(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Envoi impossible.");
    } finally {
      setSending(false);
    }
  }

  async function onPickFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const next: Attachment[] = [...attachments];
    for (const f of files) {
      if (f.size > MAX_ATTACH_BYTES) {
        toast.error(`${f.name} dépasse 8 Mo`);
        continue;
      }
      const total = next.reduce((s, a) => s + a.size, 0) + f.size;
      if (total > MAX_ATTACH_BYTES * 2) {
        toast.error("Poids total des pièces jointes trop élevé.");
        break;
      }
      const contentBase64 = await readFileAsBase64(f);
      next.push({ filename: f.name, contentBase64, contentType: f.type || "application/octet-stream", size: f.size });
    }
    setAttachments(next);
  }

  function removeAttachment(i: number) {
    setAttachments((a) => a.filter((_, idx) => idx !== i));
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
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["inbound-emails"] }),
      qc.invalidateQueries({ queryKey: ["mail-links"] }),
      qc.invalidateQueries({ queryKey: ["clients"] }),
      qc.invalidateQueries({ queryKey: ["opportunities"] }),
    ]);
  }

  function newMessage() {
    setReplyHtml(""); setAttachments([]);
    setSelected({ composing: true, from_email: "", subject: "", client_id: null, project_id: null });
  }

  async function linkMail(clientId: string | null, projectId: string | null) {
    if (!selected) return;
    if (!selected.composing) {
      const { error } = await supabase.from("inbound_emails").update({ client_id: clientId, project_id: projectId }).eq("id", selected.id);
      if (error) return toast.error(error.message);
      await qc.invalidateQueries({ queryKey: ["inbound-emails"] });
    }
    setSelected((current: any) => ({ ...current, client_id: clientId, project_id: projectId }));
  }

  async function openMail(m: any) {
    setReplyHtml(""); setAttachments([]);
    setSelected(m);
    if (!m.is_read) {
      await supabase.from("inbound_emails").update({ is_read: true }).in("id", (m.thread ?? [m]).map((item: any) => item.id));
      qc.invalidateQueries({ queryKey: ["inbound-emails"] });
    }
  }
  async function archive(id: string) {
    await (supabase as any).from("inbound_emails").update({ is_archived: true }).in("id", (threads.find(thread=>thread.some(mail=>mail.id===id))??[]).map(mail=>mail.id));
    setSelected(null);
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
  }

  async function unarchive(id: string) {
    await (supabase as any).from("inbound_emails").update({ is_archived: false }).in("id", (threads.find(thread=>thread.some(mail=>mail.id===id))??[]).map(mail=>mail.id));
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
  }
  async function toggleRead(m: any) {
    await (supabase as any).from("inbound_emails").update({ is_read: !m.is_read }).in("id", (m.thread ?? [m]).map((mail: any)=>mail.id));
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
    qc.invalidateQueries({ queryKey: ["inbox-recent"] });
  }

  const threads = groupMailThreads(data);
  const selectedThread = selected && !selected.composing ? threads.find(thread=>thread.some(mail=>mail.id===selected.id)) ?? [selected] : [];
  const filteredThreads = threads.filter(thread=>!projectFilter || thread.some(mail=>mail.project_id===projectFilter));
  const matches = (thread: typeof data, mode: typeof filter) => mode==='archived' ? thread.every(mail=>mail.is_archived)
    : !thread.every(mail=>mail.is_archived) && (mode==='unread' ? thread.some(mail=>mail.direction!=='outbound' && !mail.is_read)
      : mode==='sent' ? thread.some(mail=>mail.direction==='outbound') : true);
  const visible = filteredThreads.filter(thread=>matches(thread,filter)).flatMap(thread=>{
    const latest=thread.at(-1);
    if(!latest) return [];
    const linked=thread.find(mail=>mail.client_id);
    const project=thread.find(mail=>mail.project_id);
    return [{...latest,client_id:latest.client_id??linked?.client_id??null,client:latest.client??linked?.client,
      project:latest.project??project?.project,project_id:latest.project_id??project?.project_id??null,
      is_read:thread.every(mail=>mail.direction==='outbound'||mail.is_read),is_archived:thread.every(mail=>mail.is_archived),thread}];
  });
  const counts = {
    unread:threads.filter(thread=>matches(thread,'unread')).length,
    all:threads.filter(thread=>matches(thread,'all')).length,
    sent:threads.filter(thread=>matches(thread,'sent')).length,
    archived:threads.filter(thread=>matches(thread,'archived')).length,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-border/60 bg-secondary/30 p-0.5 text-xs">
          {(["unread", "all", "sent", "archived"] as const).map((k) => (
            <Button
              variant="ghost" size="sm"
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-sm transition-colors ${
                filter === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {k === "unread" ? "Non lus" : k === "all" ? "Tous" : k === "sent" ? "Envoyés" : "Archivés"}
              <span className="ml-1.5 text-muted-foreground">{counts[k]}</span>
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={newMessage}><PenLine className="h-4 w-4 mr-1" /> Nouvel email</Button>
        <Button size="sm" variant="outline" disabled={polling} onClick={() => void poll()} className="mr-2">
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
      </div>

      <div className="max-w-sm"><Label htmlFor="project-filter">Projet</Label>
        <select id="project-filter" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
          <option value="">Tous les projets</option>
          {links.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </div>
      {visible.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <Mail className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <h3 className="font-serif text-2xl mb-2">
            {filter === "unread" ? "Aucun message non lu" : filter === "archived" ? "Aucun archivé" : "Boîte vide"}
          </h3>
          <p className="text-muted-foreground text-sm">
            {filter === "unread"
              ? "Basculez sur « Tous » pour voir les messages lus."
              : "Aucun email à afficher dans cette vue."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-w-0 gap-2">
          {visible.map((m: any) => (
            <Card key={m.id} className={`min-w-0 cursor-pointer transition-colors ${!m.is_read ? "border-accent/50" : ""}`} onClick={() => openMail(m)}>
              <CardContent className="p-4 flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {!m.is_read ? <Mail className="h-4 w-4 text-accent" /> : <MailOpen className="h-4 w-4 text-muted-foreground" />}
                    <span className={`text-sm break-all ${!m.is_read ? "font-semibold" : ""}`}>{m.direction === "outbound" ? `À ${m.to_email}` : m.from_name || m.from_email}</span>
                    {m.client && <Badge variant="secondary" className="text-xs">{m.client.name}</Badge>}
                    {m.project && <Badge variant="outline" className="text-xs">{m.project.title}</Badge>}
                    {m.thread.length > 1 && <Badge variant="secondary" className="text-xs">{m.thread.length} messages</Badge>}
                    {m.thread.some((mail: any)=>mailAttachments(mail.attachments).length>0) && <Paperclip className="size-3 text-muted-foreground"/>}
                    {m.is_archived && <Badge variant="outline" className="text-[10px]">Archivé</Badge>}
                  </div>
                  <div className="text-sm truncate">{m.subject || "(sans sujet)"}</div>
                  <div className="text-xs text-muted-foreground truncate">{m.body_text?.slice(0, 100)}</div>
                </div>
                <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2 min-w-0 sm:shrink-0">
                  <div className="text-xs text-muted-foreground">{new Date(m.received_at).toLocaleDateString("fr-FR")}</div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {linkedClientId(m) ? (
                      <Button variant="outline" size="icon" className="h-9 w-9" asChild>
                        <Link to="/clients/$id" params={{ id: linkedClientId(m) || "" }} title="Ouvrir la fiche client" aria-label={`Ouvrir la fiche client de ${m.from_name || m.from_email}`} onClick={(e) => e.stopPropagation()}>
                          <Contact className="h-4 w-4" />
                        </Link>
                      </Button>
                    ) : (
                      <Button variant="outline" size="icon" className="h-9 w-9" title="Créer une fiche client" aria-label={`Créer une fiche client pour ${m.from_name || m.from_email}`} onClick={(e) => { e.stopPropagation(); setClientTarget({...m, from_email:correspondent(m),from_name:m.direction==='outbound'?null:m.from_name}); }}>
                        <UserPlus className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="outline" size="icon" className="h-9 w-9 text-destructive" title="Supprimer et synchroniser" aria-label={`Supprimer ${m.subject || "cet email"}`} onClick={(e) => { e.stopPropagation(); setDeleteTarget(m); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm"
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleRead(m); }}
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      {m.is_read ? "Marquer non lu" : "Marquer lu"}
                    </Button>
                    {m.is_archived && (
                      <>
                        <span className="text-muted-foreground">·</span>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); unarchive(m.id); }}
                          className="text-[10px] text-muted-foreground hover:text-foreground"
                        >
                          Désarchiver
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="sm:max-w-4xl w-[calc(100vw-1.5rem)] min-w-0 max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 [&>div]:min-w-0">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl sm:text-2xl break-words pr-6">{selected.composing ? "Nouvel email" : selected.subject || "(sans sujet)"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 min-w-0">
                {selected.composing ? <div className="grid gap-3">
                  <div><Label htmlFor="mail-to">Destinataire</Label><Input id="mail-to" type="email" value={selected.from_email} onChange={(e) => setSelected({ ...selected, from_email: e.target.value })} /></div>
                  <div><Label htmlFor="mail-subject">Objet</Label><Input id="mail-subject" value={selected.subject} onChange={(e) => setSelected({ ...selected, subject: e.target.value })} /></div>
                </div> : <div className="text-sm text-muted-foreground break-words">
                  {selected.direction === "outbound" ? "À" : "De"} <span className="text-foreground">{selected.direction === "outbound" ? selected.to_email : selected.from_name || selected.from_email}</span> · {new Date(selected.received_at).toLocaleString("fr-FR")}
                </div>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><Label htmlFor="mail-client">Client</Label>
                    <select id="mail-client" value={selected.client_id || ""} onChange={(e) => void linkMail(e.target.value || null, null)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                      <option value="">Sans client</option>{links.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div><Label htmlFor="mail-project">Projet</Label>
                    <select id="mail-project" value={selected.project_id || ""} onChange={(e) => {
                      const project = links.projects.find((p) => p.id === e.target.value);
                      void linkMail(project?.client_id || selected.client_id || null, e.target.value || null);
                    }} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                      <option value="">Sans projet</option>{links.projects.filter((p) => !selected.client_id || p.client_id === selected.client_id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </div>
                </div>
                {!selected.composing && <MailThreadHistory mails={selectedThread} onDelete={setDeleteTarget}/>}
                <div className="border-t border-border/60 pt-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label className="text-xs uppercase tracking-widest text-muted-foreground">{selected.composing ? "Message" : "Répondre"}</Label>
                    {templates.length > 0 && (
                      <select
                        onChange={(e) => { applyTemplate(e.target.value); e.currentTarget.value = ""; }}
                        defaultValue=""
                        className="text-xs h-7 rounded-md border border-input bg-transparent px-2"
                      >
                        <option value="">Insérer un modèle…</option>
                        {templates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}{t.category ? ` · ${t.category}` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <RichTextEditor
                    value={replyHtml}
                    onChange={setReplyHtml}
                    placeholder={`Bonjour ${selected.from_name || ""},`}
                    minHeight={160}
                  />
                  {attachments.length > 0 && (
                    <ul className="flex flex-wrap gap-2 pt-1">
                      {attachments.map((a, i) => (
                        <li
                          key={i}
                          className="inline-flex items-center gap-2 rounded-md border border-border/60 bg-secondary/40 px-2 py-1 text-xs"
                        >
                          <Paperclip className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span className="truncate max-w-[160px]">{a.filename}</span>
                          <span className="text-muted-foreground">
                            {(a.size / 1024).toFixed(0)} Ko
                          </span>
                          <button
                            type="button"
                            onClick={() => removeAttachment(i)}
                            className="text-muted-foreground hover:text-foreground"
                            aria-label="Retirer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <input
                    type="file"
                    multiple
                    id="mail-attachments"
                    className="sr-only"
                    aria-label="Joindre des fichiers"
                    onChange={onPickFiles}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    {!selected.composing && <Button variant="outline" size="sm" onClick={() => archive(selected.id)}>
                      <Archive className="h-4 w-4 mr-1" /> Archiver
                    </Button>}
                    {!selected.composing && <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDeleteTarget(selected)}>
                      <Trash2 className="h-4 w-4 mr-1" /> Supprimer
                    </Button>}
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                    >
                      <label htmlFor="mail-attachments" className="cursor-pointer"><Paperclip className="h-4 w-4 mr-1" /> Joindre un fichier</label>
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    disabled={sending || !replyHtml.replace(/<[^>]+>/g, "").trim() || (selected.composing && (!selected.from_email || !selected.subject.trim()))}
                    onClick={sendReply}
                    className="bg-accent hover:bg-accent/90 text-accent-foreground"
                  >
                    {sending ? "Envoi…" : "Envoyer"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!clientTarget} onOpenChange={(open) => { if (!open && !creatingClient) setClientTarget(null); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-md">
          <DialogHeader><DialogTitle>Créer une fiche client</DialogTitle></DialogHeader>
          {clientTarget && <form onSubmit={createClientFromMail} className="space-y-4">
            <div><Label htmlFor="mail-client-name">Nom</Label><Input id="mail-client-name" name="name" defaultValue={clientTarget.from_name || clientTarget.from_email} required readOnly={creatingClient || !!clientTarget.createdClientId} /></div>
            <div><Label htmlFor="mail-client-email">Email principal</Label><Input id="mail-client-email" name="email" type="email" defaultValue={clientTarget.from_email} required readOnly={creatingClient || !!clientTarget.createdClientId} /></div>
            <div><Label htmlFor="mail-client-sector">Secteur</Label><Input id="mail-client-sector" name="sector" readOnly={creatingClient || !!clientTarget.createdClientId} /></div>
            <Button type="submit" className="w-full" disabled={creatingClient}><UserPlus className="h-4 w-4 mr-2" />{creatingClient ? "Enregistrement…" : "Créer et lier à cet email"}</Button>
          </form>}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}>
        <AlertDialogContent className="w-[calc(100vw-1.5rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet email ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {deleteTarget?.subject || "Sans objet"} » sera déplacé dans la corbeille de votre boîte Infomaniak et retiré de l’app. Vous pourrez le retrouver dans la corbeille de votre messagerie principale.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
              <Trash2 className="h-4 w-4 mr-1" /> {deleting ? "Synchronisation…" : "Déplacer dans la corbeille"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}