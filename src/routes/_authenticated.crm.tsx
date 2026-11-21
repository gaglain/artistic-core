import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus } from "lucide-react";
import { useState, Suspense } from "react";
import { toast } from "sonner";
import { QuickEditButton } from "@/components/quick-edit-dialog";
import { BulkEditBar, SelectBox, useBulkSelection } from "@/components/bulk-edit-bar";
import { DeleteClientButton } from "@/components/delete-client-button";

const clientsQuery = queryOptions({
  queryKey: ["clients"],
  queryFn: async () => {
    const { data } = await supabase.from("clients").select("*").order("created_at", { ascending: false });
    return data ?? [];
  },
});

const oppsQuery = queryOptions({
  queryKey: ["opportunities"],
  queryFn: async () => {
    const { data } = await supabase.from("opportunities").select("*").order("created_at", { ascending: false });
    return data ?? [];
  },
});

const quotesQuery = queryOptions({
  queryKey: ["quotes-pipeline"],
  queryFn: async () => {
    const { data } = await supabase
      .from("invoices")
      .select("id, number, status, total, currency, issue_date, client:clients(id, name)")
      .eq("kind", "quote")
      .order("issue_date", { ascending: false });
    return data ?? [];
  },
});

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({ meta: [{ title: "CRM — Studio OS" },
    { name: "description", content: "Gestion des clients, prospects et opportunités du studio." },
    { property: "og:title", content: "CRM — Studio OS" },
    { property: "og:description", content: "Suivez vos clients et opportunités commerciales." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(clientsQuery),
      context.queryClient.ensureQueryData(oppsQuery),
      context.queryClient.ensureQueryData(quotesQuery),
    ]);
  },
  component: CrmPage,
});

const STAGES = [
  { key: "lead", label: "Lead" },
  { key: "qualified", label: "Qualifié" },
  { key: "proposal", label: "Proposition" },
  { key: "negotiation", label: "Négociation" },
  { key: "won", label: "Gagné" },
  { key: "lost", label: "Perdu" },
];

// Statut de devis → étape pipeline
const QUOTE_STATUS_TO_STAGE: Record<string, string> = {
  draft: "proposal",
  to_send: "proposal",
  sent: "proposal",
  viewed: "proposal",
  pending: "negotiation",
  accepted: "won",
  refused: "lost",
};
const euros = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

