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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Plus, Trash2, ChevronUp, ChevronDown, Pencil, Eye, EyeOff, Upload, ExternalLink, Save, Crop } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BLOCK_LIBRARY, type Section, imageUrl } from "@/lib/site-blocks";
import { computeSeoScore, type SeoData, type BrandData } from "@/lib/seo-content";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import { RichTextEditor } from "@/components/rich-text-editor";

async function urlToFile(url: string, fallbackName = "image"): Promise<File> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("Impossible de charger l'image");
  const blob = await res.blob();
  const ext = (blob.type.split("/")[1] || "jpg").split(";")[0];
  const name = (url.split("/").pop() || `${fallbackName}.${ext}`).split("?")[0];
  return new File([blob], name.includes(".") ? name : `${name}.${ext}`, { type: blob.type || "image/jpeg" });
}

const sectionsQueryFor = (page: string) =>
  queryOptions({
    queryKey: ["page-sections", page],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("page_sections")
        .select("*")
        .eq("page", page)
        .order("position", { ascending: true });
      return (data ?? []) as Section[];
    },
  });

const BUILDER_PAGES: Array<{ page: string; label: string }> = [
  { page: "home", label: "Accueil" },
  { page: "about", label: "À propos" },
  { page: "services", label: "Services" },
  { page: "portfolio", label: "Portfolio" },
  { page: "contact", label: "Contact" },
  { page: "legal", label: "Mentions légales" },
];

type PortfolioRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  client_name: string | null;
  activity_type: string | null;
  sector: string | null;
  cover_url: string | null;
  description: string | null;
  results: string | null;
  year: number | null;
  tags: string[] | null;
  is_published: boolean;
  position: number;
};

const portfolioListQuery = queryOptions({
  queryKey: ["admin-portfolio"],
  queryFn: async () => {
    const { data } = await (supabase as any)
      .from("portfolio_projects")
      .select("id, slug, title, subtitle, client_name, activity_type, sector, cover_url, description, results, year, tags, is_published, position")
      .order("position", { ascending: true });
    return (data ?? []) as PortfolioRow[];
  },
});

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

function PortfolioManager() {
  return (
    <Suspense fallback={<div className="text-sm text-muted-foreground">Chargement…</div>}>
      <PortfolioManagerInner />
    </Suspense>
  );
}

