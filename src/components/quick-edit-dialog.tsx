import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Pencil } from "lucide-react";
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
const INVOICE_STATUS_LABEL: Record<string, string> = {
  draft: "Brouillon",
  to_send: "À envoyer",
  sent: "Envoyé",
  pending: "En attente",
  accepted: "Validé",
  refused: "Refusé",
  viewed: "Vu",
  paid: "Payé",
  overdue: "Retard",
};
const QUOTE_STATUSES = ["draft", "to_send", "sent", "pending", "accepted", "refused"];
const INVOICE_STATUSES = ["draft", "to_send", "sent", "viewed", "paid", "overdue"];
const PROJECT_STATUSES: [string, string][] = [
  ["lead", "Prospect"],
  ["in_progress", "En cours"],
  ["review", "En revue"],
  ["delivered", "Livré"],
  ["published", "Publié"],
  ["archived", "Archivé"],
];
const OPP_STAGES: [string, string][] = [
  ["lead", "Lead"],
  ["qualified", "Qualifié"],
  ["proposal", "Proposition"],
  ["negotiation", "Négociation"],
  ["won", "Gagné"],
  ["lost", "Perdu"],
];

type Field =
  | { name: string; label: string; type: "text" | "number" | "date" | "datetime-local" }
  | { name: string; label: string; type: "select"; options: [string, string][] };

function toDateInput(v: any) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
function toDateTimeInput(v: any) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTime() - d.getTimezoneOffset() * 60000;
  return new Date(off).toISOString().slice(0, 16);
}

const CONFIG: Record<string, { table: string; title: string; fields: (row: any) => Field[] }> = {
  task: {
    table: "tasks",
    title: "Modifier la tâche",
    fields: () => [
      { name: "title", label: "Titre", type: "text" },
      { name: "status", label: "Statut", type: "select", options: TASK_STATUSES },
      { name: "priority", label: "Priorité", type: "select", options: TASK_PRIORITIES },
      { name: "due_date", label: "Échéance", type: "datetime-local" },
    ],
  },
  invoice: {
    table: "invoices",
    title: "Modifier le document",
    fields: (row) => [
      { name: "number", label: "Numéro", type: "text" },
      {
        name: "status",
        label: "Statut",
        type: "select",
        options: (row?.kind === "quote" ? QUOTE_STATUSES : INVOICE_STATUSES).map(
          (s) => [s, INVOICE_STATUS_LABEL[s] ?? s] as [string, string],
        ),
      },
      { name: "issue_date", label: "Date d'émission", type: "date" },
      { name: "due_date", label: "Échéance", type: "date" },
    ],
  },
  project: {
    table: "projects",
    title: "Modifier le projet",
    fields: () => [
      { name: "title", label: "Titre", type: "text" },
      { name: "status", label: "Statut", type: "select", options: PROJECT_STATUSES },
      { name: "due_date", label: "Échéance", type: "date" },
      { name: "default_hourly_rate", label: "Tarif horaire (€/h)", type: "number" },
    ],
  },
  opportunity: {
    table: "opportunities",
    title: "Modifier l'opportunité",
    fields: () => [
      { name: "title", label: "Titre", type: "text" },
      { name: "stage", label: "Étape", type: "select", options: OPP_STAGES },
      { name: "amount", label: "Montant (€)", type: "number" },
      { name: "expected_close_date", label: "Clôture prévue", type: "date" },
    ],
  },
};

export type QuickEditEntity = keyof typeof CONFIG;

export function QuickEditDialog({
  entity,
  row,
  open,
  onOpenChange,
}: {
  entity: QuickEditEntity;
  row: any;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const cfg = CONFIG[entity];
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload: Record<string, any> = {};
    for (const f of cfg.fields(row)) {
      const raw = String(form.get(f.name) ?? "").trim();
      if (f.type === "number") payload[f.name] = raw === "" ? null : Number(raw);
      else if (f.type === "date" || f.type === "datetime-local")
        payload[f.name] = raw === "" ? null : new Date(raw).toISOString();
      else payload[f.name] = raw === "" ? null : raw;
    }
    if (entity === "invoice" && payload.issue_date) payload.issue_date = toDateInput(payload.issue_date);
    if (entity === "invoice" && payload.due_date) payload.due_date = toDateInput(payload.due_date);
    if (entity === "project" && payload.due_date) payload.due_date = toDateInput(payload.due_date);
    if (entity === "opportunity" && payload.expected_close_date)
      payload.expected_close_date = toDateInput(payload.expected_close_date);
    if (entity === "task" && payload.status === "done" && row.status !== "done")
      payload.completed_at = new Date().toISOString();
    if (entity === "task" && payload.status !== "done") payload.completed_at = null;

    setBusy(true);
    const { error } = await supabase.from(cfg.table as any).update(payload).eq("id", row.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Modifications enregistrées.");
    onOpenChange(false);
    qc.invalidateQueries();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="font-serif text-2xl">{cfg.title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {cfg.fields(row).map((f) => {
            const value = row?.[f.name];
            return (
              <div key={f.name}>
                <Label htmlFor={`qe-${f.name}`}>{f.label}</Label>
                {f.type === "select" ? (
                  <select
                    id={`qe-${f.name}`}
                    name={f.name}
                    defaultValue={value ?? ""}
                    className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                  >
                    {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                ) : (
                  <Input
                    id={`qe-${f.name}`}
                    name={f.name}
                    type={f.type}
                    step={f.type === "number" ? "0.01" : undefined}
                    defaultValue={
                      f.type === "date"
                        ? toDateInput(value)
                        : f.type === "datetime-local"
                          ? toDateTimeInput(value)
                          : (value ?? "")
                    }
                  />
                )}
              </div>
            );
          })}
          <Button type="submit" disabled={busy} className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Petit bouton crayon à poser sur une ligne cliquable : ouvre l'édition rapide sans quitter la page. */
export function QuickEditButton({ entity, row, label }: { entity: QuickEditEntity; row: any; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={label ?? "Édition rapide"}
        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-accent"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      {open && <QuickEditDialog entity={entity} row={row} open={open} onOpenChange={setOpen} />}
    </>
  );
}