function CrmPage() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">CRM</p>
          <h1 className="font-serif text-4xl">Clients & opportunités</h1>
        </div>
      </div>
      <Tabs defaultValue="clients">
        <TabsList>
          <TabsTrigger value="clients">Clients</TabsTrigger>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
        </TabsList>
        <TabsContent value="clients" className="mt-6">
          <Suspense fallback={null}><ClientsTab /></Suspense>
        </TabsContent>
        <TabsContent value="pipeline" className="mt-6">
          <Suspense fallback={null}><PipelineTab /></Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ClientsTab() {
  const { data } = useSuspenseQuery(clientsQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  async function createClient(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) return;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Math.random().toString(36).slice(2, 6);
    const { error } = await supabase.from("clients").insert({
      name,
      slug,
      primary_contact_email: String(form.get("email") ?? "") || null,
      sector: String(form.get("sector") ?? "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Client créé.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["clients"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouveau client</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouveau client</DialogTitle></DialogHeader>
            <form onSubmit={createClient} className="space-y-4">
              <div><Label htmlFor="c-name">Nom</Label><Input id="c-name" name="name" required /></div>
              <div><Label htmlFor="c-email">Email principal</Label><Input id="c-email" name="email" type="email" /></div>
              <div><Label htmlFor="c-sector">Secteur</Label><Input id="c-sector" name="sector" /></div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {data.length === 0 ? (
        <EmptyState title="Aucun client" body="Créez votre premier client pour ouvrir la timeline, les projets et la facturation." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.map((c: any) => (
            <div key={c.id} className="relative min-w-0">
            <Link to="/clients/$id" params={{ id: c.id }} className="block h-full">
              <Card className="h-full hover:border-accent/60 transition-colors">
                <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
                  <CardTitle className="font-serif text-xl">{c.name}</CardTitle>
                  <Badge variant="secondary">{c.status}</Badge>
                </div>
                {c.sector && <p className="text-xs text-muted-foreground uppercase tracking-widest">{c.sector}</p>}
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {c.primary_contact_email ?? "—"}
                </CardContent>
              </Card>
            </Link>
            <div className="absolute top-4 right-4"><DeleteClientButton client={c} compact /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PipelineTab() {
  const { data } = useSuspenseQuery(oppsQuery);
  const { data: clients } = useSuspenseQuery(clientsQuery);
  const { data: quotes } = useSuspenseQuery(quotesQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const sel = useBulkSelection();

  async function createOpp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const { error } = await supabase.from("opportunities").insert({
      title: String(form.get("title") ?? ""),
      amount: Number(form.get("amount") || 0),
      stage: String(form.get("stage") || "lead"),
      client_id: String(form.get("client_id") || "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Opportunité créée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["opportunities"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Le pipeline agrège vos opportunités et vos devis (par statut). Un devis validé apparaît dans "Gagné".
        </p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouvelle opportunité</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouvelle opportunité</DialogTitle></DialogHeader>
            <form onSubmit={createOpp} className="space-y-4">
              <div><Label htmlFor="o-title">Titre</Label><Input id="o-title" name="title" required /></div>
              <div><Label htmlFor="o-amount">Montant (€)</Label><Input id="o-amount" name="amount" type="number" step="0.01" /></div>
              <div>
                <Label htmlFor="o-stage">Étape</Label>
                <select name="stage" defaultValue="lead" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="o-client">Client</Label>
                <select name="client_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {STAGES.map((s) => {
          const opps = data.filter((o: any) => o.stage === s.key);
          const stageQuotes = quotes.filter((q: any) => QUOTE_STATUS_TO_STAGE[q.status] === s.key);
          return (
            <div key={s.key} className="bg-secondary/40 rounded-lg p-3 min-h-[300px]">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs uppercase tracking-widest text-muted-foreground">{s.label}</div>
                <div className="text-[10px] text-muted-foreground">{opps.length + stageQuotes.length}</div>
              </div>
              <div className="space-y-2">
                {opps.map((o: any) => (
                  <div key={o.id} className="p-3 bg-card rounded-md border border-border/60">
                    <div className="flex items-start justify-between gap-1">
                      <div className="flex items-start gap-2 min-w-0">
                        <SelectBox
                          checked={sel.isSelected(o.id)}
                          onChange={(v) => sel.toggle(o.id, v)}
                          label={`Sélectionner ${o.title}`}
                        />
                        <div className="text-sm font-medium min-w-0">{o.title}</div>
                      </div>
                      <QuickEditButton entity="opportunity" row={o} label={`Édition rapide de ${o.title}`} />
                    </div>
                    {o.amount ? (
                      <div className="text-xs text-accent mt-1">{euros(Number(o.amount))}</div>
                    ) : null}
                  </div>
                ))}
                {stageQuotes.map((q: any) => (
                  <div key={q.id} className="relative">
                    <Link
                      to="/finance"
                      search={{ invoice: q.id }}
                      className="block p-3 bg-card rounded-md border border-accent/40 hover:border-accent transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 pr-7">
                        <span className="text-[10px] uppercase tracking-widest text-accent">Devis</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{q.number}</span>
                      </div>
                      <div className="text-sm font-medium mt-1 truncate">
                        {q.client?.name ?? "Sans client"}
                      </div>
                      <div className="text-xs text-accent mt-1">{euros(Number(q.total))}</div>
                    </Link>
                    <div className="absolute right-1 top-1">
                      <QuickEditButton entity="invoice" row={{ ...q, kind: "quote" }} label="Édition rapide du devis" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <BulkEditBar entity="opportunity" ids={sel.selected} onClear={sel.clear} />
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-12 text-center border border-dashed border-border rounded-lg">
      <h3 className="font-serif text-2xl mb-2">{title}</h3>
      <p className="text-muted-foreground">{body}</p>
    </div>
  );
}
