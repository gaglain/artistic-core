import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/rich-text-editor";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Mail } from "lucide-react";

type Tpl = {
  id: string;
  name: string;
  category: string | null;
  subject: string | null;
  body_html: string;
  notes: string | null;
};

export function EmailTemplatesCard() {
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<Tpl[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Tpl>>({});
  const [saving, setSaving] = useState(false);

  async function refresh(uid: string, keepId?: string | null) {
    const { data } = await supabase
      .from("email_templates")
      .select("*")
      .eq("user_id", uid)
      .order("updated_at", { ascending: false });
    const list = (data ?? []) as Tpl[];
    setItems(list);
    const nextId = keepId && list.find((t) => t.id === keepId) ? keepId : list[0]?.id ?? null;
    setSelectedId(nextId);
    const sel = list.find((t) => t.id === nextId);
    setDraft(sel ?? {});
  }

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setLoading(false); return; }
      setUserId(auth.user.id);
      await refresh(auth.user.id);
      setLoading(false);
    })();
  }, []);

  function newDraft() {
    setSelectedId(null);
    setDraft({ name: "", category: "", subject: "", body_html: "", notes: "" });
  }

  async function save() {
    if (!userId) return;
    if (!draft.name || draft.name.trim().length === 0) {
      return toast.error("Donne un nom au modèle.");
    }
    setSaving(true);
    try {
      if (selectedId) {
        const { error } = await supabase
          .from("email_templates")
          .update({
            name: draft.name,
            category: draft.category || null,
            subject: draft.subject || null,
            body_html: draft.body_html ?? "",
            notes: draft.notes || null,
          })
          .eq("id", selectedId);
        if (error) throw error;
        toast.success("Modèle enregistré.");
        await refresh(userId, selectedId);
      } else {
        const { data, error } = await supabase
          .from("email_templates")
          .insert({
            user_id: userId,
            name: draft.name,
            category: draft.category || null,
            subject: draft.subject || null,
            body_html: draft.body_html ?? "",
            notes: draft.notes || null,
          })
          .select("id")
          .single();
        if (error) throw error;
        toast.success("Modèle créé.");
        await refresh(userId, data.id);
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!userId || !selectedId) return;
    if (!confirm("Supprimer ce modèle ?")) return;
    const { error } = await supabase.from("email_templates").delete().eq("id", selectedId);
    if (error) return toast.error(error.message);
    toast.success("Modèle supprimé.");
    await refresh(userId);
  }

  function select(id: string) {
    const t = items.find((x) => x.id === id);
    if (!t) return;
    setSelectedId(id);
    setDraft(t);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif flex items-center gap-2">
          <Mail className="h-5 w-5 text-accent" /> Modèles d'emails
        </CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          Créez vos réponses types (accusé de réception, relance, envoi de devis…). Ils sont insérables depuis l'inbox.
        </p>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <div className="grid md:grid-cols-[240px_1fr] gap-4">
            <div className="space-y-2">
              <Button size="sm" variant="outline" className="w-full" onClick={newDraft}>
                <Plus className="h-4 w-4 mr-1" /> Nouveau modèle
              </Button>
              <div className="border border-border/60 rounded-md divide-y divide-border/60 max-h-[400px] overflow-y-auto">
                {items.length === 0 ? (
                  <p className="text-xs text-muted-foreground p-3">Aucun modèle.</p>
                ) : (
                  items.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => select(t.id)}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-secondary/40 ${selectedId === t.id ? "bg-secondary/60" : ""}`}
                    >
                      <div className="font-medium truncate">{t.name}</div>
                      {t.category && <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{t.category}</div>}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Nom (interne)</Label>
                  <Input
                    value={draft.name ?? ""}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Ex. Accusé de réception"
                  />
                </div>
                <div>
                  <Label className="text-xs">Catégorie</Label>
                  <Input
                    value={draft.category ?? ""}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    placeholder="réponse, relance, devis…"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Objet</Label>
                <Input
                  value={draft.subject ?? ""}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  placeholder="Objet du mail"
                />
              </div>
              <div>
                <Label className="text-xs">Contenu</Label>
                <RichTextEditor
                  value={draft.body_html ?? ""}
                  onChange={(html) => setDraft({ ...draft, body_html: html })}
                  minHeight={220}
                  placeholder="Bonjour, ..."
                />
              </div>
              <div>
                <Label className="text-xs">Notes (privé)</Label>
                <Input
                  value={draft.notes ?? ""}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </div>
              <div className="flex justify-between">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={remove}
                  disabled={!selectedId}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Supprimer
                </Button>
                <Button
                  onClick={save}
                  disabled={saving}
                  className="bg-accent hover:bg-accent/90 text-accent-foreground"
                >
                  {saving ? "Enregistrement…" : selectedId ? "Enregistrer" : "Créer"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}