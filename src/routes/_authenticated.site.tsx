import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Suspense, useState, useEffect } from "react";
import { toast } from "sonner";
import { Save, Plus, Trash2 } from "lucide-react";

type BlockRow = { id: string; page: string; block_key: string; data: any };

const blocksQuery = queryOptions({
  queryKey: ["content-blocks-admin"],
  queryFn: async (): Promise<BlockRow[]> => {
    const { data } = await supabase.from("content_blocks").select("*").order("page").order("block_key");
    return (data ?? []) as BlockRow[];
  },
});

export const Route = createFileRoute("/_authenticated/site")({
  head: () => ({ meta: [{ title: "Site vitrine (CMS) — Studio OS" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(blocksQuery);
  },
  component: SitePage,
});

const DEFAULTS: Array<{ page: string; block_key: string; label: string; fields: Array<{ k: string; label: string; type?: "text" | "textarea" }> }> = [
  { page: "global", block_key: "brand", label: "Marque (nom, logo, initiale)", fields: [
    { k: "name", label: "Nom du studio" },
    { k: "initial", label: "Initiale (bulle logo)" },
    { k: "logo_url", label: "URL du logo (optionnel)" },
  ]},
  { page: "global", block_key: "nav", label: "Menu principal (JSON tableau [{to,label}])", fields: [
    { k: "items_json", label: "Menu (JSON)", type: "textarea" },
  ]},
  { page: "global", block_key: "footer", label: "Pied de page", fields: [
    { k: "tagline", label: "Baseline" },
    { k: "email", label: "Email de contact" },
  ]},
  { page: "home", block_key: "hero", label: "Accueil — Hero", fields: [
    { k: "eyebrow", label: "Sur-titre" },
    { k: "title", label: "Titre principal", type: "textarea" },
    { k: "subtitle", label: "Sous-titre", type: "textarea" },
    { k: "cta_primary_label", label: "CTA primaire (texte)" },
    { k: "cta_secondary_label", label: "CTA secondaire (texte)" },
  ]},
  { page: "home", block_key: "activities", label: "Accueil — Section activités (titre)", fields: [
    { k: "title", label: "Titre" },
  ]},
  { page: "home", block_key: "cta", label: "Accueil — CTA final", fields: [
    { k: "title", label: "Titre", type: "textarea" },
    { k: "button_label", label: "Bouton" },
  ]},
];

function SitePage() {
  return (
    <div className="p-8 max-w-4xl">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-widest text-accent mb-1">Front office</p>
        <h1 className="font-serif text-4xl">Site vitrine</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Modifiez le nom, le logo, le menu, les textes et images du site public. Les changements sont visibles immédiatement.
        </p>
      </div>
      <Suspense fallback={null}><Editor /></Suspense>
    </div>
  );
}

function Editor() {
  const { data } = useSuspenseQuery(blocksQuery);
  const qc = useQueryClient();

  const rows = DEFAULTS.map((d) => {
    const existing = data.find((b) => b.page === d.page && b.block_key === d.block_key);
    return { ...d, data: existing?.data ?? {} };
  });

  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <BlockEditor key={`${r.page}.${r.block_key}`} row={r} onSaved={() => qc.invalidateQueries({ queryKey: ["content-blocks-admin"] })} />
      ))}
    </div>
  );
}

function BlockEditor({ row, onSaved }: { row: any; onSaved: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of row.fields) v[f.k] = String(row.data?.[f.k] ?? "");
    return v;
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const v: Record<string, string> = {};
    for (const f of row.fields) v[f.k] = String(row.data?.[f.k] ?? "");
    setValues(v);
  }, [row.data]);

  async function save() {
    setSaving(true);
    const payload: any = { ...values };
    const { error } = await supabase
      .from("content_blocks")
      .upsert({ page: row.page, block_key: row.block_key, data: payload }, { onConflict: "page,block_key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Enregistré");
    onSaved();
  }

  return (
    <Card>
      <CardContent className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-serif text-lg">{row.label}</div>
            <div className="text-xs text-muted-foreground">{row.page} · {row.block_key}</div>
          </div>
          <Button size="sm" onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            <Save className="h-3.5 w-3.5 mr-1" /> Enregistrer
          </Button>
        </div>
        <div className="grid gap-3">
          {row.fields.map((f: any) => (
            <div key={f.k}>
              <Label>{f.label}</Label>
              {f.type === "textarea" ? (
                <Textarea value={values[f.k]} onChange={(e) => setValues({ ...values, [f.k]: e.target.value })} rows={3} />
              ) : (
                <Input value={values[f.k]} onChange={(e) => setValues({ ...values, [f.k]: e.target.value })} />
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}