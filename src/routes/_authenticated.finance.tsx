import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Download, Trash2, FileText, ArrowRightCircle } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { sendInvoiceEmail, markInvoicePaid } from "@/lib/mail.functions";

const invoicesQuery = queryOptions({
  queryKey: ["invoices"],
  queryFn: async () => (await supabase.from("invoices").select("*, client:clients(name)").order("issue_date", { ascending: false })).data ?? [],
});
const expensesQuery = queryOptions({
  queryKey: ["expenses"],
  queryFn: async () => (await supabase.from("expenses").select("*").order("incurred_on", { ascending: false })).data ?? [],
});
const clientsListQuery = queryOptions({
  queryKey: ["clients-simple"],
  queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({ meta: [{ title: "Finance — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(invoicesQuery),
      context.queryClient.ensureQueryData(expensesQuery),
      context.queryClient.ensureQueryData(clientsListQuery),
    ]);
  },
  component: FinancePage,
});

const euros = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
const STATUS_LABEL: Record<string, string> = {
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
const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  to_send: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  sent: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  pending: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  accepted: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  refused: "bg-red-500/15 text-red-700 dark:text-red-400",
  viewed: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  overdue: "bg-red-500/15 text-red-700 dark:text-red-400",
};

type LineDraft = { description: string; quantity: number; unit_price: number };
const emptyLine = (): LineDraft => ({ description: "", quantity: 1, unit_price: 0 });

function FinancePage() {
  return (
    <div className="p-8 max-w-7xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Comptabilité légère</p>
      <h1 className="font-serif text-4xl mb-8">Finance</h1>
      <Suspense fallback={null}><FinanceContent /></Suspense>
    </div>
  );
}

function FinanceContent() {
  const { data: invoices } = useSuspenseQuery(invoicesQuery);
  const { data: expenses } = useSuspenseQuery(expensesQuery);

  const billed = invoices.filter((i: any) => i.kind === "invoice").reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const paid = invoices.filter((i: any) => i.status === "paid").reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const expensesTotal = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);

  return (
    <>
      <div className="grid md:grid-cols-4 gap-4 mb-8">
        <StatCard title="Facturé" value={euros(billed)} />
        <StatCard title="Encaissé" value={euros(paid)} />
        <StatCard title="Dépenses" value={euros(expensesTotal)} />
        <StatCard title="Marge estimée" value={euros(paid - expensesTotal)} accent />
      </div>
      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Devis & factures</TabsTrigger>
          <TabsTrigger value="expenses">Dépenses</TabsTrigger>
        </TabsList>
        <TabsContent value="invoices" className="mt-6"><InvoicesTab /></TabsContent>
        <TabsContent value="expenses" className="mt-6"><ExpensesTab /></TabsContent>
      </Tabs>
    </>
  );
}

function StatCard({ title, value, accent }: { title: string; value: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-accent/50 bg-accent/5" : ""}>
      <CardContent className="p-5">
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">{title}</div>
        <div className="font-serif text-3xl">{value}</div>
      </CardContent>
    </Card>
  );
}

