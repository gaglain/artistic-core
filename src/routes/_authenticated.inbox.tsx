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
import { Plus, Mail, Archive, MailOpen, RefreshCw, Paperclip, X } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { replyInboundEmail } from "@/lib/mail.functions";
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
    const { data } = await (supabase as any)
      .from("inbound_emails")
      .select("*, client:clients(name)")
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
  const [replyHtml, setReplyHtml] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [filter, setFilter] = useState<"unread" | "all" | "archived">("unread");
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; body_html: string; category: string | null }>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const doReply = useServerFn(replyInboundEmail);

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
    const plain = replyHtml.replace(/<[^>]+>/g, "").trim();
    if (!selected || !plain) return;
    setSending(true);
    try {
      await doReply({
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
      toast.success("Réponse envoyée.");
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

  async function unarchive(id: string) {
    await (supabase as any).from("inbound_emails").update({ is_archived: false }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
  }
  async function toggleRead(m: any) {
    await (supabase as any).from("inbound_emails").update({ is_read: !m.is_read }).eq("id", m.id);
    qc.invalidateQueries({ queryKey: ["inbound-emails"] });
    qc.invalidateQueries({ queryKey: ["inbox-recent"] });
  }

  const visible = data.filter((m: any) =>
    filter === "archived" ? m.is_archived : !m.is_archived && (filter === "all" || !m.is_read),
  );
  const counts = {
    unread: data.filter((m: any) => !m.is_archived && !m.is_read).length,
    all: data.filter((m: any) => !m.is_archived).length,
    archived: data.filter((m: any) => m.is_archived).length,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-border/60 bg-secondary/30 p-0.5 text-xs">
          {(["unread", "all", "archived"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-sm transition-colors ${
                filter === k ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {k === "unread" ? "Non lus" : k === "all" ? "Tous" : "Archivés"}
              <span className="ml-1.5 text-muted-foreground">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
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
        <div className="grid gap-2">
          {visible.map((m: any) => (
            <Card key={m.id} className={`cursor-pointer transition-colors ${!m.is_read ? "border-accent/50" : ""}`} onClick={() => openMail(m)}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    {!m.is_read ? <Mail className="h-4 w-4 text-accent" /> : <MailOpen className="h-4 w-4 text-muted-foreground" />}
                    <span className={`text-sm ${!m.is_read ? "font-semibold" : ""}`}>{m.from_name || m.from_email}</span>
                    {m.client && <Badge variant="secondary" className="text-xs">{m.client.name}</Badge>}
                    {m.is_archived && <Badge variant="outline" className="text-[10px]">Archivé</Badge>}
                  </div>
                  <div className="text-sm truncate">{m.subject || "(sans sujet)"}</div>
                  <div className="text-xs text-muted-foreground truncate">{m.body_text?.slice(0, 100)}</div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <div className="text-xs text-muted-foreground">{new Date(m.received_at).toLocaleDateString("fr-FR")}</div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleRead(m); }}
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      {m.is_read ? "Marquer non lu" : "Marquer lu"}
                    </button>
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
        <DialogContent className="max-w-2xl w-[calc(100vw-1.5rem)] max-h-[92vh] overflow-y-auto p-4 sm:p-6">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-xl sm:text-2xl break-words pr-6">{selected.subject || "(sans sujet)"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground break-words">
                  De <span className="text-foreground">{selected.from_name || selected.from_email}</span> · {new Date(selected.received_at).toLocaleString("fr-FR")}
                </div>
                <div className="whitespace-pre-wrap break-words text-sm border-t border-border/60 pt-4 max-h-[40vh] overflow-y-auto">
                  {selected.body_text || "(aucun contenu texte)"}
                </div>
                <div className="border-t border-border/60 pt-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label className="text-xs uppercase tracking-widest text-muted-foreground">Répondre</Label>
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
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={onPickFiles}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => archive(selected.id)}>
                      <Archive className="h-4 w-4 mr-1" /> Archiver
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip className="h-4 w-4 mr-1" /> Pièce jointe
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    disabled={sending || !replyHtml.replace(/<[^>]+>/g, "").trim()}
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
    </div>
  );
}