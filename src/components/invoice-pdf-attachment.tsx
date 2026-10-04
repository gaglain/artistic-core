import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Upload, Trash2, ExternalLink } from "lucide-react";

const BUCKET = "resources";

export function InvoicePdfAttachment({
  invoiceId,
  initialPath,
  initialName,
}: {
  invoiceId: string;
  initialPath?: string | null;
  initialName?: string | null;
}) {
  const [path, setPath] = useState<string | null>(initialPath ?? null);
  const [name, setName] = useState<string | null>(initialName ?? null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    if (file.size > 20 * 1024 * 1024) return toast.error("Fichier trop lourd (20 Mo max).");
    setBusy(true);
    try {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const newPath = `invoices/${invoiceId}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from(BUCKET).upload(newPath, file, {
        contentType: file.type || "application/pdf",
      });
      if (error) throw error;
      const { error: e2 } = await supabase
        .from("invoices")
        .update({ pdf_path: newPath, pdf_filename: file.name })
        .eq("id", invoiceId);
      if (e2) throw e2;
      if (path) await supabase.storage.from(BUCKET).remove([path]);
      setPath(newPath);
      setName(file.name);
      toast.success("PDF importé.");
    } catch (e: any) {
      toast.error(e?.message ?? "Import impossible.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function open() {
    if (!path) return;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    if (error || !data) return toast.error("Ouverture impossible.");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove() {
    if (!path || !confirm("Retirer le PDF importé ?")) return;
    setBusy(true);
    await supabase.storage.from(BUCKET).remove([path]);
    await supabase.from("invoices").update({ pdf_path: null, pdf_filename: null }).eq("id", invoiceId);
    setPath(null);
    setName(null);
    setBusy(false);
  }

  return (
    <div className="border border-dashed border-border rounded-lg p-3 flex flex-wrap items-center gap-2">
      <FileText className="h-4 w-4 text-muted-foreground" />
      <span className="text-sm flex-1 min-w-0 truncate">
        {name ?? "Aucun PDF importé (facture d'origine, version signée…)"}
      </span>
      {path && (
        <>
          <Button size="sm" variant="outline" onClick={open}><ExternalLink className="h-3.5 w-3.5 mr-1" />Voir</Button>
          <Button size="sm" variant="ghost" onClick={remove} disabled={busy}><Trash2 className="h-3.5 w-3.5" /></Button>
        </>
      )}
      <label className="inline-flex">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        />
        <span className="inline-flex items-center h-8 px-3 rounded-md text-sm border border-input bg-background hover:bg-accent/10 cursor-pointer">
          <Upload className="h-3.5 w-3.5 mr-1" />{busy ? "Envoi…" : path ? "Remplacer" : "Importer un PDF"}
        </span>
      </label>
    </div>
  );
}