function PortfolioManagerInner() {
  const qc = useQueryClient();
  const { data: rows } = useSuspenseQuery(portfolioListQuery);
  const [editing, setEditing] = useState<PortfolioRow | null>(null);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["admin-portfolio"] });
    await qc.invalidateQueries({ queryKey: ["portfolio"] });
  }

  async function create() {
    const maxPos = rows.reduce((m, r) => Math.max(m, r.position ?? 0), -1);
    const baseSlug = `projet-${Date.now()}`;
    const { data, error } = await (supabase as any)
      .from("portfolio_projects")
      .insert({ slug: baseSlug, title: "Nouveau projet", position: maxPos + 1, is_published: false })
      .select()
      .single();
    if (error) return toast.error(error.message);
    await refresh();
    setEditing(data as PortfolioRow);
  }

  async function toggle(r: PortfolioRow) {
    await (supabase as any).from("portfolio_projects").update({ is_published: !r.is_published }).eq("id", r.id);
    refresh();
  }

  async function remove(r: PortfolioRow) {
    if (!confirm(`Supprimer le projet "${r.title}" ?`)) return;
    await (supabase as any).from("portfolio_projects").delete().eq("id", r.id);
    toast.success("Supprimé.");
    refresh();
  }

  async function move(r: PortfolioRow, dir: -1 | 1) {
    const idx = rows.findIndex((x) => x.id === r.id);
    const neighbor = rows[idx + dir];
    if (!neighbor) return;
    await (supabase as any).from("portfolio_projects").update({ position: neighbor.position }).eq("id", r.id);
    await (supabase as any).from("portfolio_projects").update({ position: r.position }).eq("id", neighbor.id);
    refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-sm text-muted-foreground">{rows.length} projet(s)</div>
        <Button size="sm" onClick={create} className="bg-accent hover:bg-accent/90 text-accent-foreground">
          <Plus className="h-4 w-4 mr-1" /> Nouveau projet
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <h3 className="font-serif text-2xl mb-2">Aucun projet</h3>
          <p className="text-sm text-muted-foreground">Créez votre premier projet pour l'afficher sur le portfolio public.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((r, i) => (
            <Card key={r.id} className={!r.is_published ? "opacity-60" : ""}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex flex-col gap-1">
                    <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === 0} onClick={() => move(r, -1)}>
                      <ChevronUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === rows.length - 1} onClick={() => move(r, 1)}>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {r.cover_url ? (
                    <img src={r.cover_url} alt="" className="h-14 w-20 object-cover rounded border border-border/60" />
                  ) : (
                    <div className="h-14 w-20 rounded border border-dashed border-border/60 bg-muted" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-medium truncate">{r.title}</div>
                      {!r.is_published && <Badge variant="outline" className="text-xs">Brouillon</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      /{r.slug} {r.client_name ? `· ${r.client_name}` : ""} {r.year ? `· ${r.year}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button size="sm" variant="ghost" onClick={() => toggle(r)} title={r.is_published ? "Masquer" : "Publier"}>
                    {r.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(r)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {editing && (
            <PortfolioEditor
              row={editing}
              onClose={() => setEditing(null)}
              onSaved={() => { refresh(); setEditing(null); }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PortfolioEditor({ row, onClose, onSaved }: { row: PortfolioRow; onClose: () => void; onSaved: () => void }) {
  const [data, setData] = useState<PortfolioRow>(row);
  const [tagsStr, setTagsStr] = useState<string>((row.tags ?? []).join(", "));
  const [saving, setSaving] = useState(false);
  const set = (k: keyof PortfolioRow) => (v: any) => setData({ ...data, [k]: v });

  async function save() {
    if (!data.title?.trim()) return toast.error("Le titre est requis.");
    if (!data.slug?.trim()) return toast.error("Le slug est requis.");
    setSaving(true);
    const payload = {
      slug: data.slug.trim(),
      title: data.title.trim(),
      subtitle: data.subtitle,
      client_name: data.client_name,
      activity_type: data.activity_type,
      sector: data.sector,
      cover_url: data.cover_url,
      description: data.description,
      results: data.results,
      year: data.year ? Number(data.year) : null,
      tags: tagsStr.split(",").map((t) => t.trim()).filter(Boolean),
    };
    const { error } = await (supabase as any).from("portfolio_projects").update(payload).eq("id", data.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Enregistré.");
    onSaved();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl">Projet portfolio</DialogTitle>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <FieldText label="Titre" value={data.title} onChange={set("title")} />
          <div>
            <Label>Slug (URL)</Label>
            <div className="flex gap-2">
              <Input value={data.slug ?? ""} onChange={(e) => set("slug")(e.target.value)} />
              <Button variant="outline" size="sm" onClick={() => set("slug")(slugify(data.title || ""))} type="button">Auto</Button>
            </div>
          </div>
        </div>
        <FieldText label="Sous-titre" value={data.subtitle ?? ""} onChange={set("subtitle")} textarea rows={2} />
        <div className="grid md:grid-cols-3 gap-4">
          <FieldText label="Client" value={data.client_name ?? ""} onChange={set("client_name")} />
          <FieldText label="Type d'activité" value={data.activity_type ?? ""} onChange={set("activity_type")} />
          <div>
            <Label>Année</Label>
            <Input type="number" value={data.year ?? ""} onChange={(e) => set("year")(e.target.value ? Number(e.target.value) : null)} />
          </div>
        </div>
        <FieldText label="Secteur" value={data.sector ?? ""} onChange={set("sector")} />
        <FieldText label="Tags (séparés par des virgules)" value={tagsStr} onChange={setTagsStr} />

        <div>
          <Label>Image de couverture</Label>
          <div className="flex items-start gap-3">
            {data.cover_url ? (
              <img src={data.cover_url} alt="" className="h-24 w-40 object-cover rounded border border-border/60" />
            ) : (
              <div className="h-24 w-40 rounded border border-dashed border-border/60 bg-muted" />
            )}
            <div className="flex-1 space-y-2">
              <Input placeholder="URL de l'image (https://…)" value={data.cover_url ?? ""} onChange={(e) => set("cover_url")(e.target.value)} />
              <CoverUploader currentUrl={data.cover_url ?? ""} onUploaded={(url) => set("cover_url")(url)} />
            </div>
          </div>
        </div>

        <FieldText label="Description" value={data.description ?? ""} onChange={set("description")} textarea rows={6} />
        <FieldText label="Résultats obtenus" value={data.results ?? ""} onChange={set("results")} textarea rows={4} />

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

function CoverUploader({ onUploaded, currentUrl }: { onUploaded: (url: string) => void; currentUrl?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPending(file);
  }
  async function recrop() {
    if (!currentUrl) return;
    try {
      const f = await urlToFile(currentUrl, "cover");
      setPending(f);
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  }
  async function uploadBlob(blob: Blob, filename: string) {
    setBusy(true);
    try {
      const safe = filename.replace(/[^a-zA-Z0-9.\-_]+/g, "_");
      const key = `portfolio/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from("site-assets").upload(key, blob, { contentType: blob.type, upsert: false });
      if (error) throw error;
      onUploaded(`/api/public/site-image/${key}`);
      toast.success("Image téléversée.");
    } catch (err: any) {
      toast.error(err.message ?? "Erreur");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" onChange={handle} className="hidden" />
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => ref.current?.click()}>
          <Upload className="h-4 w-4 mr-1" /> {busy ? "Envoi…" : "Téléverser une image"}
        </Button>
        {currentUrl && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={recrop}>
            <Crop className="h-4 w-4 mr-1" /> Recadrer
          </Button>
        )}
      </div>
      <ImageCropDialog
        file={pending}
        open={!!pending}
        onOpenChange={(o) => { if (!o) { setPending(null); if (ref.current) ref.current.value = ""; } }}
        onConfirm={(blob, name) => { setPending(null); uploadBlob(blob, name); }}
        defaultAspect={16 / 9}
      />
    </>
  );
}

