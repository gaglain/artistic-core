import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";

const TASK_STATUSES: [string, string][] = [
  ["todo", "À faire"],
  ["in_progress", "En cours"],
  ["review", "En revue"],
  ["recurring", "Récurrent / Journalier"],
  ["done", "Terminé"],
  ["archived", "Archivée"],
];
const TASK_PRIORITIES: [string, string][] = [
  ["low", "Basse"],
  ["medium", "Moyenne"],
  ["high", "Haute"],
  ["urgent", "Urgente"],
];
const OPP_STAGES: [string, string][] = [
  ["lead", "Lead"],
  ["qualified", "Qualifié"],
  ["proposal", "Proposition"],
  ["negotiation", "Négociation"],
  ["won", "Gagné"],
  ["lost", "Perdu"],
];

export type BulkEntity = "task" | "opportunity";

/** Petite case à cocher de sélection posée sur une ligne cliquable. */
export function SelectBox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 shrink-0 accent-[hsl(var(--accent))] cursor-pointer"
    />
  );
}

export function useBulkSelection() {
  const [selected, setSelected] = useState<string[]>([]);
  return {
    selected,
    isSelected: (id: string) => selected.includes(id),
    toggle: (id: string, v: boolean) =>
      setSelected((prev) => (v ? [...new Set([...prev, id])] : prev.filter((x) => x !== id))),
    clear: () => setSelected([]),
    selectAll: (ids: string[]) => setSelected(ids),
  };
}

export function BulkEditBar({
  entity,
  ids,
  onClear,
}: {
  entity: BulkEntity;
  ids: string[];
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  if (ids.length === 0) return null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload: Record<string, any> = {};

    if (entity === "task") {
      const status = String(form.get("status") ?? "");
      const priority = String(form.get("priority") ?? "");
      const due = String(form.get("due_date") ?? "");
      const clearDue = form.get("clear_due") === "on";
      if (status) {
        payload.status = status;
        payload.completed_at = status === "done" ? new Date().toISOString() : null;
      }
      if (priority) payload.priority = priority;
      if (clearDue) payload.due_date = null;
      else if (due) payload.due_date = new Date(due).toISOString();
    } else {
      const stage = String(form.get("stage") ?? "");
      const close = String(form.get("expected_close_date") ?? "");
      const clearDue = form.get("clear_due") === "on";
      if (stage) payload.stage = stage;
      if (clearDue) payload.expected_close_date = null;
      else if (close) payload.expected_close_date = close;
    }

    if (Object.keys(payload).length === 0) return toast.error("Aucun champ à modifier.");

    setBusy(true);
    const table: any = entity === "task" ? "tasks" : "opportunities";
    const fields = Object.keys(payload);

    // Snapshot des valeurs actuelles pour permettre l'annulation
    const { data: before } = await (supabase.from(table) as any)
      .select(["id", ...fields].join(","))
      .in("id", ids);

    const { error } = await (supabase.from(table) as any).update(payload).in("id", ids);
    setBusy(false);
    if (error) return toast.error(error.message);

    toast.success(`${ids.length} élément(s) mis à jour.`, {
      duration: 10000,
      action: before?.length
        ? {
            label: "Annuler",
            onClick: async () => {
              const results = await Promise.all(
                (before as any[]).map((row) => {
                  const { id, ...prev } = row;
                  return (supabase.from(table) as any).update(prev).eq("id", id);
                }),
              );
              const failed = results.find((r: any) => r.error);
              if (failed) return toast.error((failed as any).error.message);
              toast.success("Modification annulée.");
              qc.invalidateQueries();
            },
          }
        : undefined,
    });
    setOpen(false);
    onClear();
    qc.invalidateQueries();
  }

  return (
    <>
      <div className="sticky bottom-4 z-30 flex items-center justify-between gap-3 rounded-lg border border-accent/40 bg-card/95 backdrop-blur px-4 py-3 shadow-lg">
        <span className="text-sm">
          {ids.length} {entity === "task" ? "tâche(s)" : "opportunité(s)"} sélectionnée(s)
        </span>
        <div className="flex items-center gap-2">
          <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground" onClick={() => setOpen(true)}>
            <Pencil className="h-3.5 w-3.5 mr-1" /> Modifier en masse
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Annuler la sélection" onClick={onClear}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">
              Modifier {ids.length} {entity === "task" ? "tâche(s)" : "opportunité(s)"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <p className="text-xs text-muted-foreground">Les champs laissés vides ne seront pas modifiés.</p>
            {entity === "task" ? (
              <>
                <div>
                  <Label htmlFor="b-status">Statut</Label>
                  <select id="b-status" name="status" defaultValue="" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="">— Inchangé —</option>
                    {TASK_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="b-priority">Priorité</Label>
                  <select id="b-priority" name="priority" defaultValue="" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="">— Inchangée —</option>
                    {TASK_PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="b-due">Échéance</Label>
                  <Input id="b-due" name="due_date" type="datetime-local" />
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label htmlFor="b-stage">Étape</Label>
                  <select id="b-stage" name="stage" defaultValue="" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="">— Inchangée —</option>
                    {OPP_STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="b-close">Clôture prévue</Label>
                  <Input id="b-close" name="expected_close_date" type="date" />
                </div>
              </>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="clear_due" className="h-4 w-4 accent-[hsl(var(--accent))]" />
              Effacer la date
            </label>
            <Button type="submit" disabled={busy} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">
              {busy ? "Enregistrement…" : "Appliquer"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
