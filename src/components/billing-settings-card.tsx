import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RichTextEditor } from "@/components/rich-text-editor";

type Row = Record<string, any>;

const DEFAULT_LATE = "En cas de retard de paiement, une pénalité égale à trois fois le taux d'intérêt légal sera exigible ainsi qu'une indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 & D441-5 du Code de commerce). Pas d'escompte pour paiement anticipé.";
const DEFAULT_QUOTE_TERMS = "Ce devis est valable 30 jours à compter de sa date d'émission. La signature du client vaut acceptation des conditions ci-dessous. Un acompte de 30 % est demandé à la commande, le solde à la livraison. Les délais courent à réception de l'acompte et des éléments nécessaires.";
const DEFAULT_INVOICE_TERMS = "Facture payable à réception, sauf mention contraire. Règlement par virement bancaire (IBAN indiqué ci-dessus) ou chèque à l'ordre de l'entreprise. Aucun escompte pour paiement anticipé.";
const DEFAULT_LEGAL_MENTIONS = "TVA non applicable, art. L.223-3 du CIBS.";

export function BillingSettingsCard() {
  const [userId, setUserId] = useState<string | null>(null);
  const [row, setRow] = useState<Row>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { setLoading(false); return; }
      setUserId(auth.user.id);
      const { data } = await supabase
        .from("billing_settings")
        .select("*")
        .eq("user_id", auth.user.id)
        .maybeSingle();
      setRow(data ?? {
        late_payment_notice: DEFAULT_LATE,
        quote_terms: DEFAULT_QUOTE_TERMS,
        invoice_terms: DEFAULT_INVOICE_TERMS,
        legal_mentions: DEFAULT_LEGAL_MENTIONS,
        default_tax_rate: 0,
        default_payment_terms_days: 30,
      });
      setLoading(false);
    })();
  }, []);

  function upd(key: string, value: any) {
    setRow((prev) => ({ ...prev, [key]: value }));
  }

  async function save() {
    if (!userId) return;
    setSaving(true);
    try {
      const { id: _id, created_at: _c, updated_at: _u, ...rest } = row;
      const payload: Row = { ...rest, user_id: userId };
      const { error } = await supabase
        .from("billing_settings")
        .upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      toast.success("Mentions légales enregistrées.");
    } catch (e: any) {
      toast.error(e?.message ?? "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader><CardTitle className="font-serif">Facturation — mentions légales & CGV</CardTitle></CardHeader>
        <CardContent><p className="text-sm text-muted-foreground">Chargement…</p></CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif">Facturation — mentions légales & CGV</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          Ces informations apparaissent sur vos devis, factures et exports PDF. Elles sont obligatoires pour être en règle (SIRET, TVA, IBAN, CGV, pénalités de retard).
        </p>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="company">
          <TabsList className="flex-wrap">
            <TabsTrigger value="company">Entreprise</TabsTrigger>
            <TabsTrigger value="legal">Identifiants légaux</TabsTrigger>
            <TabsTrigger value="payment">Paiement</TabsTrigger>
            <TabsTrigger value="numbering">Numérotation</TabsTrigger>
            <TabsTrigger value="quote">CGV Devis</TabsTrigger>
            <TabsTrigger value="invoice">CGV Facture</TabsTrigger>
            <TabsTrigger value="mentions">Mentions légales</TabsTrigger>
          </TabsList>

          <TabsContent value="company" className="space-y-4 mt-4">
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Nom / Raison sociale"><Input value={row.company_name ?? ""} onChange={(e) => upd("company_name", e.target.value)} /></Field>
              <Field label="Forme juridique (EI, SASU, EURL…)"><Input value={row.legal_form ?? ""} onChange={(e) => upd("legal_form", e.target.value)} /></Field>
              <Field label="Adresse"><Input value={row.address_line1 ?? ""} onChange={(e) => upd("address_line1", e.target.value)} /></Field>
              <Field label="Complément d'adresse"><Input value={row.address_line2 ?? ""} onChange={(e) => upd("address_line2", e.target.value)} /></Field>
              <Field label="Code postal"><Input value={row.postal_code ?? ""} onChange={(e) => upd("postal_code", e.target.value)} /></Field>
              <Field label="Ville"><Input value={row.city ?? ""} onChange={(e) => upd("city", e.target.value)} /></Field>
              <Field label="Pays"><Input value={row.country ?? "France"} onChange={(e) => upd("country", e.target.value)} /></Field>
              <Field label="Email professionnel"><Input type="email" value={row.email ?? ""} onChange={(e) => upd("email", e.target.value)} /></Field>
              <Field label="Téléphone"><Input value={row.phone ?? ""} onChange={(e) => upd("phone", e.target.value)} /></Field>
              <Field label="Site web"><Input value={row.website ?? ""} onChange={(e) => upd("website", e.target.value)} /></Field>
            </div>
          </TabsContent>

          <TabsContent value="legal" className="space-y-4 mt-4">
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="SIRET"><Input value={row.siret ?? ""} onChange={(e) => upd("siret", e.target.value)} placeholder="14 chiffres" /></Field>
              <Field label="N° TVA intracommunautaire"><Input value={row.vat_number ?? ""} onChange={(e) => upd("vat_number", e.target.value)} placeholder="FRXX999999999" /></Field>
              <Field label="Code APE / NAF"><Input value={row.ape_code ?? ""} onChange={(e) => upd("ape_code", e.target.value)} /></Field>
              <Field label="RCS (ville + n°)"><Input value={row.rcs ?? ""} onChange={(e) => upd("rcs", e.target.value)} /></Field>
              <Field label="Capital social"><Input value={row.share_capital ?? ""} onChange={(e) => upd("share_capital", e.target.value)} /></Field>
            </div>
          </TabsContent>

          <TabsContent value="payment" className="space-y-4 mt-4">
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="IBAN"><Input value={row.iban ?? ""} onChange={(e) => upd("iban", e.target.value)} /></Field>
              <Field label="BIC"><Input value={row.bic ?? ""} onChange={(e) => upd("bic", e.target.value)} /></Field>
              <Field label="Banque"><Input value={row.bank_name ?? ""} onChange={(e) => upd("bank_name", e.target.value)} /></Field>
              <Field label="Taux TVA par défaut (%)"><Input type="number" step="0.1" value={row.default_tax_rate ?? 0} onChange={(e) => upd("default_tax_rate", Number(e.target.value))} /></Field>
              <Field label="Délai de paiement par défaut (jours)"><Input type="number" value={row.default_payment_terms_days ?? 30} onChange={(e) => upd("default_payment_terms_days", Number(e.target.value))} /></Field>
            </div>
            <Field label="Mention pénalités de retard (obligatoire art. L441-10)">
              <RichTextEditor value={row.late_payment_notice ?? ""} onChange={(v) => upd("late_payment_notice", v)} minHeight={140} />
            </Field>
            <div className="border border-border/60 rounded-lg p-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={row.reminders_enabled ?? true} onChange={(e) => upd("reminders_enabled", e.target.checked)} />
                Relances de paiement automatiques par email
              </label>
              <div className="grid md:grid-cols-3 gap-3">
                <Field label="1re relance : jours après l'échéance"><Input type="number" min={0} value={row.reminder_first_delay_days ?? 0} onChange={(e) => upd("reminder_first_delay_days", Math.max(0, Number(e.target.value)))} /></Field>
                <Field label="Puis tous les (jours)"><Input type="number" min={1} value={row.reminder_interval_days ?? 7} onChange={(e) => upd("reminder_interval_days", Math.max(1, Number(e.target.value)))} /></Field>
                <Field label="Nombre max de relances"><Input type="number" min={0} value={row.reminder_max_count ?? 3} onChange={(e) => upd("reminder_max_count", Math.max(0, Number(e.target.value)))} /></Field>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="numbering" className="space-y-4 mt-4">
            <p className="text-xs text-muted-foreground">
              Définissez le format et le point de départ pour continuer votre historique existant. Le prochain numéro
              proposé reprend toujours le plus grand numéro déjà utilisé dans le même format.
            </p>
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="Préfixe facture"><Input value={row.invoice_prefix ?? "F"} onChange={(e) => upd("invoice_prefix", e.target.value)} /></Field>
              <Field label="Préfixe devis"><Input value={row.quote_prefix ?? "D"} onChange={(e) => upd("quote_prefix", e.target.value)} /></Field>
              <Field label="Numéro de départ — factures"><Input type="number" min={1} value={row.invoice_next_number ?? 1} onChange={(e) => upd("invoice_next_number", Number(e.target.value))} /></Field>
              <Field label="Numéro de départ — devis"><Input type="number" min={1} value={row.quote_next_number ?? 1} onChange={(e) => upd("quote_next_number", Number(e.target.value))} /></Field>
              <Field label="Nombre de chiffres (ex. 3 → 007)"><Input type="number" min={1} max={8} value={row.number_padding ?? 3} onChange={(e) => upd("number_padding", Number(e.target.value))} /></Field>
              <Field label="Inclure l'année">
                <select
                  value={(row.number_include_year ?? true) ? "yes" : "no"}
                  onChange={(e) => upd("number_include_year", e.target.value === "yes")}
                  className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                >
                  <option value="yes">Oui — F-{new Date().getFullYear()}-001</option>
                  <option value="no">Non — F-001</option>
                </select>
              </Field>
            </div>
          </TabsContent>

          <TabsContent value="quote" className="space-y-4 mt-4">
            <Field label="Conditions générales de vente — Devis (imprimées sur chaque devis)">
              <RichTextEditor value={row.quote_terms ?? ""} onChange={(v) => upd("quote_terms", v)} minHeight={280} />
            </Field>
          </TabsContent>

          <TabsContent value="invoice" className="space-y-4 mt-4">
            <Field label="Conditions générales de vente — Facture (imprimées sur chaque facture)">
              <RichTextEditor value={row.invoice_terms ?? ""} onChange={(v) => upd("invoice_terms", v)} minHeight={280} />
            </Field>
          </TabsContent>

          <TabsContent value="mentions" className="space-y-4 mt-4">
            <Field label="Mentions légales (régime fiscal, assurance RC pro, médiation…)">
              <RichTextEditor value={row.legal_mentions ?? ""} onChange={(v) => upd("legal_mentions", v)} minHeight={220} />
            </Field>
            <Field label="Pied de page personnalisé (optionnel)">
              <RichTextEditor value={row.footer_notes ?? ""} onChange={(v) => upd("footer_notes", v)} minHeight={120} />
            </Field>
          </TabsContent>
        </Tabs>

        <div className="flex justify-end mt-6">
          <Button onClick={save} disabled={saving} className="bg-accent hover:bg-accent/90 text-accent-foreground">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Textarea({ value, onChange, rows }: { value: string; onChange: (v: string) => void; rows: number }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
    />
  );
}