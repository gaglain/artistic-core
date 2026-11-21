import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, Star, ArrowLeft } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { ClientDashboard, clientDashboardQuery } from "@/components/client-dashboard";
import { DeleteClientButton } from "@/components/delete-client-button";

const clientQuery = (id: string) =>
  queryOptions({
    queryKey: ["client", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

const contactsQuery = (id: string) =>
  queryOptions({
    queryKey: ["contacts", id],
    queryFn: async () =>
      (await supabase.from("contacts").select("*").eq("client_id", id).order("is_primary", { ascending: false }).order("created_at")).data ?? [],
  });

const recurrencesQuery = (id: string) =>
  queryOptions({
    queryKey: ["recurrences", id],
    queryFn: async () =>
      (await supabase.from("client_recurrences").select("*").eq("client_id", id).order("created_at", { ascending: false })).data ?? [],
  });

export const Route = createFileRoute("/_authenticated/clients/$id")({
  head: () => ({ meta: [{ title: "Fiche client — Studio OS" },
    { name: "description", content: "Informations, contacts et suivi des projets et de la facturation d’un client." },
    { property: "og:title", content: "Fiche client — Studio OS" },
    { property: "og:description", content: "Retrouvez les informations et le suivi de votre client." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(clientQuery(params.id)),
      context.queryClient.ensureQueryData(contactsQuery(params.id)),
      context.queryClient.ensureQueryData(recurrencesQuery(params.id)),
      context.queryClient.ensureQueryData(clientDashboardQuery(params.id)),
    ]);
  },
  component: ClientDetailPage,
});

const CONTACT_ROLES = [
  { value: "general", label: "Général" },
  { value: "billing", label: "Facturation" },
  { value: "technical", label: "Technique" },
  { value: "direction", label: "Direction" },
  { value: "signatory", label: "Signataire" },
];

const FREQUENCIES = [
  { value: "monthly", label: "Mensuelle", months: 1 },
  { value: "quarterly", label: "Trimestrielle", months: 3 },
  { value: "yearly", label: "Annuelle", months: 12 },
  { value: "custom", label: "Personnalisée", months: 1 },
];

function ClientDetailPage() {
  const { id } = Route.useParams();
  return (
    <div className="p-8 max-w-6xl">
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3">
        <Link to="/crm"><ArrowLeft className="h-4 w-4 mr-1" /> CRM</Link>
      </Button>
      <Suspense fallback={null}>
        <ClientHeader id={id} />
        <Tabs defaultValue="dashboard" className="mt-8">
          <TabsList>
            <TabsTrigger value="dashboard">Tableau de bord</TabsTrigger>
            <TabsTrigger value="info">Informations</TabsTrigger>
            <TabsTrigger value="contacts">Contacts</TabsTrigger>
            <TabsTrigger value="recurrences">Récurrences</TabsTrigger>
          </TabsList>
          <TabsContent value="dashboard" className="mt-6"><ClientDashboard id={id} /></TabsContent>
          <TabsContent value="info" className="mt-6"><ClientInfoTab id={id} /></TabsContent>
          <TabsContent value="contacts" className="mt-6"><ContactsTab id={id} /></TabsContent>
          <TabsContent value="recurrences" className="mt-6"><RecurrencesTab id={id} /></TabsContent>
        </Tabs>
      </Suspense>
    </div>
  );
}

function ClientHeader({ id }: { id: string }) {
  const { data: c } = useSuspenseQuery(clientQuery(id));
  if (!c) return <p className="text-muted-foreground">Client introuvable.</p>;
  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Client</p>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-4xl break-words min-w-0">{c.name}</h1>
        <Badge variant="secondary">{c.status}</Badge>
        <DeleteClientButton client={c} returnToCrm />
      </div>
      {c.sector && <p className="text-sm text-muted-foreground mt-1">{c.sector}</p>}
    </div>
  );
}

function ClientInfoTab({ id }: { id: string }) {
  const { data: c } = useSuspenseQuery(clientQuery(id));
  const qc = useQueryClient();
  if (!c) return null;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => {
      const v = String(f.get(k) ?? "").trim();
      return v === "" ? null : v;
    };
    const patch = {
      name: String(f.get("name") ?? "").trim() || c!.name,
      legal_name: get("legal_name"),
      sector: get("sector"),
      website: get("website"),
      primary_contact_email: get("primary_contact_email"),
      primary_contact_phone: get("primary_contact_phone"),
      siret: get("siret"),
      vat_number: get("vat_number"),
      iban: get("iban"),
      bic: get("bic"),
      payment_terms_days: f.get("payment_terms_days") ? Number(f.get("payment_terms_days")) : null,
      default_hourly_rate: f.get("default_hourly_rate") ? Number(f.get("default_hourly_rate")) : null,
      uses_umbrella: f.get("uses_umbrella") === "on",
      umbrella_fee_percent: f.get("umbrella_fee_percent") ? Number(f.get("umbrella_fee_percent")) : 0,
      billing_address_line1: get("billing_address_line1"),
      billing_address_line2: get("billing_address_line2"),
      billing_postal_code: get("billing_postal_code"),
      billing_city: get("billing_city"),
      billing_country: get("billing_country"),
      shipping_address_line1: get("shipping_address_line1"),
      shipping_address_line2: get("shipping_address_line2"),
      shipping_postal_code: get("shipping_postal_code"),
      shipping_city: get("shipping_city"),
      shipping_country: get("shipping_country"),
      notes: get("notes"),
    };
    const { error } = await supabase.from("clients").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Fiche client mise à jour.");
    qc.invalidateQueries({ queryKey: ["client", id] });
    qc.invalidateQueries({ queryKey: ["clients"] });
  }

  function copyBillingToShipping(form: HTMLFormElement) {
    const fields = ["address_line1", "address_line2", "postal_code", "city", "country"];
    for (const f of fields) {
      const src = form.elements.namedItem(`billing_${f}`) as HTMLInputElement | null;
      const dst = form.elements.namedItem(`shipping_${f}`) as HTMLInputElement | null;
      if (src && dst) dst.value = src.value;
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="font-serif">Identité</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4">
          <Field label="Nom d'usage" name="name" defaultValue={c.name ?? ""} required />
          <Field label="Raison sociale" name="legal_name" defaultValue={c.legal_name ?? ""} />
          <Field label="Secteur" name="sector" defaultValue={c.sector ?? ""} />
          <Field label="Site web" name="website" defaultValue={c.website ?? ""} placeholder="https://…" />
          <Field label="Email principal" name="primary_contact_email" type="email" defaultValue={c.primary_contact_email ?? ""} />
          <Field label="Téléphone principal" name="primary_contact_phone" defaultValue={c.primary_contact_phone ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="font-serif">Informations légales & bancaires</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4">
          <Field label="SIRET" name="siret" defaultValue={c.siret ?? ""} />
          <Field label="N° TVA intra-communautaire" name="vat_number" defaultValue={c.vat_number ?? ""} />
          <Field label="IBAN" name="iban" defaultValue={c.iban ?? ""} />
          <Field label="BIC" name="bic" defaultValue={c.bic ?? ""} />
          <Field label="Délai de paiement (jours)" name="payment_terms_days" type="number" defaultValue={String(c.payment_terms_days ?? 30)} />
          <Field label="Tarif horaire de base (€/h)" name="default_hourly_rate" type="number" defaultValue={c.default_hourly_rate != null ? String(c.default_hourly_rate) : ""} />
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input type="checkbox" name="uses_umbrella" defaultChecked={!!c.uses_umbrella} className="h-4 w-4 rounded border-input" />
            Ce client passe par un portage salarial
          </label>
          <Field label="Frais de portage salarial (%)" name="umbrella_fee_percent" type="number" defaultValue={c.umbrella_fee_percent != null ? String(c.umbrella_fee_percent) : "0"} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="font-serif">Adresse de facturation</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4">
          <Field label="Adresse" name="billing_address_line1" defaultValue={c.billing_address_line1 ?? ""} className="md:col-span-2" />
          <Field label="Complément" name="billing_address_line2" defaultValue={c.billing_address_line2 ?? ""} className="md:col-span-2" />
          <Field label="Code postal" name="billing_postal_code" defaultValue={c.billing_postal_code ?? ""} />
          <Field label="Ville" name="billing_city" defaultValue={c.billing_city ?? ""} />
          <Field label="Pays" name="billing_country" defaultValue={c.billing_country ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="font-serif">Adresse de livraison</CardTitle>
          <Button type="button" variant="ghost" size="sm" onClick={(e) => copyBillingToShipping(e.currentTarget.closest("form")!)}>
            Copier depuis facturation
          </Button>
        </CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4">
          <Field label="Adresse" name="shipping_address_line1" defaultValue={c.shipping_address_line1 ?? ""} className="md:col-span-2" />
          <Field label="Complément" name="shipping_address_line2" defaultValue={c.shipping_address_line2 ?? ""} className="md:col-span-2" />
          <Field label="Code postal" name="shipping_postal_code" defaultValue={c.shipping_postal_code ?? ""} />
          <Field label="Ville" name="shipping_city" defaultValue={c.shipping_city ?? ""} />
          <Field label="Pays" name="shipping_country" defaultValue={c.shipping_country ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="font-serif">Notes internes</CardTitle></CardHeader>
        <CardContent>
          <Textarea name="notes" defaultValue={c.notes ?? ""} rows={4} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
      </div>
    </form>
  );
}

function Field({
  label,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; className?: string }) {
  return (
    <div className={className}>
      <Label htmlFor={props.name}>{label}</Label>
      <Input id={props.name} {...props} />
    </div>
  );
}

function ContactsTab({ id }: { id: string }) {
  const { data } = useSuspenseQuery(contactsQuery(id));
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  function openNew() { setEditing(null); setOpen(true); }
  function openEdit(c: any) { setEditing(c); setOpen(true); }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const payload: any = {
      client_id: id,
      full_name: String(f.get("full_name") ?? "").trim(),
      role_title: String(f.get("role_title") ?? "") || null,
      contact_role: String(f.get("contact_role") ?? "general"),
      email: String(f.get("email") ?? "") || null,
      phone: String(f.get("phone") ?? "") || null,
      is_primary: f.get("is_primary") === "on",
      notes: String(f.get("notes") ?? "") || null,
    };
    if (!payload.full_name) return toast.error("Nom requis");

    if (payload.is_primary) {
      await supabase.from("contacts").update({ is_primary: false }).eq("client_id", id);
    }
    const { error } = editing
      ? await supabase.from("contacts").update(payload).eq("id", editing.id)
      : await supabase.from("contacts").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Contact mis à jour." : "Contact ajouté.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["contacts", id] });
  }

  async function remove(cid: string) {
    if (!confirm("Supprimer ce contact ?")) return;
    const { error } = await supabase.from("contacts").delete().eq("id", cid);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["contacts", id] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openNew} className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Plus className="h-4 w-4 mr-1" /> Ajouter un contact
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">{editing ? "Modifier le contact" : "Nouveau contact"}</DialogTitle></DialogHeader>
            <form onSubmit={submit} className="space-y-4">
              <Field label="Nom complet" name="full_name" defaultValue={editing?.full_name ?? ""} required />
              <Field label="Fonction (intitulé)" name="role_title" defaultValue={editing?.role_title ?? ""} />
              <div>
                <Label htmlFor="contact_role">Rôle</Label>
                <select id="contact_role" name="contact_role" defaultValue={editing?.contact_role ?? "general"} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  {CONTACT_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <Field label="Email" name="email" type="email" defaultValue={editing?.email ?? ""} />
              <Field label="Téléphone" name="phone" defaultValue={editing?.phone ?? ""} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="is_primary" defaultChecked={editing?.is_primary} /> Contact principal
              </label>
              <div><Label htmlFor="notes">Notes</Label><Textarea id="notes" name="notes" defaultValue={editing?.notes ?? ""} rows={3} /></div>
              <DialogFooter>
                <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">{editing ? "Enregistrer" : "Ajouter"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-lg">
          <p className="text-muted-foreground">Aucun contact enregistré.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {data.map((c: any) => {
            const roleLabel = CONTACT_ROLES.find((r) => r.value === c.contact_role)?.label ?? "Général";
            return (
              <Card key={c.id} className="cursor-pointer hover:border-accent/60 transition-colors" onClick={() => openEdit(c)}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="font-serif text-xl">{c.full_name}</CardTitle>
                        {c.is_primary && <Star className="h-4 w-4 text-accent fill-accent" />}
                      </div>
                      {c.role_title && <p className="text-xs text-muted-foreground mt-1">{c.role_title}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{roleLabel}</Badge>
                      <Button type="button" variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); remove(c.id); }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="text-sm space-y-1 text-muted-foreground">
                  {c.email && <div>{c.email}</div>}
                  {c.phone && <div>{c.phone}</div>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function computeNextRun(startDate: string, intervalMonths: number, from: Date = new Date()): string {
  const start = new Date(startDate);
  if (start > from) return startDate;
  const next = new Date(start);
  while (next <= from) next.setMonth(next.getMonth() + intervalMonths);
  return next.toISOString().slice(0, 10);
}

function RecurrencesTab({ id }: { id: string }) {
  const { data } = useSuspenseQuery(recurrencesQuery(id));
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);

  function openNew() { setEditing(null); setOpen(true); }
  function openEdit(r: any) { setEditing(r); setOpen(true); }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const frequency = String(f.get("frequency") ?? "monthly");
    const preset = FREQUENCIES.find((x) => x.value === frequency);
    const intervalMonths = frequency === "custom"
      ? Math.max(1, Number(f.get("interval_months") || 1))
      : (preset?.months ?? 1);
    const startDate = String(f.get("start_date") ?? new Date().toISOString().slice(0, 10));
    const payload: any = {
      client_id: id,
      label: String(f.get("label") ?? "").trim(),
      description: String(f.get("description") ?? "") || null,
      amount: f.get("amount") ? Number(f.get("amount")) : null,
      currency: String(f.get("currency") ?? "EUR"),
      frequency,
      interval_months: intervalMonths,
      start_date: startDate,
      end_date: f.get("end_date") ? String(f.get("end_date")) : null,
      next_run_date: computeNextRun(startDate, intervalMonths),
      auto_invoice: f.get("auto_invoice") === "on",
      active: f.get("active") !== "off",
      notes: String(f.get("notes") ?? "") || null,
    };
    if (!payload.label) return toast.error("Libellé requis");

    const { error } = editing
      ? await supabase.from("client_recurrences").update(payload).eq("id", editing.id)
      : await supabase.from("client_recurrences").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Récurrence mise à jour." : "Récurrence créée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["recurrences", id] });
  }

  async function toggleActive(r: any) {
    await supabase.from("client_recurrences").update({ active: !r.active }).eq("id", r.id);
    qc.invalidateQueries({ queryKey: ["recurrences", id] });
  }

  async function remove(rid: string) {
    if (!confirm("Supprimer cette récurrence ?")) return;
    const { error } = await supabase.from("client_recurrences").delete().eq("id", rid);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["recurrences", id] });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Contrats récurrents : abonnements, retainers, maintenances…</p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openNew} className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Plus className="h-4 w-4 mr-1" /> Nouvelle récurrence
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle className="font-serif text-2xl">{editing ? "Modifier la récurrence" : "Nouvelle récurrence"}</DialogTitle></DialogHeader>
            <form onSubmit={submit} className="space-y-4">
              <Field label="Libellé" name="label" defaultValue={editing?.label ?? ""} required placeholder="Ex : Community management mensuel" />
              <div><Label htmlFor="description">Description</Label><Textarea id="description" name="description" defaultValue={editing?.description ?? ""} rows={2} /></div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Montant" name="amount" type="number" step="0.01" defaultValue={editing?.amount ?? ""} />
                <div>
                  <Label htmlFor="currency">Devise</Label>
                  <select id="currency" name="currency" defaultValue={editing?.currency ?? "EUR"} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                    <option value="CHF">CHF</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="frequency">Fréquence</Label>
                  <select id="frequency" name="frequency" defaultValue={editing?.frequency ?? "monthly"} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <Field label="Intervalle (mois, si personnalisé)" name="interval_months" type="number" min={1} defaultValue={String(editing?.interval_months ?? 1)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Début" name="start_date" type="date" defaultValue={editing?.start_date ?? new Date().toISOString().slice(0, 10)} required />
                <Field label="Fin (optionnelle)" name="end_date" type="date" defaultValue={editing?.end_date ?? ""} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="auto_invoice" defaultChecked={editing?.auto_invoice} /> Générer automatiquement une facture à chaque échéance
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={editing ? editing.active : true} /> Récurrence active
              </label>
              <div><Label htmlFor="notes">Notes</Label><Textarea id="notes" name="notes" defaultValue={editing?.notes ?? ""} rows={2} /></div>
              <DialogFooter>
                <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">{editing ? "Enregistrer" : "Créer"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {data.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-lg">
          <p className="text-muted-foreground">Aucune récurrence configurée.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((r: any) => {
            const freq = FREQUENCIES.find((f) => f.value === r.frequency)?.label ?? r.frequency;
            return (
              <Card key={r.id} className={r.active ? "" : "opacity-60"}>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div className="cursor-pointer flex-1" onClick={() => openEdit(r)}>
                    <div className="flex items-center gap-2">
                      <CardTitle className="font-serif text-xl">{r.label}</CardTitle>
                      <Badge variant={r.active ? "secondary" : "outline"}>{r.active ? "Actif" : "Suspendu"}</Badge>
                      {r.auto_invoice && <Badge variant="outline">Facture auto</Badge>}
                    </div>
                    <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">{freq}{r.frequency === "custom" ? ` · tous les ${r.interval_months} mois` : ""}</p>
                  </div>
                  <div className="text-right">
                    {r.amount && (
                      <div className="font-serif text-2xl">
                        {Number(r.amount).toLocaleString("fr-FR", { style: "currency", currency: r.currency ?? "EUR" })}
                      </div>
                    )}
                    {r.next_run_date && <p className="text-xs text-muted-foreground mt-1">Prochaine : {new Date(r.next_run_date).toLocaleDateString("fr-FR")}</p>}
                  </div>
                </CardHeader>
                {(r.description || r.notes) && (
                  <CardContent className="text-sm text-muted-foreground space-y-2">
                    {r.description && <p>{r.description}</p>}
                    {r.notes && <p className="italic">{r.notes}</p>}
                  </CardContent>
                )}
                <CardContent className="pt-0 flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => toggleActive(r)}>{r.active ? "Suspendre" : "Réactiver"}</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4" /></Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}