function InvoicesTab() {
  const { data } = useSuspenseQuery(invoicesQuery);
  const { data: clients } = useSuspenseQuery(clientsListQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const doSend = useServerFn(sendInvoiceEmail);
  const doPaid = useServerFn(markInvoicePaid);

  async function sendToClient(id: string) {
    setBusy(id);
    try {
      await doSend({ data: { invoiceId: id } });
      toast.success("Email envoyé au client.");
      qc.invalidateQueries({ queryKey: ["invoices"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Envoi impossible.");
    } finally {
      setBusy(null);
    }
  }
  async function markPaid(id: string) {
    setBusy(id);
    try {
      await doPaid({ data: { invoiceId: id } });
      toast.success("Marquée payée. Équipe notifiée.");
      qc.invalidateQueries({ queryKey: ["invoices"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Action impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const total = Number(form.get("total") || 0);
    const number = `${form.get("kind") === "quote" ? "D" : "F"}-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const { error } = await supabase.from("invoices").insert({
      number,
      kind: String(form.get("kind") || "invoice"),
      client_id: String(form.get("client_id") || "") || null,
      status: "draft",
      subtotal: total,
      total,
      due_date: form.get("due_date") ? String(form.get("due_date")) : null,
    });
    if (error) return toast.error(error.message);
    toast.success("Créé.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["invoices"] });
  }

  function exportCsv() {
    const header = "number,kind,client,status,issue_date,due_date,total,currency\n";
    const rows = data.map((i: any) =>
      [i.number, i.kind, i.client?.name ?? "", i.status, i.issue_date, i.due_date ?? "", i.total, i.currency].join(","),
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `factures-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-1" /> Export Indy (CSV)</Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouveau</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Devis ou facture</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div>
                <Label>Type</Label>
                <select name="kind" defaultValue="invoice" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="quote">Devis</option>
                  <option value="invoice">Facture</option>
                  <option value="deposit">Acompte</option>
                </select>
              </div>
              <div>
                <Label>Client</Label>
                <select name="client_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Montant HT</Label><Input name="total" type="number" step="0.01" required /></div>
                <div><Label>Échéance</Label><Input name="due_date" type="date" /></div>
              </div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg text-muted-foreground">Aucune facture pour l'instant.</div>
      ) : (
        <div className="border border-border/60 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Numéro</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-left px-4 py-3">Client</th>
                <th className="text-left px-4 py-3">Statut</th>
                <th className="text-left px-4 py-3">Émission</th>
                <th className="text-right px-4 py-3">Total</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.map((i: any) => (
                <tr key={i.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3 font-mono text-xs">{i.number}</td>
                  <td className="px-4 py-3">{i.kind}</td>
                  <td className="px-4 py-3">{i.client?.name ?? "—"}</td>
                  <td className="px-4 py-3"><Badge variant="secondary">{STATUS_LABEL[i.status] ?? i.status}</Badge></td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(i.issue_date).toLocaleDateString("fr-FR")}</td>
                  <td className="px-4 py-3 text-right font-medium">{euros(Number(i.total))}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy === i.id || !i.client_id}
                      onClick={() => sendToClient(i.id)}
                    >
                      Envoyer
                    </Button>
                    {i.status !== "paid" && i.kind !== "quote" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === i.id}
                        onClick={() => markPaid(i.id)}
                      >
                        Payée
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ExpensesTab() {
  const { data } = useSuspenseQuery(expensesQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const { error } = await supabase.from("expenses").insert({
      label: String(form.get("label") ?? ""),
      amount: Number(form.get("amount") || 0),
      category: String(form.get("category") || "") || null,
      vendor: String(form.get("vendor") || "") || null,
      incurred_on: String(form.get("incurred_on") || new Date().toISOString().slice(0, 10)),
    });
    if (error) return toast.error(error.message);
    toast.success("Dépense enregistrée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["expenses"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Dépense</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouvelle dépense</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label>Libellé</Label><Input name="label" required /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Montant</Label><Input name="amount" type="number" step="0.01" required /></div>
                <div><Label>Date</Label><Input name="incurred_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></div>
              </div>
              <div><Label>Fournisseur</Label><Input name="vendor" /></div>
              <div><Label>Catégorie</Label><Input name="category" placeholder="logiciel, matériel, sous-traitance…" /></div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed rounded-lg text-muted-foreground">Aucune dépense.</div>
      ) : (
        <div className="border border-border/60 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-xs uppercase tracking-widest text-muted-foreground">
              <tr><th className="text-left px-4 py-3">Libellé</th><th className="text-left px-4 py-3">Fournisseur</th><th className="text-left px-4 py-3">Catégorie</th><th className="text-left px-4 py-3">Date</th><th className="text-right px-4 py-3">Montant</th></tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.map((e: any) => (
                <tr key={e.id}>
                  <td className="px-4 py-3">{e.label}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.vendor ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.category ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(e.incurred_on).toLocaleDateString("fr-FR")}</td>
                  <td className="px-4 py-3 text-right font-medium">{euros(Number(e.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
