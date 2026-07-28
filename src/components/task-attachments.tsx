import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Paperclip, Download, Trash2, FileText, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Doc = {
  id: string;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
};

const MAX_BYTES = 20 * 1024 * 1024;

function formatSize(n?: number | null) {
  if (!n) return "—";
  const kb = n / 1024;
  return kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

const isImage = (m?: string | null) => !!m && m.startsWith("image/");
const isPdf = (m?: string | null) => m === "application/pdf";

export function TaskAttachments({ taskId }: { taskId: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ doc: Doc; url: string } | null>(null);

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["task-documents", taskId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, name, storage_path, mime_type, size_bytes")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as Doc[];
    },
  });

  // Miniatures des images (URLs signées)
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    const images = docs.filter((d) => isImage(d.mime_type));
    if (images.length === 0) return;
    (async () => {
      const { data } = await supabase.storage
        .from("resources")
        .createSignedUrls(images.map((d) => d.storage_path), 3600);
      if (cancelled || !data) return;
      const map: Record<string, string> = {};
      data.forEach((r, i) => {
        if (r.signedUrl) map[images[i].id] = r.signedUrl;
      });
      setThumbs((prev) => ({ ...prev, ...map }));
    })();
    return () => {
      cancelled = true;
    };
  }, [docs]);

  async function signedUrl(d: Doc) {
    const { data, error } = await supabase.storage.from("resources").createSignedUrl(d.storage_path, 3600);
    if (error || !data) throw new Error(error?.message ?? "Lien indisponible");
    return data.signedUrl;
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      for (const file of files) {
        if (file.size > MAX_BYTES) {
          toast.error(`${file.name} dépasse 20 Mo.`);
          continue;
        }
        const safe = file.name.replace(/[^a-zA-Z0-9.\-_]+/g, "_");
        const path = `${uid}/tasks/${taskId}/${Date.now()}-${safe}`;
        const { error: upErr } = await supabase.storage
          .from("resources")
          .upload(path, file, { contentType: file.type || undefined, upsert: false });
        if (upErr) throw upErr;
        const { error: dbErr } = await supabase.from("documents").insert({
          name: file.name,
          storage_path: path,
          mime_type: file.type || null,
          size_bytes: file.size,
          category: "Tâche",
          task_id: taskId,
          uploaded_by: uid,
        });
        if (dbErr) throw dbErr;
      }
      toast.success("Pièce(s) jointe(s) ajoutée(s).");
      qc.invalidateQueries({ queryKey: ["task-documents", taskId] });
    } catch (err: any) {
      toast.error(err.message ?? "Erreur d'upload");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function openPreview(d: Doc) {
    try {
      setPreview({ doc: d, url: await signedUrl(d) });
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  async function download(d: Doc) {
    try {
      window.open(await signedUrl(d), "_blank");
    } catch (err: any) {
      toast.error(err.message);
    }
  }

  async function remove(d: Doc) {
    if (!confirm(`Supprimer "${d.name}" ?`)) return;
    await supabase.storage.from("resources").remove([d.storage_path]);
    const { error } = await supabase.from("documents").delete().eq("id", d.id);
    if (error) return toast.error(error.message);
    toast.success("Supprimé.");
    qc.invalidateQueries({ queryKey: ["task-documents", taskId] });
  }

  return (
    <div className="mt-6 border-t border-border/60 pt-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-serif text-xl flex items-center gap-2">
          <Paperclip className="h-5 w-5" /> Pièces jointes
        </h3>
        <div>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleUpload}
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          />
          <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Paperclip className="h-4 w-4 mr-1" />}
            Ajouter un fichier
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune pièce jointe. PDF, images et documents (max 20 Mo).</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {docs.map((d) => (
            <div key={d.id} className="border border-border/60 rounded-lg overflow-hidden bg-card">
              <button
                type="button"
                onClick={() => openPreview(d)}
                className="block w-full h-28 bg-secondary/40 flex items-center justify-center overflow-hidden"
              >
                {isImage(d.mime_type) && thumbs[d.id] ? (
                  <img src={thumbs[d.id]} alt={d.name} className="h-full w-full object-cover" />
                ) : (
                  <FileText className="h-8 w-8 text-muted-foreground" />
                )}
              </button>
              <div className="p-2 space-y-1">
                <div className="text-xs font-medium truncate" title={d.name}>{d.name}</div>
                <div className="text-[10px] text-muted-foreground">{formatSize(d.size_bytes)}</div>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => openPreview(d)}>
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => download(d)}>
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(d)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl truncate">{preview?.doc.name}</DialogTitle>
          </DialogHeader>
          {preview ? (
            isImage(preview.doc.mime_type) ? (
              <img src={preview.url} alt={preview.doc.name} className="max-h-[70vh] w-full object-contain" />
            ) : isPdf(preview.doc.mime_type) ? (
              <iframe src={preview.url} title={preview.doc.name} className="w-full h-[70vh] rounded-md border border-border/60" />
            ) : (
              <div className="p-8 text-center space-y-3">
                <FileText className="h-10 w-10 mx-auto text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Aperçu non disponible pour ce format.</p>
                <Button type="button" onClick={() => download(preview.doc)}>
                  <Download className="h-4 w-4 mr-1" /> Télécharger
                </Button>
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
