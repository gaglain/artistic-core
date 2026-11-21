import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

export function DeleteClientButton({ client, compact = false, returnToCrm = false }: {
  client: { id: string; name: string }; compact?: boolean; returnToCrm?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.from("clients").delete().eq("id", client.id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Suppression non autorisée ou fiche déjà supprimée.");
      setOpen(false);
      if (returnToCrm) await navigate({ to: "/crm" });
      await qc.invalidateQueries();
      toast.success("Fiche client supprimée.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de supprimer cette fiche client.");
    } finally { setDeleting(false); }
  }

  return <>
    <Button variant="outline" size={compact ? "icon" : "sm"} className="text-destructive shrink-0"
      title="Supprimer la fiche client" aria-label={`Supprimer la fiche client ${client.name}`}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}>
      <Trash2 className="h-4 w-4" />{!compact && <span>Supprimer la fiche client</span>}
    </Button>
    <AlertDialog open={open} onOpenChange={(value) => { if (!deleting) setOpen(value); }}>
      <AlertDialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-lg" onClick={(event) => event.stopPropagation()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer la fiche client ?</AlertDialogTitle>
          <AlertDialogDescription>
            La fiche « {client.name} », ses contacts et ses récurrences seront supprimés définitivement.
            Les devis, factures, projets, tâches, temps de travail et échanges seront conservés, mais ne seront plus liés à ce client. Cette action est irréversible.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
          <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
            <Trash2 className="h-4 w-4" />{deleting ? "Suppression…" : "Confirmer la suppression"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}