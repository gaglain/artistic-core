import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Trash2, ChevronUp, ChevronDown, Pencil, Eye, EyeOff, Upload, ExternalLink, Save } from "lucide-react";
import { Suspense, useRef, useState } from "react";
import { toast } from "sonner";
import { BLOCK_LIBRARY, type Section, imageUrl } from "@/lib/site-blocks";

const sectionsQuery = queryOptions({
  queryKey: ["page-sections", "home"],
  queryFn: async () => {
    const { data } = await (supabase as any)
      .from("page_sections")
      .select("*")
      .eq("page", "home")
      .order("position", { ascending: true });
    return (data ?? []) as Section[];
  },
});

export const Route = createFileRoute("/_authenticated/site")({
  head: () => ({ meta: [{ title: "Site vitrine (CMS) — Studio OS" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(sectionsQuery);
  },
  component: SitePage,
});

function SitePage() {
  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Front office</p>
          <h1 className="font-serif text-4xl">Site vitrine — Constructeur</h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-2xl">
            Ajoutez, réordonnez et éditez les sections de votre page d'accueil : hero, textes, images, grilles, appels à l'action. Les modifications sont visibles immédiatement sur le site public.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href="/" target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 mr-1" /> Voir le site</a>
        </Button>
      </div>
      <Suspense fallback={null}><Builder /></Suspense>
    </div>
  );
}

function Builder() {
  const { data: sections } = useSuspenseQuery(sectionsQuery);
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Section | null>(null);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["page-sections", "home"] });
  }

  async function addBlock(type: string) {
    const def = BLOCK_LIBRARY.find((b) => b.type === type);
    if (!def) return;
    const maxPos = sections.reduce((m, s) => Math.max(m, s.position), -1);
    const { data, error } = await (supabase as any)
      .from("page_sections")
      .insert({ page: "home", position: maxPos + 1, block_type: type, data: def.defaults })
      .select()
      .single();
    if (error) return toast.error(error.message);
    toast.success("Section ajoutée.");
    await refresh();
    setEditing(data as Section);
  }

  async function move(section: Section, dir: -1 | 1) {
    const idx = sections.findIndex((s) => s.id === section.id);
    const neighbor = sections[idx + dir];
    if (!neighbor) return;
    await (supabase as any).from("page_sections").update({ position: neighbor.position }).eq("id", section.id);
    await (supabase as any).from("page_sections").update({ position: section.position }).eq("id", neighbor.id);
    refresh();
  }

  async function togglePublished(s: Section) {
    await (supabase as any).from("page_sections").update({ is_published: !s.is_published }).eq("id", s.id);
    refresh();
  }

  async function remove(s: Section) {
    if (!confirm("Supprimer cette section ?")) return;
    await (supabase as any).from("page_sections").delete().eq("id", s.id);
    toast.success("Supprimée.");
    refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-sm text-muted-foreground">{sections.length} section(s)</div>
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Plus className="h-4 w-4 mr-1" /> Ajouter une section
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-2">
            <div className="grid gap-1">
              {BLOCK_LIBRARY.map((b) => (
                <button
                  key={b.type}
                  onClick={() => addBlock(b.type)}
                  className="text-left p-3 rounded-md hover:bg-secondary/60 transition-colors"
                >
                  <div className="font-medium text-sm">{b.label}</div>
                  <div className="text-xs text-muted-foreground">{b.description}</div>
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {sections.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <h3 className="font-serif text-2xl mb-2">Page vide</h3>
          <p className="text-sm text-muted-foreground">Ajoutez votre première section pour commencer.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sections.map((s, i) => {
            const def = BLOCK_LIBRARY.find((b) => b.type === s.block_type);
            return (
              <Card key={s.id} className={!s.is_published ? "opacity-60" : ""}>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex flex-col gap-1">
                      <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === 0} onClick={() => move(s, -1)}>
                        <ChevronUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === sections.length - 1} onClick={() => move(s, 1)}>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{def?.label ?? s.block_type}</Badge>
                        {!s.is_published && <Badge variant="outline" className="text-xs">Masqué</Badge>}
                      </div>
                      <div className="text-sm mt-1 truncate">{sectionPreview(s)}</div>
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => togglePublished(s)} title={s.is_published ? "Masquer" : "Afficher"}>
                      {s.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(s)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {editing && (
            <SectionEditor
              section={editing}
              onClose={() => setEditing(null)}
              onSaved={() => { refresh(); setEditing(null); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function sectionPreview(s: Section): string {
  const d = s.data || {};
  return d.title || d.eyebrow || d.body?.slice(0, 60) || d.caption || d.button_label || "(sans titre)";
}

function SectionEditor({ section, onClose, onSaved }: { section: Section; onClose: () => void; onSaved: () => void }) {
  const def = BLOCK_LIBRARY.find((b) => b.type === section.block_type);
  const [data, setData] = useState<any>(section.data || {});
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const { error } = await (supabase as any).from("page_sections").update({ data }).eq("id", section.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Enregistré.");
    onSaved();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl">Éditer : {def?.label}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        {section.block_type === "hero" && <HeroFields data={data} setData={setData} />}
        {section.block_type === "text" && <TextFields data={data} setData={setData} />}
        {section.block_type === "image" && <ImageFields data={data} setData={setData} />}
        {section.block_type === "features" && <FeaturesFields data={data} setData={setData} />}
        {section.block_type === "cta" && <CtaFields data={data} setData={setData} />}
        {section.block_type === "gallery" && <GalleryFields data={data} setData={setData} />}
        {section.block_type === "spacer" && (
          <div>
            <Label>Hauteur (px)</Label>
            <Input type="number" value={data.size ?? 80} onChange={(e) => setData({ ...data, size: Number(e.target.value) })} />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4 border-t border-border/60">
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Save className="h-4 w-4 mr-1" /> Enregistrer
          </Button>
        </div>
      </div>
    </>
  );
}

// -- Field editors --------------------------------------------------------

function FieldText({ label, value, onChange, textarea = false, rows = 3 }: any) {
  return (
    <div>
      <Label>{label}</Label>
      {textarea ? (
        <Textarea rows={rows} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function ImageUploader({ path, onChange, label = "Image" }: { path?: string; onChange: (path: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const key = `home/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]+/g, "_")}`;
      const { error } = await supabase.storage.from("site-assets").upload(key, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      onChange(key);
      toast.success("Image téléversée.");
    } catch (err: any) {
      toast.error(err.message ?? "Erreur");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        {path ? (
          <div className="relative">
            <img src={imageUrl(path)} alt="" className="h-16 w-24 object-cover rounded border border-border/60" />
            <button
              type="button"
              onClick={() => onChange("")}
              className="absolute -top-2 -right-2 bg-background border border-border rounded-full p-0.5"
              title="Retirer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="h-16 w-24 rounded border border-dashed border-border flex items-center justify-center text-xs text-muted-foreground">Vide</div>
        )}
        <input ref={ref} type="file" accept="image/*" onChange={handle} className="hidden" />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => ref.current?.click()}>
          <Upload className="h-4 w-4 mr-1" /> {busy ? "Envoi…" : path ? "Remplacer" : "Téléverser"}
        </Button>
      </div>
    </div>
  );
}

function HeroFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  return (
    <div className="space-y-3">
      <FieldText label="Sur-titre" value={data.eyebrow} onChange={set("eyebrow")} />
      <FieldText label="Titre" value={data.title} onChange={set("title")} textarea rows={2} />
      <FieldText label="Sous-titre" value={data.subtitle} onChange={set("subtitle")} textarea rows={3} />
      <ImageUploader path={data.image_path} onChange={set("image_path")} label="Image du hero (optionnel)" />
      <div className="grid grid-cols-2 gap-3">
        <FieldText label="CTA primaire — texte" value={data.cta_primary_label} onChange={set("cta_primary_label")} />
        <FieldText label="CTA primaire — lien" value={data.cta_primary_href} onChange={set("cta_primary_href")} />
        <FieldText label="CTA secondaire — texte" value={data.cta_secondary_label} onChange={set("cta_secondary_label")} />
        <FieldText label="CTA secondaire — lien" value={data.cta_secondary_href} onChange={set("cta_secondary_href")} />
      </div>
      <div>
        <Label>Alignement</Label>
        <select value={data.align || "left"} onChange={(e) => set("align")(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="left">Gauche</option>
          <option value="center">Centré</option>
        </select>
      </div>
    </div>
  );
}

function TextFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  return (
    <div className="space-y-3">
      <FieldText label="Titre" value={data.title} onChange={set("title")} />
      <FieldText label="Texte" value={data.body} onChange={set("body")} textarea rows={6} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Alignement</Label>
          <select value={data.align || "left"} onChange={(e) => set("align")(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
            <option value="left">Gauche</option>
            <option value="center">Centré</option>
          </select>
        </div>
        <div>
          <Label>Fond</Label>
          <select value={data.background || "transparent"} onChange={(e) => set("background")(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
            <option value="transparent">Transparent</option>
            <option value="muted">Discret</option>
            <option value="accent">Accent doux</option>
          </select>
        </div>
      </div>
    </div>
  );
}

function ImageFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  return (
    <div className="space-y-3">
      <ImageUploader path={data.image_path} onChange={set("image_path")} />
      <FieldText label="Légende (optionnel)" value={data.caption} onChange={set("caption")} />
    </div>
  );
}

function FeaturesFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  const items: any[] = data.items || [];
  function updateItem(i: number, patch: any) {
    const next = [...items];
    next[i] = { ...next[i], ...patch };
    set("items")(next);
  }
  function removeItem(i: number) {
    set("items")(items.filter((_, k) => k !== i));
  }
  return (
    <div className="space-y-3">
      <FieldText label="Titre de section" value={data.title} onChange={set("title")} />
      <div>
        <Label>Colonnes</Label>
        <select value={String(data.columns || 3)} onChange={(e) => set("columns")(Number(e.target.value))} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="2">2</option><option value="3">3</option><option value="4">4</option>
        </select>
      </div>
      <div className="space-y-3">
        {items.map((it, i) => (
          <div key={i} className="p-3 border border-border/60 rounded-md space-y-2">
            <div className="flex justify-between items-center">
              <div className="text-xs font-medium">Élément {i + 1}</div>
              <Button size="sm" variant="ghost" onClick={() => removeItem(i)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <FieldText label="Titre" value={it.title} onChange={(v: any) => updateItem(i, { title: v })} />
            <FieldText label="Description" value={it.body} onChange={(v: any) => updateItem(i, { body: v })} textarea rows={2} />
            <ImageUploader path={it.image_path} onChange={(v: string) => updateItem(i, { image_path: v })} label="Icône (optionnel)" />
          </div>
        ))}
        <Button variant="outline" size="sm" onClick={() => set("items")([...items, { title: "Nouveau", body: "" }])}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter un élément
        </Button>
      </div>
    </div>
  );
}

function CtaFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  return (
    <div className="space-y-3">
      <FieldText label="Titre" value={data.title} onChange={set("title")} textarea rows={2} />
      <div className="grid grid-cols-2 gap-3">
        <FieldText label="Bouton — texte" value={data.button_label} onChange={set("button_label")} />
        <FieldText label="Bouton — lien" value={data.button_href} onChange={set("button_href")} />
      </div>
      <div>
        <Label>Fond</Label>
        <select value={data.background || "transparent"} onChange={(e) => set("background")(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="transparent">Transparent</option>
          <option value="accent">Accent</option>
          <option value="dark">Foncé</option>
        </select>
      </div>
    </div>
  );
}

function GalleryFields({ data, setData }: any) {
  const images: any[] = data.images || [];
  const set = (v: any[]) => setData({ ...data, images: v });
  return (
    <div className="space-y-3">
      {images.map((img, i) => (
        <div key={i} className="flex items-end gap-3 p-3 border border-border/60 rounded-md">
          <ImageUploader path={img.image_path} onChange={(v: string) => { const n = [...images]; n[i] = { ...n[i], image_path: v }; set(n); }} />
          <Button size="sm" variant="ghost" onClick={() => set(images.filter((_, k) => k !== i))}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => set([...images, { image_path: "" }])}>
        <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter une image
      </Button>
    </div>
  );
}