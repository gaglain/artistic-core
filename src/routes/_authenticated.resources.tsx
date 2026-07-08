import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Upload, Download, Trash2, Share2, FileText, Filter } from "lucide-react";
import { Suspense, useRef, useState } from "react";
import { toast } from "sonner";

const CATEGORIES = ["Contrats", "Devis", "Factures", "Briefs", "Templates", "Procédures", "Ressources internes", "Livrables", "Autre"];

const documentsQuery = queryOptions({
  queryKey: ["documents"],
  queryFn: async () => {
    const { data } = await supabase
      .from("documents")
      .select("*, client:clients(name), project:projects(title)")
      .eq("is_current_version", true)
      .order("created_at", { ascending: false });
    return data ?? [];
  },
});
const clientsMiniQuery = queryOptions({
  queryKey: ["clients-mini-res"],
  queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
});
const projectsMiniQuery = queryOptions({
  queryKey: ["projects-mini-res"],
  queryFn: async () => (await supabase.from("projects").select("id,title").order("created_at", { ascending: false })).data ?? [],
});

export const Route = createFileRoute("/_authenticated/resources")({
  head: () => ({ meta: [{ title: "Ressources — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(documentsQuery),
      context.queryClient.ensureQueryData(clientsMiniQuery),
      context.queryClient.ensureQueryData(projectsMiniQuery),
    ]);
  },
  component: ResourcesPage,
});

function ResourcesPage() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-widest text-accent mb-1">Documents</p>
        <h1 className="font-serif text-4xl">Ressources</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Stockage sécurisé de vos contrats, devis, briefs et livrables. Vous pouvez partager un fichier avec le portail client.
        </p>
      </div>
      <Suspense fallback={null}><ResourcesBoard /></Suspense>
    </div>
  );
}

function formatSize(n?: number | null) {
  if (!n) return "—";
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function ResourcesBoard() {
  const { data: docs } = useSuspenseQuery(documentsQuery);
  const { data: clients } = useSuspenseQuery(clientsMiniQuery);
  const { data: projects } = useSuspenseQuery(projectsMiniQuery);
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<string>("Autre");
  const [clientId, setClientId] = useState<string>("");
  const [projectId, setProjectId] = useState<string>("");
  const [filterCat, setFilterCat] = useState<string>("");

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      const path = `${uid}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]+/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("resources").upload(path, file, {
        contentType: file.type || undefined,
        upsert: false,
      });
      if (upErr) throw upErr;
      const { error: dbErr } = await supabase.from("documents").insert({
        name: file.name,
        storage_path: path,
        mime_type: file.type || null,
        size_bytes: file.size,
        category,
        client_id: clientId || null,
        project_id: projectId || null,
        uploaded_by: uid,
      });
      if (dbErr) throw dbErr;
      toast.success("Fichier téléversé.");
      qc.invalidateQueries({ queryKey: ["documents"] });
    } catch (err: any) {
      toast.error(err.message ?? "Erreur d'upload");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function download(d: any) {
    const { data, error } = await supabase.storage.from("resources").createSignedUrl(d.storage_path, 60);
    if (error || !data) return toast.error(error?.message ?? "Erreur");
    window.open(data.signedUrl, "_blank");
  }

  async function remove(d: any) {
    if (!confirm(`Supprimer "${d.name}" ?`)) return;
    await supabase.storage.from("resources").remove([d.storage_path]);
    await supabase.from("documents").delete().eq("id", d.id);
    toast.success("Supprimé.");
    qc.invalidateQueries({ queryKey: ["documents"] });
  }

  async function toggleShare(d: any) {
    await supabase.from("documents").update({ is_shared_with_client: !d.is_shared_with_client }).eq("id", d.id);
    toast.success(!d.is_shared_with_client ? "Partagé avec le client." : "Retiré du portail client.");
    qc.invalidateQueries({ queryKey: ["documents"] });
  }

  const filtered = filterCat ? docs.filter((d: any) => d.category === filterCat) : docs;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="font-serif text-lg">Téléverser un fichier</div>
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <Label>Catégorie</Label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <Label>Client (optionnel)</Label>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="">—</option>
                {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Projet (optionnel)</Label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="">—</option>
                {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Input ref={fileRef} type="file" onChange={handleUpload} disabled={uploading} className="max-w-md" />
            <Button variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4 mr-1" /> {uploading ? "Envoi…" : "Choisir un fichier"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">Toutes catégories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">{filtered.length} fichier(s)</span>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg">
          <FileText className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
          <h3 className="font-serif text-xl">Aucun fichier</h3>
          <p className="text-sm text-muted-foreground">Téléversez votre premier document pour commencer.</p>
        </div>
      ) : (
        <div className="grid gap-2">
          {filtered.map((d: any) => (
            <Card key={d.id}>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <FileText className="h-5 w-5 text-accent shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{d.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                      {d.category && <Badge variant="secondary" className="text-xs">{d.category}</Badge>}
                      {d.client?.name && <span>· {d.client.name}</span>}
                      {d.project?.title && <span>· {d.project.title}</span>}
                      <span>· {formatSize(d.size_bytes)}</span>
                      <span>· {new Date(d.created_at).toLocaleDateString("fr-FR")}</span>
                      {d.is_shared_with_client && <Badge className="bg-accent text-accent-foreground text-xs">Partagé</Badge>}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <Button size="sm" variant="ghost" onClick={() => download(d)} title="Télécharger">
                    <Download className="h-4 w-4" />
                  </Button>
                  {d.client_id && (
                    <Button size="sm" variant="ghost" onClick={() => toggleShare(d)} title="Partager avec le client">
                      <Share2 className={`h-4 w-4 ${d.is_shared_with_client ? "text-accent" : ""}`} />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => remove(d)} title="Supprimer">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
