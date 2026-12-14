import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type InvoiceToDelete = {
  id: string;
  number: string;
  kind: string;
  status: string;
  pdf_path?: string | null;
};

export function DeleteInvoiceButton({
  invoice,
  compact = false,
  onDeleted,
}: {
  invoice: InvoiceToDelete;
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const qc = useQueryClient();
  const label = invoice.kind === "quote" ? "devis" : "facture";
  const documentLabel = invoice.kind === "quote" ? "Devis" : "Facture";
  const alreadyIssued = invoice.kind !== "quote" && ["sent", "viewed", "paid", "overdue"].includes(invoice.status);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    try {
      const { data: current, error: readError } = await supabase
        .from("invoices")
        .select("pdf_path")
        .eq("id", invoice.id)
        .maybeSingle();
      if (readError) throw readError;
      if (!current) throw new Error("Ce document est introuvable ou a déjà été supprimé.");

      const { data, error } = await supabase
        .from("invoices")
        .delete()
        .eq("id", invoice.id)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Suppression non autorisée ou document déjà supprimé.");

      const pdfPath = current.pdf_path ?? invoice.pdf_path;
      const { error: storageError } = pdfPath
        ? await supabase.storage.from("resources").remove([pdfPath])
        : { error: null };

      setOpen(false);
      onDeleted?.();
      await qc.invalidateQueries();
      if (storageError) {
        toast.warning(`${documentLabel} supprimé${invoice.kind === "quote" ? "" : "e"}, mais le PDF associé n'a pas pu être effacé.`);
      } else {
        toast.success(`${documentLabel} ${invoice.number} supprimé${invoice.kind === "quote" ? "" : "e"}.`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Impossible de supprimer ce ${label}.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Button
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "sm"}
        className="text-destructive shrink-0"
        title={`Supprimer ce ${label}`}
        aria-label={`Supprimer ${documentLabel.toLowerCase()} ${invoice.number}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <Trash2 className="h-4 w-4" />
        {!compact && <span>Supprimer</span>}
      </Button>
      <AlertDialog open={open} onOpenChange={(value) => { if (!deleting) setOpen(value); }}>
        <AlertDialogContent
          className="w-[calc(100vw-1.5rem)] sm:max-w-lg"
          onClick={(event) => event.stopPropagation()}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {invoice.kind === "quote" ? "le" : "la"} {label} {invoice.number} ?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <span className="block">
                Le document, ses lignes et son PDF importé seront définitivement supprimés. Le client, le projet, les tâches et le temps de travail seront conservés. Cette action est irréversible.
              </span>
              {alreadyIssued && (
                <span className="block font-medium text-destructive">
                  Cette facture a déjà été envoyée ou encaissée : vérifiez vos obligations comptables avant de confirmer. Un avoir peut être préférable.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
              <Trash2 className="h-4 w-4" />
              {deleting ? "Suppression…" : "Confirmer la suppression"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
