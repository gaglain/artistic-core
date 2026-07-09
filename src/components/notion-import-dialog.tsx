import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, Download } from "lucide-react";
import { toast } from "sonner";
import { listNotionDatabases, importNotionDatabase } from "@/lib/notion.functions";

type Db = { id: string; title: string };

export function NotionImportDialog({ projects }: { projects: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dbs, setDbs] = useState<Db[] | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [projectId, setProjectId] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const qc = useQueryClient();
  const listFn = useServerFn(listNotionDatabases);
  const importFn = useServerFn(importNotionDatabase);

  async function loadDatabases() {
    setLoading(true);
    try {
      const res = await listFn();
      setDbs(res.databases);
      if (res.databases.length === 0) {
        toast.message("Aucune database partagée avec l'intégration Notion.", {
          description: "Dans Notion, ouvre la database → … → Connexions → ajoute l'intégration Lovable.",
        });
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Impossible de lister les databases Notion.");
    } finally {
      setLoading(false);
    }
  }

  async function runImport() {
    if (!selected) return toast.error("Sélectionne une database.");
    setImporting(true);
    try {
      const res = await importFn({ data: { databaseId: selected, projectId: projectId || null } });
      toast.success(`${res.inserted} tâche(s) importée(s) depuis Notion.`);
      qc.invalidateQueries({ queryKey: ["tasks"] });
      setOpen(false);
      setSelected("");
      setProjectId("");
    } catch (e: any) {
      toast.error(e?.message ?? "Import échoué.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && !dbs) loadDatabases();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Download className="h-4 w-4 mr-1" /> Importer depuis Notion
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Importer des tâches depuis Notion</DialogTitle>
          <DialogDescription>
            Choisis une database Notion. Le titre, statut, priorité, échéance et description sont mappés automatiquement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label>Database Notion</Label>
              <Button type="button" variant="ghost" size="sm" onClick={loadDatabases} disabled={loading} className="h-7 text-xs">
                {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : "Actualiser"}
              </Button>
            </div>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              disabled={loading || !dbs}
              className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="">{loading ? "Chargement…" : dbs ? "— Choisir —" : "—"}</option>
              {dbs?.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
            {dbs && dbs.length === 0 && (
              <p className="text-xs text-muted-foreground mt-2">
                Aucune database accessible. Partage-la avec l'intégration Lovable dans Notion (menu ⋯ → Connexions).
              </p>
            )}
          </div>

          <div>
            <Label>Rattacher à un projet (optionnel)</Label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm"
            >
              <option value="">— Aucun —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={importing}>Annuler</Button>
          <Button
            onClick={runImport}
            disabled={!selected || importing}
            className="bg-accent hover:bg-accent/90 text-accent-foreground"
          >
            {importing ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Import…</> : "Importer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}