export const Route = createFileRoute("/_authenticated/site")({
  head: () => ({ meta: [{ title: "Site vitrine (CMS) — Studio OS" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(sectionsQueryFor("home"));
  },
  component: SitePage,
});

function SitePage() {
  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Front office</p>
          <h1 className="font-serif text-4xl">Site vitrine</h1>
          <p className="text-muted-foreground mt-2 text-sm max-w-2xl">
            Réglages généraux, menu, SEO et constructeur de sections pour votre site public.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href="/" target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 mr-1" /> Voir le site</a>
        </Button>
      </div>
      <Tabs defaultValue="general" className="w-full">
        <TabsList>
          <TabsTrigger value="general">Réglages</TabsTrigger>
          <TabsTrigger value="nav">Menu</TabsTrigger>
          <TabsTrigger value="seo">SEO</TabsTrigger>
          <TabsTrigger value="sections">Sections</TabsTrigger>
          <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
          <TabsTrigger value="footer">Pied de page</TabsTrigger>
        </TabsList>
        <TabsContent value="general" className="mt-6">
          <BrandSettings />
        </TabsContent>
        <TabsContent value="nav" className="mt-6">
          <NavSettings />
        </TabsContent>
        <TabsContent value="seo" className="mt-6">
          <SeoSettings />
        </TabsContent>
        <TabsContent value="sections" className="mt-6">
          <Suspense fallback={null}><Builder /></Suspense>
        </TabsContent>
        <TabsContent value="portfolio" className="mt-6">
          <PortfolioManager />
        </TabsContent>
        <TabsContent value="footer" className="mt-6">
          <FooterSettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// -- Content blocks helpers ----------------------------------------------

async function loadBlock(page: string, key: string): Promise<any> {
  const { data } = await (supabase as any)
    .from("content_blocks")
    .select("data")
    .eq("page", page)
    .eq("block_key", key)
    .maybeSingle();
  return (data?.data as any) ?? {};
}

async function saveBlock(page: string, key: string, data: any) {
  const { error } = await (supabase as any)
    .from("content_blocks")
    .upsert({ page, block_key: key, data, is_published: true, updated_at: new Date().toISOString() }, { onConflict: "page,block_key" });
  if (error) throw error;
}

// -- Réglages / Brand ----------------------------------------------------

function BrandSettings() {
  const qc = useQueryClient();
  const [data, setData] = useState<BrandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBlock("global", "brand").then((d) => { setData(d ?? {}); setLoading(false); });
  }, []);

  if (loading || !data) return <div className="text-sm text-muted-foreground">Chargement…</div>;
  const set = (k: keyof BrandData) => (v: any) => setData({ ...data, [k]: v });

  async function save() {
    setSaving(true);
    try {
      await saveBlock("global", "brand", data);
      await qc.invalidateQueries({ queryKey: ["site-content"] });
      await qc.invalidateQueries({ queryKey: ["seo", "global.brand"] });
      toast.success("Enregistré.");
    } catch (e: any) { toast.error(e.message ?? "Erreur"); }
    finally { setSaving(false); }
  }

  return (
    <Card>
      <CardContent className="p-6 space-y-4">
        <h2 className="font-serif text-2xl">Identité de marque</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <FieldText label="Nom du site / studio" value={data.name} onChange={set("name")} />
          <FieldText label="Initiale (si pas de logo)" value={data.initial} onChange={set("initial")} />
        </div>
        <ImageUploader label="Logo" path={data.logo_url} onChange={set("logo_url")} />
        <ImageUploader label="Favicon (carré, PNG 32×32 ou 64×64 recommandé)" path={data.favicon_url} onChange={set("favicon_url")} />
        <div className="flex justify-end">
          <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Save className="h-4 w-4 mr-1" /> Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// -- Menu / Navigation ---------------------------------------------------

type NavItem = { label: string; to: string };

const DEFAULT_NAV: NavItem[] = [
  { label: "Accueil", to: "/" },
  { label: "À propos", to: "/about" },
  { label: "Services", to: "/services" },
  { label: "Portfolio", to: "/portfolio" },
  { label: "Contact", to: "/contact" },
];

function NavSettings() {
  const qc = useQueryClient();
  const [items, setItems] = useState<NavItem[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBlock("global", "nav").then((d) => {
      let parsed: NavItem[] = DEFAULT_NAV;
      if (d?.items_json) {
        try {
          const arr = JSON.parse(String(d.items_json));
          if (Array.isArray(arr) && arr.length) parsed = arr;
        } catch {}
      }
      setItems(parsed);
    });
  }, []);

  if (!items) return <div className="text-sm text-muted-foreground">Chargement…</div>;

  function update(i: number, patch: Partial<NavItem>) { setItems((items ?? []).map((it, k) => k === i ? { ...it, ...patch } : it)); }
  function remove(i: number) { setItems((items ?? []).filter((_, k) => k !== i)); }
  function move(i: number, dir: -1 | 1) {
    const next = [...(items ?? [])];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  }

  async function save() {
    setSaving(true);
    try {
      await saveBlock("global", "nav", { items_json: JSON.stringify(items) });
      await qc.invalidateQueries({ queryKey: ["site-content"] });
      toast.success("Menu enregistré.");
    } catch (e: any) { toast.error(e.message ?? "Erreur"); }
    finally { setSaving(false); }
  }

  return (
    <Card>
      <CardContent className="p-6 space-y-4">
        <h2 className="font-serif text-2xl">Menu principal</h2>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-2 p-3 border border-border/60 rounded-md">
              <div className="flex flex-col gap-1">
                <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === 0} onClick={() => move(i, -1)}><ChevronUp className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-6 w-6" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ChevronDown className="h-3.5 w-3.5" /></Button>
              </div>
              <Input value={it.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="Label" className="flex-1" />
              <Input value={it.to} onChange={(e) => update(i, { to: e.target.value })} placeholder="/chemin" className="flex-1" />
              <Button size="sm" variant="ghost" onClick={() => remove(i)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          ))}
        </div>
        <div className="flex justify-between">
          <Button variant="outline" size="sm" onClick={() => setItems([...(items ?? []), { label: "Nouveau", to: "/" }])}>
            <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter un lien
          </Button>
          <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Save className="h-4 w-4 mr-1" /> Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// -- SEO (Yoast-style) ---------------------------------------------------

const SEO_PAGES: Array<{ page: string; label: string }> = [
  { page: "global", label: "Global (par défaut)" },
  { page: "home", label: "Accueil" },
  { page: "about", label: "À propos" },
  { page: "services", label: "Services" },
  { page: "portfolio", label: "Portfolio" },
  { page: "contact", label: "Contact" },
  { page: "legal", label: "Mentions légales" },
];

function SeoSettings() {
  const [active, setActive] = useState<string>("global");
  return (
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <div className="space-y-1">
        {SEO_PAGES.map((p) => (
          <button
            key={p.page}
            onClick={() => setActive(p.page)}
            className={`w-full text-left text-sm px-3 py-2 rounded-md ${active === p.page ? "bg-accent/10 text-accent" : "hover:bg-secondary/60"}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <SeoEditor key={active} page={active} />
    </div>
  );
}

function SeoEditor({ page }: { page: string }) {
  const qc = useQueryClient();
  const [data, setData] = useState<SeoData | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBlock(page, "seo").then((d) => setData((d as SeoData) ?? {}));
  }, [page]);

  if (!data) return <div className="text-sm text-muted-foreground">Chargement…</div>;
  const set = (k: keyof SeoData) => (v: any) => setData({ ...data, [k]: v });
  const { score, checks } = computeSeoScore(data);
  const scoreColor = score >= 80 ? "text-emerald-600" : score >= 50 ? "text-amber-600" : "text-red-600";

  async function save() {
    setSaving(true);
    try {
      await saveBlock(page, "seo", data);
      await qc.invalidateQueries({ queryKey: ["seo", page] });
      if (page === "global") await qc.invalidateQueries({ queryKey: ["seo", "global.seo"] });
      toast.success("SEO enregistré.");
    } catch (e: any) { toast.error(e.message ?? "Erreur"); }
    finally { setSaving(false); }
  }

  const titleLen = (data.title ?? "").length;
  const descLen = (data.description ?? "").length;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl">SEO — {SEO_PAGES.find((p) => p.page === page)?.label}</h2>
            <div className={`font-mono text-sm ${scoreColor}`}>Score : {score}/100</div>
          </div>
          <Progress value={score} className="h-2" />

          <FieldText label="Mot-clé principal" value={data.focus_keyword} onChange={set("focus_keyword")} />

          <div>
            <div className="flex justify-between items-baseline">
              <Label>Titre SEO</Label>
              <span className={`text-xs ${titleLen >= 30 && titleLen <= 60 ? "text-emerald-600" : "text-muted-foreground"}`}>{titleLen}/60</span>
            </div>
            <Input value={data.title ?? ""} onChange={(e) => set("title")(e.target.value)} placeholder="Titre affiché dans Google" />
          </div>

          <div>
            <div className="flex justify-between items-baseline">
              <Label>Meta description</Label>
              <span className={`text-xs ${descLen >= 50 && descLen <= 160 ? "text-emerald-600" : "text-muted-foreground"}`}>{descLen}/160</span>
            </div>
            <Textarea rows={3} value={data.description ?? ""} onChange={(e) => set("description")(e.target.value)} placeholder="Résumé affiché dans les résultats de recherche" />
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <FieldText label="Titre Open Graph (optionnel)" value={data.og_title} onChange={set("og_title")} />
            <FieldText label="Description OG (optionnel)" value={data.og_description} onChange={set("og_description")} />
          </div>

          <ImageUploader label="Image de partage (og:image)" path={data.og_image} onChange={set("og_image")} />

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Robots</Label>
              <select value={data.robots ?? ""} onChange={(e) => set("robots")(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="">index, follow (par défaut)</option>
                <option value="noindex">noindex</option>
                <option value="noindex, nofollow">noindex, nofollow</option>
              </select>
            </div>
            <FieldText label="URL canonique (optionnel)" value={data.canonical} onChange={set("canonical")} />
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Save className="h-4 w-4 mr-1" /> Enregistrer
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6 space-y-3">
          <h3 className="font-serif text-lg">Analyse SEO</h3>
          <ul className="space-y-2 text-sm">
            {checks.map((c, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className={c.ok ? "text-emerald-600" : "text-red-600"}>{c.ok ? "●" : "○"}</span>
                <span>
                  <span className={c.ok ? "" : "font-medium"}>{c.label}</span>
                  {c.hint && <span className="block text-xs text-muted-foreground">{c.hint}</span>}
                </span>
              </li>
            ))}
          </ul>
          <div className="pt-3 border-t border-border/60">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Aperçu Google</div>
            <div className="p-3 bg-background border border-border/60 rounded-md space-y-0.5">
              <div className="text-[13px] text-emerald-700 truncate">votre-site.com{page === "global" ? "" : `/${page === "home" ? "" : page}`}</div>
              <div className="text-[18px] text-blue-800 leading-tight truncate">{data.title || "(titre manquant)"}</div>
              <div className="text-[13px] text-muted-foreground line-clamp-2">{data.description || "(description manquante)"}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Builder() {
  const [page, setPage] = useState<string>("home");
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label className="text-xs uppercase tracking-widest text-muted-foreground">Page</Label>
        <select
          value={page}
          onChange={(e) => setPage(e.target.value)}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          {BUILDER_PAGES.map((p) => (
            <option key={p.page} value={p.page}>{p.label}</option>
          ))}
        </select>
        <div className="text-xs text-muted-foreground">
          Les sections ajoutées ici s'affichent au dessus du contenu de la page.
        </div>
      </div>
      <Suspense fallback={<div className="text-sm text-muted-foreground">Chargement…</div>}>
        <PageBuilder key={page} page={page} />
      </Suspense>
    </div>
  );
}

function PageBuilder({ page }: { page: string }) {
  const { data: sections } = useSuspenseQuery(sectionsQueryFor(page));
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Section | null>(null);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["page-sections", page] });
    await qc.invalidateQueries({ queryKey: ["public-page-sections", page] });
  }

  async function addBlock(type: string) {
    const def = BLOCK_LIBRARY.find((b) => b.type === type);
    if (!def) return;
    const maxPos = sections.reduce((m: number, s: Section) => Math.max(m, s.position), -1);
    const { data, error } = await (supabase as any)
      .from("page_sections")
      .insert({ page, position: maxPos + 1, block_type: type, data: def.defaults })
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

function FieldRich({ label, value, onChange, minHeight = 180 }: { label: string; value?: string; onChange: (html: string) => void; minHeight?: number }) {
  return (
    <div>
      <Label>{label}</Label>
      <RichTextEditor value={value ?? ""} onChange={onChange} minHeight={minHeight} />
    </div>
  );
}

function ImageUploader({ path, onChange, label = "Image" }: { path?: string; onChange: (path: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPending(file);
  }
  async function recrop() {
    if (!path) return;
    try {
      const url = imageUrl(path);
      if (!url) return;
      const f = await urlToFile(url, "image");
      setPending(f);
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  }
  async function uploadBlob(blob: Blob, filename: string) {
    setBusy(true);
    try {
      const safe = filename.replace(/[^a-zA-Z0-9.\-_]+/g, "_");
      const key = `home/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from("site-assets").upload(key, blob, { contentType: blob.type, upsert: false });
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
        {path && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={recrop} title="Recadrer l'image actuelle">
            <Crop className="h-4 w-4 mr-1" /> Recadrer
          </Button>
        )}
      </div>
      <ImageCropDialog
        file={pending}
        open={!!pending}
        onOpenChange={(o) => { if (!o) { setPending(null); if (ref.current) ref.current.value = ""; } }}
        onConfirm={(blob, name) => { setPending(null); uploadBlob(blob, name); }}
      />
    </div>
  );
}

function HeroFields({ data, setData }: any) {
  const set = (k: string) => (v: any) => setData({ ...data, [k]: v });
  return (
    <div className="space-y-3">
      <FieldText label="Sur-titre" value={data.eyebrow} onChange={set("eyebrow")} />
      <FieldText label="Titre" value={data.title} onChange={set("title")} textarea rows={2} />
      <FieldRich label="Sous-titre" value={data.subtitle} onChange={set("subtitle")} minHeight={140} />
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
      <FieldRich label="Texte" value={data.body} onChange={set("body")} minHeight={240} />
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
            <FieldRich label="Description" value={it.body} onChange={(v: any) => updateItem(i, { body: v })} minHeight={140} />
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

// -- Footer settings -----------------------------------------------------

type FooterLink = { label: string; href: string };
type FooterColumn = { title: string; links: FooterLink[] };

const DEFAULT_FOOTER_COLUMNS: FooterColumn[] = [
  { title: "Studio", links: [
    { label: "À propos", href: "/about" },
    { label: "Services", href: "/services" },
    { label: "Portfolio", href: "/portfolio" },
    { label: "Contact", href: "/contact" },
  ]},
  { title: "Légal", links: [
    { label: "Mentions légales", href: "/legal" },
    { label: "Espace client", href: "/auth" },
  ]},
];

function FooterSettings() {
  const qc = useQueryClient();
  const [tagline, setTagline] = useState<string>("");
  const [copyright, setCopyright] = useState<string>("");
  const [signature, setSignature] = useState<string>("");
  const [columns, setColumns] = useState<FooterColumn[]>([]);
  const [linkedin, setLinkedin] = useState<string>("");
  const [facebook, setFacebook] = useState<string>("");
  const [instagram, setInstagram] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBlock("global", "footer").then((d) => {
      setTagline(d?.tagline ?? "");
      setCopyright(d?.copyright ?? "");
      setSignature(d?.signature ?? "");
      setLinkedin(d?.linkedin_url ?? "");
      setFacebook(d?.facebook_url ?? "");
      setInstagram(d?.instagram_url ?? "");
      let cols: FooterColumn[] = DEFAULT_FOOTER_COLUMNS;
      if (d?.columns_json) {
        try {
          const parsed = JSON.parse(String(d.columns_json));
          if (Array.isArray(parsed)) cols = parsed;
        } catch {}
      }
      setColumns(cols);
      setLoading(false);
    });
  }, []);

  if (loading) return <div className="text-sm text-muted-foreground">Chargement…</div>;

  function updateCol(i: number, patch: Partial<FooterColumn>) {
    setColumns(columns.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  }
  function updateLink(ci: number, li: number, patch: Partial<FooterLink>) {
    const next = columns.map((c, k) => {
      if (k !== ci) return c;
      const links = c.links.map((l, m) => (m === li ? { ...l, ...patch } : l));
      return { ...c, links };
    });
    setColumns(next);
  }

  async function save() {
    setSaving(true);
    try {
      await saveBlock("global", "footer", {
        tagline,
        copyright,
        signature,
        linkedin_url: linkedin,
        facebook_url: facebook,
        instagram_url: instagram,
        columns_json: JSON.stringify(columns),
      });
      await qc.invalidateQueries({ queryKey: ["site-content"] });
      toast.success("Pied de page enregistré.");
    } catch (e: any) { toast.error(e.message ?? "Erreur"); }
    finally { setSaving(false); }
  }

  return (
    <Card>
      <CardContent className="p-6 space-y-5">
        <h2 className="font-serif text-2xl">Pied de page</h2>
        <FieldText label="Tagline / description courte" value={tagline} onChange={setTagline} textarea rows={2} />
        <div className="grid md:grid-cols-2 gap-4">
          <FieldText label="Mention copyright (ex : © 2026 Studio OS)" value={copyright} onChange={setCopyright} />
          <FieldText label="Signature à droite" value={signature} onChange={setSignature} />
        </div>

        <div className="space-y-3">
          <h3 className="font-serif text-lg">Réseaux sociaux</h3>
          <div className="grid md:grid-cols-3 gap-4">
            <FieldText label="LinkedIn (URL)" value={linkedin} onChange={setLinkedin} />
            <FieldText label="Facebook (URL)" value={facebook} onChange={setFacebook} />
            <FieldText label="Instagram (URL)" value={instagram} onChange={setInstagram} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg">Colonnes de liens</h3>
            <Button variant="outline" size="sm" onClick={() => setColumns([...columns, { title: "Nouvelle colonne", links: [] }])}>
              <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter une colonne
            </Button>
          </div>
          {columns.map((col, ci) => (
            <div key={ci} className="p-4 border border-border/60 rounded-md space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Input value={col.title} onChange={(e) => updateCol(ci, { title: e.target.value })} placeholder="Titre de colonne" className="flex-1" />
                <Button size="sm" variant="ghost" onClick={() => setColumns(columns.filter((_, k) => k !== ci))}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
              <div className="space-y-2">
                {col.links.map((l, li) => (
                  <div key={li} className="flex items-center gap-2">
                    <Input value={l.label} onChange={(e) => updateLink(ci, li, { label: e.target.value })} placeholder="Label" className="flex-1" />
                    <Input value={l.href} onChange={(e) => updateLink(ci, li, { href: e.target.value })} placeholder="/chemin ou https://" className="flex-1" />
                    <Button size="sm" variant="ghost" onClick={() => updateCol(ci, { links: col.links.filter((_, m) => m !== li) })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => updateCol(ci, { links: [...col.links, { label: "Nouveau", href: "/" }] })}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Ajouter un lien
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Save className="h-4 w-4 mr-1" /> Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}