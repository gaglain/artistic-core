import { createFileRoute } from "@tanstack/react-router";
import { InvoicePdfAttachment } from "@/components/invoice-pdf-attachment";
import { DeleteInvoiceButton } from "@/components/delete-invoice-button";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Download, Trash2, FileText, ArrowRightCircle, Printer, Timer, Copy, Sparkles } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Suspense, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { sendInvoiceEmail, markInvoicePaid } from "@/lib/mail.functions";
import { extractInvoicePdf } from "@/lib/invoice-extract.functions";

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
  queryFn: async () => (await supabase.from("clients").select("id,name,default_hourly_rate,uses_umbrella,umbrella_fee_percent").order("name")).data ?? [],
});
const billingSettingsQuery = queryOptions({
  queryKey: ["billing-settings"],
  queryFn: async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const { data } = await supabase
      .from("billing_settings")
      .select("*")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({ meta: [{ title: "Finance — Studio OS" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    invoice: typeof search.invoice === "string" ? search.invoice : undefined,
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(invoicesQuery),
      context.queryClient.ensureQueryData(expensesQuery),
      context.queryClient.ensureQueryData(clientsListQuery),
      context.queryClient.ensureQueryData(billingSettingsQuery),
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

type LineDraft = { description: string; quantity: number; unit_price: number; discount_percent: number; tax_rate: number };
const emptyLine = (taxRate = 0): LineDraft => ({ description: "", quantity: 1, unit_price: 0, discount_percent: 0, tax_rate: taxRate });

const lineGross = (l: LineDraft) => Number(l.quantity || 0) * Number(l.unit_price || 0);
const lineNet = (l: LineDraft) => lineGross(l) * (1 - Number(l.discount_percent || 0) / 100);

/** Construit le prochain numéro en continuant l'historique existant (préfixe/année/compteur réglables). */
function buildNumber(kind: string, settings: any, existing: any[]) {
  const prefix = (kind === "quote" ? settings?.quote_prefix : settings?.invoice_prefix) ?? (kind === "quote" ? "D" : "F");
  const includeYear = settings?.number_include_year ?? true;
  const pad = Math.max(1, Number(settings?.number_padding ?? 3));
  const base = includeYear ? `${prefix}-${new Date().getFullYear()}-` : `${prefix}-`;
  const start = Number((kind === "quote" ? settings?.quote_next_number : settings?.invoice_next_number) ?? 1);
  let max = Math.max(0, start - 1);
  for (const inv of existing) {
    if (inv?.kind !== kind) continue;
    const n = String(inv?.number ?? "");
    if (!n.startsWith(base)) continue;
    const m = n.slice(base.length).match(/^(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${base}${String(max + 1).padStart(pad, "0")}`;
}

function computeTotals(lines: LineDraft[], discountType: string, discountValue: number) {
  const gross = lines.reduce((s, l) => s + lineGross(l), 0);
  const net = lines.reduce((s, l) => s + lineNet(l), 0);
  const lineDiscounts = gross - net;
  const globalDiscount = Math.min(
    discountType === "amount" ? Number(discountValue || 0) : net * (Number(discountValue || 0) / 100),
    net,
  );
  const subtotal = net - globalDiscount;
  const ratio = net > 0 ? subtotal / net : 0;
  const taxAmount = lines.reduce((s, l) => s + lineNet(l) * ratio * (Number(l.tax_rate || 0) / 100), 0);
  const effectiveTaxRate = subtotal > 0 ? (taxAmount / subtotal) * 100 : 0;
  return {
    gross,
    lineDiscounts,
    globalDiscount,
    discountAmount: lineDiscounts + globalDiscount,
    subtotal,
    taxAmount,
    effectiveTaxRate: Math.round(effectiveTaxRate * 100) / 100,
    total: subtotal + taxAmount,
  };
}

type TimeGroup = {
  key: string;
  label: string;
  minutes: number;
  rate: number;
  selected: boolean;
};

function TimeImportDialog({
  clientId,
  clientRate,
  defaultTaxRate,
  onImport,
  onClose,
}: {
  clientId: string;
  clientRate: number;
  defaultTaxRate: number;
  onImport: (lines: LineDraft[]) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [groups, setGroups] = useState<TimeGroup[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const { data: projects } = await supabase
        .from("projects")
        .select("id,title,default_hourly_rate")
        .eq("client_id", clientId);
      const projectIds = (projects ?? []).map((p: any) => p.id);

      let query = supabase
        .from("task_time_entries")
        .select("minutes,occurred_on,project_id,client_id");
      query = projectIds.length > 0
        ? query.or(`client_id.eq.${clientId},project_id.in.(${projectIds.join(",")})`)
        : query.eq("client_id", clientId);
      if (from) query = query.gte("occurred_on", from);
      if (to) query = query.lte("occurred_on", to);
      const { data: entries, error } = await query;
      if (error) throw error;

      const byProject = new Map<string, number>();
      for (const e of entries ?? []) {
        const key = (e as any).project_id ?? "none";
        byProject.set(key, (byProject.get(key) ?? 0) + Number((e as any).minutes || 0));
      }
      const result: TimeGroup[] = [...byProject.entries()]
        .filter(([, m]) => m > 0)
        .map(([key, minutes]) => {
          const project = (projects ?? []).find((p: any) => p.id === key);
          const rate = Number(project?.default_hourly_rate ?? clientRate ?? 0);
          return {
            key,
            label: project ? `Prestations — ${project.title}` : "Prestations (hors projet)",
            minutes,
            rate,
            selected: true,
          };
        })
        .sort((a, b) => b.minutes - a.minutes);
      setGroups(result);
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur lors du chargement du temps.");
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = (groups ?? []).filter((g) => g.selected);
  const totalAmount = selected.reduce((s, g) => s + (g.minutes / 60) * g.rate, 0);

  function confirm() {
    const lines: LineDraft[] = selected.map((g) => {
      const hours = Math.round((g.minutes / 60) * 100) / 100;
      return {
        description: `${g.label} — ${hours.toLocaleString("fr-FR")} h`,
        quantity: hours,
        unit_price: g.rate,
        discount_percent: 0,
        tax_rate: defaultTaxRate,
      };
    });
    if (lines.length === 0) {
      toast.error("Aucune ligne sélectionnée.");
      return;
    }
    onImport(lines);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Importer le temps passé</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              <Label>Du</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <Label>Au</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <Button variant="secondary" onClick={load} disabled={loading}>
              {loading ? "Chargement…" : "Actualiser"}
            </Button>
          </div>

          {groups === null || loading ? (
            <div className="py-8 text-center text-muted-foreground text-sm">Chargement…</div>
          ) : groups.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">
              Aucun temps enregistré pour ce client sur cette période.
            </div>
          ) : (
            <div className="border border-border/60 rounded-md overflow-hidden">
              <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-5">Poste</div>
                <div className="col-span-2 text-right">Heures</div>
                <div className="col-span-2 text-right">Taux €/h</div>
                <div className="col-span-3 text-right">Valorisé</div>
              </div>
              {groups.map((g, i) => {
                const hours = Math.round((g.minutes / 60) * 100) / 100;
                return (
                  <div key={g.key} className="grid grid-cols-12 gap-2 px-3 py-2 border-t border-border/60 items-center">
                    <label className="col-span-5 flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={g.selected}
                        onChange={(e) =>
                          setGroups((prev) => (prev ?? []).map((x, xi) => (xi === i ? { ...x, selected: e.target.checked } : x)))
                        }
                      />
                      <span className="truncate">{g.label}</span>
                    </label>
                    <div className="col-span-2 text-right text-sm">{hours.toLocaleString("fr-FR")} h</div>
                    <div className="col-span-2">
                      <Input
                        type="number"
                        step="0.01"
                        value={g.rate}
                        onChange={(e) =>
                          setGroups((prev) => (prev ?? []).map((x, xi) => (xi === i ? { ...x, rate: Number(e.target.value) } : x)))
                        }
                        className="text-right h-8"
                      />
                    </div>
                    <div className="col-span-3 text-right text-sm font-medium">{euros(hours * g.rate)}</div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-muted-foreground">
              Total valorisé : <span className="font-medium text-foreground">{euros(totalAmount)}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={onClose}>Annuler</Button>
              <Button onClick={confirm} disabled={selected.length === 0}>Ajouter aux lignes</Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildInvoiceHtml(inv: any, items: any[], settings: any | null): string {
  const label = inv.kind === "quote" ? "Devis" : inv.kind === "deposit" ? "Acompte" : "Facture";
  const clientName = inv.client?.name ?? "—";
  const issue = inv.issue_date ? new Date(inv.issue_date).toLocaleDateString("fr-FR") : "—";
  const due = inv.due_date ? new Date(inv.due_date).toLocaleDateString("fr-FR") : "—";
  const subtotal = Number(inv.subtotal ?? 0);
  const taxRate = Number(inv.tax_rate ?? 0);
  const taxAmount = Number(inv.tax_amount ?? 0);
  const total = Number(inv.total ?? 0);
  const discountAmount = Number(inv.discount_amount ?? 0);
  const grossTotal = subtotal + discountAmount;
  const hasDiscount = discountAmount > 0;
  const s = settings ?? {};
  const brandName = s.company_name || "Studio Gaglain";
  const brandLines: string[] = [];
  if (s.legal_form) brandLines.push(escapeHtml(s.legal_form));
  const addr = [s.address_line1, s.address_line2, [s.postal_code, s.city].filter(Boolean).join(" "), s.country]
    .filter(Boolean)
    .map((l: string) => escapeHtml(l));
  brandLines.push(...addr);
  if (s.email) brandLines.push(escapeHtml(s.email));
  if (s.phone) brandLines.push(escapeHtml(s.phone));
  if (s.website) brandLines.push(escapeHtml(s.website));
  const legalLine = [
    s.siret ? `SIRET ${escapeHtml(s.siret)}` : "",
    s.vat_number ? `TVA ${escapeHtml(s.vat_number)}` : "",
    s.ape_code ? `APE ${escapeHtml(s.ape_code)}` : "",
    s.rcs ? `RCS ${escapeHtml(s.rcs)}` : "",
    s.share_capital ? `Capital ${escapeHtml(s.share_capital)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const paymentBlock = [
    s.iban ? `IBAN : ${escapeHtml(s.iban)}` : "",
    s.bic ? `BIC : ${escapeHtml(s.bic)}` : "",
    s.bank_name ? `Banque : ${escapeHtml(s.bank_name)}` : "",
  ]
    .filter(Boolean)
    .join("<br/>");
  const rows = items
    .map(
      (it) => `
      <tr>
        <td>${escapeHtml(it.description)}</td>
        <td style="text-align:right">${Number(it.quantity).toLocaleString("fr-FR")}</td>
        <td style="text-align:right">${euros(Number(it.unit_price))}</td>
        <td style="text-align:right">${Number(it.discount_percent ?? 0) > 0 ? `${Number(it.discount_percent)} %` : "—"}</td>
        <td style="text-align:right">${Number(it.tax_rate ?? 0).toLocaleString("fr-FR")} %</td>
        <td style="text-align:right">${euros(
          Number(it.quantity) * Number(it.unit_price) * (1 - Number(it.discount_percent ?? 0) / 100),
        )}</td>
      </tr>`,
    )
    .join("");
  const renderRich = (v?: string | null) => {
    if (!v) return "";
    return /<[a-z][\s\S]*>/i.test(v) ? v : `<p>${escapeHtml(v).replace(/\n/g, "<br/>")}</p>`;
  };
  const notes = inv.notes ? `<div class="notes"><h3>Notes</h3>${renderRich(inv.notes)}</div>` : "";
  const termsText = inv.kind === "quote" ? s.quote_terms : s.invoice_terms;
  const termsBlock = termsText
    ? `<div class="notes"><h3>Conditions générales de vente</h3>${renderRich(termsText)}</div>`
    : "";
  const lateBlock = s.late_payment_notice
    ? `<div class="notes"><h3>Pénalités de retard</h3>${renderRich(s.late_payment_notice)}</div>`
    : "";
  const legalMentionsBlock = s.legal_mentions
    ? `<div class="notes"><h3>Mentions légales</h3>${renderRich(s.legal_mentions)}</div>`
    : "";
  const footerNotes = s.footer_notes ? renderRich(s.footer_notes) : "";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<title>${label} ${escapeHtml(inv.number ?? "")}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; margin: 0; padding: 48px; background: #fff; }
  header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 48px; border-bottom: 2px solid #1a1a1a; padding-bottom: 24px; }
  .brand h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: 0.02em; }
  .brand div { color: #555; font-size: 12px; line-height: 1.5; }
  .doc h2 { margin: 0; font-size: 22px; text-transform: uppercase; letter-spacing: 0.15em; }
  .doc p { margin: 4px 0 0; color: #666; font-size: 13px; text-align: right; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 32px; font-size: 14px; }
  .meta h3 { text-transform: uppercase; letter-spacing: 0.15em; font-size: 11px; color: #888; margin: 0 0 8px; font-weight: normal; }
  table.items { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px; }
  table.items th { text-align: left; text-transform: uppercase; letter-spacing: 0.12em; font-size: 11px; color: #666; font-weight: normal; border-bottom: 1px solid #1a1a1a; padding: 10px 8px; }
  table.items td { padding: 12px 8px; border-bottom: 1px solid #eee; vertical-align: top; }
  .totals { margin-left: auto; width: 320px; font-size: 14px; }
  .totals .row { display: flex; justify-content: space-between; padding: 6px 0; }
  .totals .row.total { border-top: 2px solid #1a1a1a; margin-top: 8px; padding-top: 12px; font-size: 18px; font-weight: bold; }
  .notes { margin-top: 24px; font-size: 12px; color: #444; line-height: 1.5; }
  .notes h3 { text-transform: uppercase; letter-spacing: 0.15em; font-size: 11px; color: #888; font-weight: normal; margin: 0 0 8px; }
  .payment { margin-top: 24px; padding: 12px 16px; background: #f6f4ef; border-left: 3px solid #1a1a1a; font-size: 12px; color: #333; }
  footer { margin-top: 48px; padding-top: 12px; border-top: 1px solid #eee; font-size: 10px; color: #888; text-align: center; line-height: 1.5; }
  @media print { body { padding: 24px; } }
</style></head><body>
<header>
  <div class="brand">
    <h1>${escapeHtml(brandName)}</h1>
    <div>${brandLines.join("<br/>")}</div>
  </div>
  <div class="doc">
    <h2>${label}</h2>
    <p>N° ${escapeHtml(inv.number ?? "")}</p>
  </div>
</header>
<div class="meta">
  <div>
    <h3>Client</h3>
    <div><strong>${escapeHtml(clientName)}</strong></div>
  </div>
  <div style="text-align:right">
    <h3>Dates</h3>
    <div>Émission : ${issue}</div>
    <div>Échéance : ${due}</div>
  </div>
</div>
<table class="items">
  <thead><tr><th>Description</th><th style="text-align:right">Qté</th><th style="text-align:right">PU HT</th><th style="text-align:right">Remise</th><th style="text-align:right">TVA</th><th style="text-align:right">Total HT</th></tr></thead>
  <tbody>${rows || `<tr><td colspan="6" style="color:#999;padding:24px 8px">Aucune ligne</td></tr>`}</tbody>
</table>
<div class="totals">
  ${hasDiscount ? `<div class="row"><span>Total brut HT</span><span>${euros(grossTotal)}</span></div>
  <div class="row"><span>Remises</span><span>− ${euros(discountAmount)}</span></div>` : ""}
  <div class="row"><span>Sous-total HT</span><span>${euros(subtotal)}</span></div>
  <div class="row"><span>TVA (${taxRate}%)</span><span>${euros(taxAmount)}</span></div>
  <div class="row total"><span>Total TTC</span><span>${euros(total)}</span></div>
</div>
${inv.uses_umbrella ? `<div class="notes"><h3>Portage salarial</h3><p>Prestation facturée dans le cadre d'un contrat de portage salarial.</p></div>` : ""}
${paymentBlock ? `<div class="payment"><strong>Règlement par virement</strong><br/>${paymentBlock}</div>` : ""}
${notes}
${termsBlock}
${lateBlock}
${legalMentionsBlock}
<footer>
  ${legalLine ? `${legalLine}<br/>` : ""}
  ${footerNotes ? `${footerNotes}<br/>` : ""}
  Document généré le ${new Date().toLocaleDateString("fr-FR")}${brandName ? ` — ${escapeHtml(brandName)}` : ""}
</footer>
</body></html>`;
}

function PdfPreviewDialog({
  html,
  title,
  onClose,
}: {
  html: string;
  title: string;
  onClose: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  function printNow() {
    const w = iframeRef.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  }

  function openInNewTab() {
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Ouverture bloquée. Autorisez les pop-ups.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-5xl w-[95vw] h-[92vh] p-0 flex flex-col gap-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60 flex-row items-center justify-between space-y-0">
          <DialogTitle className="font-serif text-xl">Aperçu — {title}</DialogTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={openInNewTab}>Ouvrir dans un onglet</Button>
            <Button
              size="sm"
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
              onClick={printNow}
            >
              <Printer className="h-4 w-4 mr-1" /> Imprimer / Enregistrer en PDF
            </Button>
          </div>
        </DialogHeader>
        <div className="flex-1 min-h-0 bg-[#e9e6df] p-4 overflow-auto">
          <iframe
            ref={iframeRef}
            title="Aperçu PDF"
            srcDoc={html}
            className="w-full h-full min-h-[600px] bg-white shadow-lg mx-auto"
            style={{ maxWidth: 900 }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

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
  const umbrellaCost = invoices
    .filter((i: any) => i.kind !== "quote" && i.uses_umbrella)
    .reduce((s: number, i: any) => s + Number(i.subtotal || 0) * (Number(i.umbrella_fee_percent || 0) / 100), 0);

  return (
    <>
      <div className="grid md:grid-cols-4 gap-4 mb-8">
        <StatCard title="Facturé" value={euros(billed)} />
        <StatCard title="Encaissé" value={euros(paid)} />
        <StatCard title="Dépenses" value={euros(expensesTotal)} />
        <StatCard title="Marge estimée" value={euros(paid - expensesTotal - umbrellaCost)} accent />
      </div>
      <div className="grid md:grid-cols-4 gap-4 mb-8">
        <StatCard title="Frais de portage" value={euros(umbrellaCost)} />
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
  const { data: settings } = useSuspenseQuery(billingSettingsQuery);
  const qc = useQueryClient();
  const { invoice: invoiceParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [editing, setEditing] = useState<any | null>(null);
  const [creating, setCreating] = useState<null | "quote" | "invoice">(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ html: string; title: string } | null>(null);

  useEffect(() => {
    if (!invoiceParam) return;
    const found = (data as any[]).find((i) => i.id === invoiceParam);
    if (found) setEditing(found);
  }, [invoiceParam, data]);

  function closeEditing() {
    setEditing(null);
    if (invoiceParam) navigate({ search: { invoice: undefined }, replace: true });
  }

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

  async function changeStatus(id: string, status: string) {
    const { error } = await supabase.from("invoices").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Statut mis à jour.");
    qc.invalidateQueries({ queryKey: ["invoices"] });
  }

  async function duplicate(src: any) {
    setBusy(src.id);
    try {
      const number = buildNumber(src.kind, settings, data as any[]);
      const { data: copy, error } = await supabase.from("invoices").insert({
        number,
        kind: src.kind,
        client_id: src.client_id,
        project_id: src.project_id,
        status: src.kind === "quote" ? "draft" : "to_send",
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: src.due_date,
        currency: src.currency,
        subtotal: src.subtotal,
        tax_rate: src.tax_rate,
        tax_amount: src.tax_amount,
        total: src.total,
        discount_type: src.discount_type ?? "percent",
        discount_value: src.discount_value ?? 0,
        discount_amount: src.discount_amount ?? 0,
        uses_umbrella: src.uses_umbrella ?? false,
        umbrella_fee_percent: src.umbrella_fee_percent ?? 0,
        notes: src.notes,
      }).select("*").single();
      if (error) throw error;
      const { data: items } = await supabase
        .from("invoice_items")
        .select("description,quantity,unit_price,discount_percent,tax_rate,total,position")
        .eq("invoice_id", src.id);
      if (items && items.length > 0) {
        await supabase.from("invoice_items").insert(items.map((it: any) => ({ ...it, invoice_id: copy.id })));
      }
      await qc.invalidateQueries({ queryKey: ["invoices"] });
      toast.success(`Dupliqué en ${number}.`);
      setEditing(copy);
    } catch (e: any) {
      toast.error(e?.message ?? "Duplication impossible.");
    } finally {
      setBusy(null);
    }
  }

  async function convertToInvoice(quote: any) {
    setBusy(quote.id);
    try {
      const number = `F-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const { data: inv, error } = await supabase.from("invoices").insert({
        number,
        kind: "invoice",
        client_id: quote.client_id,
        project_id: quote.project_id,
        status: "to_send",
        subtotal: quote.subtotal,
        tax_rate: quote.tax_rate,
        tax_amount: quote.tax_amount,
        total: quote.total,
        discount_type: quote.discount_type ?? "percent",
        discount_value: quote.discount_value ?? 0,
        discount_amount: quote.discount_amount ?? 0,
        uses_umbrella: quote.uses_umbrella ?? false,
        umbrella_fee_percent: quote.umbrella_fee_percent ?? 0,
        currency: quote.currency,
        notes: quote.notes,
      }).select("id").single();
      if (error) throw error;
      // Copy items
      const { data: items } = await supabase.from("invoice_items").select("description,quantity,unit_price,discount_percent,tax_rate,total,position").eq("invoice_id", quote.id);
      if (items && items.length > 0) {
        await supabase.from("invoice_items").insert(items.map((it: any) => ({ ...it, invoice_id: inv.id })));
      }
      toast.success("Facture créée depuis le devis.");
      qc.invalidateQueries({ queryKey: ["invoices"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Impossible.");
    } finally {
      setBusy(null);
    }
  }

  function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
    const esc = (v: any) => {
      const s = v == null ? "" : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    // Prepend BOM so Excel opens UTF-8 correctly
    const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Export "Recettes" — récapitulatif des factures pour saisie/livre de recettes Indy.
  function exportInvoicesCsv() {
    const header = [
      "Date d'émission", "Date d'échéance", "Date de paiement",
      "Numéro", "Type", "Client",
      "Montant HT", "Taux TVA", "Montant TVA", "Montant TTC",
      "Devise", "Statut", "Notes",
    ];
    const kindLabel: Record<string, string> = { quote: "Devis", deposit: "Acompte", invoice: "Facture", credit_note: "Avoir" };
    const paidOnly = data.filter((i: any) => i.kind !== "quote");
    const rows = paidOnly.map((i: any) => [
      i.issue_date ?? "",
      i.due_date ?? "",
      i.paid_at ? String(i.paid_at).slice(0, 10) : "",
      i.number ?? "",
      kindLabel[i.kind] ?? i.kind,
      i.client?.name ?? "",
      Number(i.subtotal ?? 0).toFixed(2),
      Number(i.tax_rate ?? 0).toFixed(2),
      Number(i.tax_amount ?? 0).toFixed(2),
      Number(i.total ?? 0).toFixed(2),
      i.currency ?? "EUR",
      STATUS_LABEL[i.status] ?? i.status,
      (i.notes ?? "").toString().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    ]);
    downloadCsv(`recettes-indy-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
    toast.success("Export recettes prêt — à joindre à votre saisie Indy.");
  }

  // Export "Clients" — format exact attendu par l'import CSV clients d'Indy.
  async function exportClientsIndy() {
    const { data: all, error } = await supabase
      .from("clients")
      .select("name, legal_name, siret, vat_number, primary_contact_email, primary_contact_phone, billing_address_line1, billing_address_line2, billing_postal_code, billing_city, billing_country, shipping_address_line1, shipping_address_line2, shipping_postal_code, shipping_city, shipping_country, notes")
      .order("name");
    if (error) { toast.error(error.message); return; }
    // Ordre + intitulés EXACTS du modèle d'import clients Indy (18 colonnes).
    const header = [
      "Type*",
      "Nom de famille (* si particulier)",
      "Prénom (* si particulier)",
      "Nom d'entreprise (* si entreprise)",
      "Pays d'immatriculation (* si entreprise)",
      "SIRET (* si entreprise française)",
      "N° de TVA",
      "N° et rue de facturation (* si entreprise)",
      "Ville de facturation (* si entreprise)",
      "Code postal de facturation (* si entreprise française)",
      "Pays de facturation (* si entreprise)",
      "N° et rue de livraison",
      "Ville de livraison",
      "Code postal de livraison",
      "Pays de livraison",
      "Téléphone",
      "Emails",
      "Informations supplémentaires",
    ];
    const toAlpha2 = (v?: string | null) => {
      if (!v) return "";
      const s = v.trim();
      if (s.length === 2) return s.toUpperCase();
      const map: Record<string, string> = { france: "FR", belgique: "BE", suisse: "CH", luxembourg: "LU", canada: "CA", "royaume-uni": "GB", "royaume uni": "GB", espagne: "ES", italie: "IT", allemagne: "DE", portugal: "PT", "pays-bas": "NL" };
      return map[s.toLowerCase()] ?? s.toUpperCase().slice(0, 2);
    };
    const rows = (all ?? []).map((c: any) => {
      // Company if SIRET or legal_name present, else particulier
      const isCompany = Boolean(c.siret || c.legal_name);
      const type = isCompany ? "Entreprise" : "Particulier";
      // Split name for particulier: "Prénom Nom"
      let firstName = "", lastName = "";
      if (!isCompany && c.name) {
        const parts = String(c.name).trim().split(/\s+/);
        if (parts.length === 1) { lastName = parts[0]; }
        else { firstName = parts[0]; lastName = parts.slice(1).join(" "); }
      }
      const billAddr = [c.billing_address_line1, c.billing_address_line2].filter(Boolean).join(", ");
      const shipAddr = [c.shipping_address_line1, c.shipping_address_line2].filter(Boolean).join(", ");
      return [
        type,
        lastName,
        firstName,
        isCompany ? (c.legal_name ?? c.name ?? "") : "",
        isCompany ? (toAlpha2(c.billing_country) || "FR") : "",
        c.siret ?? "",
        c.vat_number ?? "",
        billAddr,
        c.billing_city ?? "",
        c.billing_postal_code ?? "",
        toAlpha2(c.billing_country) || (isCompany ? "FR" : ""),
        shipAddr,
        c.shipping_city ?? "",
        c.shipping_postal_code ?? "",
        toAlpha2(c.shipping_country),
        c.primary_contact_phone ?? "",
        c.primary_contact_email ?? "",
        (c.notes ?? "").toString().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500),
      ];
    });
    downloadCsv(`clients-indy-${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows]);
    toast.success(`${rows.length} client(s) exporté(s) au format Indy.`);
  }

  async function exportPdf(inv: any) {
    setBusy(inv.id);
    try {
      const { data: items } = await supabase
        .from("invoice_items")
        .select("description,quantity,unit_price,discount_percent,tax_rate,total,position")
        .eq("invoice_id", inv.id)
        .order("position");
      const label = inv.kind === "quote" ? "Devis" : inv.kind === "deposit" ? "Acompte" : "Facture";
      setPreview({
        html: buildInvoiceHtml(inv, items ?? [], settings),
        title: `${label} ${inv.number ?? ""}`,
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Export impossible.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline"><Download className="h-4 w-4 mr-1" /> Export Indy</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Exports pour Indy</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={exportClientsIndy}>
              Clients (CSV import Indy)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={exportInvoicesCsv}>
              Recettes / factures (CSV)
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" variant="outline" onClick={() => setCreating("quote")}><Plus className="h-4 w-4 mr-1" /> Devis</Button>
        <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground" onClick={() => setCreating("invoice")}><Plus className="h-4 w-4 mr-1" /> Facture</Button>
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
                  <td className="px-4 py-3 font-mono text-xs">
                    <button className="hover:underline" onClick={() => setEditing(i)}>{i.number}</button>
                  </td>
                  <td className="px-4 py-3 capitalize">{i.kind === "quote" ? "Devis" : i.kind === "deposit" ? "Acompte" : "Facture"}</td>
                  <td className="px-4 py-3">
                    {i.client?.name ?? "—"}
                    {i.uses_umbrella && (
                      <span className="ml-2 text-[10px] uppercase tracking-wider rounded px-1.5 py-0.5 bg-accent/15 text-accent align-middle">
                        Portage {Number(i.umbrella_fee_percent ?? 0)}%
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={i.status}
                      onChange={(e) => changeStatus(i.id, e.target.value)}
                      className={`text-xs rounded-md px-2 py-1 border-0 ${STATUS_TONE[i.status] ?? "bg-muted"}`}
                    >
                      {(i.kind === "quote" ? QUOTE_STATUSES : INVOICE_STATUSES).map((s) => (
                        <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(i.issue_date).toLocaleDateString("fr-FR")}</td>
                  <td className="px-4 py-3 text-right font-medium">{euros(Number(i.total))}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(i)} title="Détails"><FileText className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => exportPdf(i)} title="Exporter en PDF"><Printer className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => duplicate(i)} title="Dupliquer"><Copy className="h-4 w-4" /></Button>
                    <DeleteInvoiceButton invoice={i} compact />
                    <Button size="sm" variant="ghost" disabled={busy === i.id || !i.client_id} onClick={() => sendToClient(i.id)}>Envoyer</Button>
                    {i.kind === "quote" && i.status === "accepted" && (
                      <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => convertToInvoice(i)} title="Convertir en facture">
                        <ArrowRightCircle className="h-4 w-4 mr-1" /> En facture
                      </Button>
                    )}
                    {i.status !== "paid" && i.kind !== "quote" && (
                      <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => markPaid(i.id)}>Payée</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && (
        <InvoiceEditor
          kind={creating}
          clients={clients}
          settings={settings}
          existingInvoices={data as any[]}
          onClose={() => setCreating(null)}
          onSaved={() => { setCreating(null); qc.invalidateQueries({ queryKey: ["invoices"] }); }}
        />
      )}
      {editing && (
        <InvoiceEditor
          key={editing.id}
          invoice={editing}
          clients={clients}
          settings={settings}
          existingInvoices={data as any[]}
          onClose={closeEditing}
          onSaved={() => { closeEditing(); qc.invalidateQueries({ queryKey: ["invoices"] }); }}
        />
      )}
      {preview && (
        <PdfPreviewDialog html={preview.html} title={preview.title} onClose={() => setPreview(null)} />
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

function InvoiceEditor({
  invoice,
  kind,
  clients,
  settings,
  existingInvoices,
  onClose,
  onSaved,
}: {
  invoice?: any;
  kind?: "quote" | "invoice";
  clients: any[];
  settings?: any | null;
  existingInvoices?: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !invoice;
  const effectiveKind = invoice?.kind ?? kind ?? "invoice";
  const [number, setNumber] = useState<string>(
    invoice?.number ?? buildNumber(kind ?? "invoice", settings, existingInvoices ?? []),
  );
  const [clientId, setClientId] = useState<string>(invoice?.client_id ?? "");
  const [notes, setNotes] = useState<string>(invoice?.notes ?? "");
  const [dueDate, setDueDate] = useState<string>(invoice?.due_date ?? "");
  const [issueDate, setIssueDate] = useState<string>(invoice?.issue_date ?? new Date().toISOString().slice(0, 10));
  const [taxRate, setTaxRate] = useState<number>(Number(invoice?.tax_rate ?? settings?.default_tax_rate ?? 0));
  const [discountType, setDiscountType] = useState<string>(invoice?.discount_type ?? "percent");
  const [discountValue, setDiscountValue] = useState<number>(Number(invoice?.discount_value ?? 0));
  const [usesUmbrella, setUsesUmbrella] = useState<boolean>(!!invoice?.uses_umbrella);
  const [umbrellaFee, setUmbrellaFee] = useState<number>(Number(invoice?.umbrella_fee_percent ?? 0));
  const [lines, setLines] = useState<LineDraft[]>([emptyLine(Number(invoice?.tax_rate ?? settings?.default_tax_rate ?? 0))]);
  const [status, setStatus] = useState<string>(invoice?.status ?? (effectiveKind === "quote" ? "draft" : "to_send"));
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(isNew);
  const [preview, setPreview] = useState<{ html: string; title: string } | null>(null);

  // Load existing lines
  const [timeImport, setTimeImport] = useState(false);
  useEffect(() => {
    if (!invoice) return;
    (async () => {
      const { data: items } = await supabase
        .from("invoice_items")
        .select("description,quantity,unit_price,discount_percent,tax_rate,position")
        .eq("invoice_id", invoice.id)
        .order("position");
      if (items && items.length > 0) {
        setLines(items.map((it: any) => ({
          description: it.description,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
          discount_percent: Number(it.discount_percent ?? 0),
          tax_rate: Number(it.tax_rate ?? invoice?.tax_rate ?? 0),
        })));
      }
      setLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = computeTotals(lines, discountType, discountValue);
  const { subtotal, taxAmount, total } = totals;
  const umbrellaCost = usesUmbrella ? subtotal * (Number(umbrellaFee || 0) / 100) : 0;
  const netAfterUmbrella = subtotal - umbrellaCost;

  function pickClient(id: string) {
    setClientId(id);
    const c = clients.find((x: any) => x.id === id);
    if (isNew && c) {
      setUsesUmbrella(!!c.uses_umbrella);
      setUmbrellaFee(Number(c.umbrella_fee_percent ?? 0));
    }
  }

  function updateLine(idx: number, patch: Partial<LineDraft>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((prev) => [...prev, emptyLine(taxRate)]);
  }
  function applyTaxRateToAll(rate: number) {
    setTaxRate(rate);
    setLines((prev) => prev.map((l) => ({ ...l, tax_rate: rate })));
  }
  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  const [extracting, setExtracting] = useState(false);
  const extractFn = useServerFn(extractInvoicePdf);
  const qcEditor = useQueryClient();
  async function prefillFromPdf(file: File) {
    if (file.size > 10 * 1024 * 1024) { toast.error("PDF trop lourd (10 Mo max)."); return; }
    setExtracting(true);
    const t = toast.loading("Analyse du PDF par l'IA…");
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const r = await extractFn({ data: { filename: file.name, base64: btoa(bin) } });
      if (r.number) setNumber(r.number);
      if (r.issue_date) setIssueDate(r.issue_date);
      if (r.due_date) setDueDate(r.due_date);
      const rate = r.tax_rate ?? taxRate;
      if (r.tax_rate != null) setTaxRate(r.tax_rate);
      if (r.lines.length) {
        setLines(r.lines.map((l) => ({ ...emptyLine(rate), ...l })));
      }
      // Client : correspondance par email puis par nom, sinon création
      const norm = (s?: string | null) => (s ?? "").trim().toLowerCase();
      let match = clients.find((c: any) => r.client_email && norm(c.primary_contact_email) === norm(r.client_email))
        ?? clients.find((c: any) => r.client_name && norm(c.name) === norm(r.client_name));
      if (match) setClientId(match.id);
      else if (r.client_name) {
        const { data: created, error } = await supabase
          .from("clients")
          .insert({ name: r.client_name, primary_contact_email: r.client_email } as any)
          .select("id")
          .single();
        if (!error && created) {
          setClientId(created.id);
          qcEditor.invalidateQueries();
          toast.info(`Nouveau client créé : ${r.client_name}`);
        }
      }
      const extra = [r.client_address && `Adresse client : ${r.client_address}`, r.client_siret && `SIRET client : ${r.client_siret}`].filter(Boolean).join("\n");
      if (extra && !notes.includes(extra)) setNotes((n) => (n ? n + "\n" : "") + extra);
      toast.success(`Champs préremplis${r.total != null ? ` (total lu : ${euros(r.total)})` : ""}. Vérifiez avant d'enregistrer.`, { id: t });
    } catch (e: any) {
      toast.error(e?.message ?? "Lecture du PDF impossible.", { id: t });
    } finally {
      setExtracting(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const payload = {
        kind: effectiveKind,
        client_id: clientId || null,
        status,
        subtotal: totals.subtotal,
        tax_rate: totals.effectiveTaxRate,
        tax_amount: totals.taxAmount,
        total: totals.total,
        discount_type: discountType,
        discount_value: discountValue,
        discount_amount: totals.discountAmount,
        uses_umbrella: usesUmbrella,
        umbrella_fee_percent: Number(umbrellaFee || 0),
        notes: notes || null,
        due_date: dueDate || null,
        issue_date: issueDate || new Date().toISOString().slice(0, 10),
      };
      let invoiceId = invoice?.id;
      const finalNumber = number.trim() || buildNumber(effectiveKind, settings, existingInvoices ?? []);
      if (isNew) {
        const { data: created, error } = await supabase.from("invoices").insert({ ...payload, number: finalNumber }).select("id").single();
        if (error) throw error;
        invoiceId = created.id;
      } else {
        const { error } = await supabase.from("invoices").update({ ...payload, number: finalNumber }).eq("id", invoice.id);
        if (error) throw error;
        await supabase.from("invoice_items").delete().eq("invoice_id", invoice.id);
      }
      const validLines = lines.filter((l) => l.description.trim().length > 0);
      if (validLines.length > 0) {
        const { error: itemErr } = await supabase.from("invoice_items").insert(
          validLines.map((l, i) => ({
            invoice_id: invoiceId,
            description: l.description,
            quantity: l.quantity,
            unit_price: l.unit_price,
            discount_percent: Number(l.discount_percent || 0),
            tax_rate: Number(l.tax_rate || 0),
            total: lineNet(l),
            position: i,
          })),
        );
        if (itemErr) throw itemErr;
      }
      toast.success(isNew ? "Créé." : "Enregistré.");
      onSaved();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur.");
    } finally {
      setSaving(false);
    }
  }

  const statuses = effectiveKind === "quote" ? QUOTE_STATUSES : INVOICE_STATUSES;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">
            {isNew ? (effectiveKind === "quote" ? "Nouveau devis" : "Nouvelle facture") : `${effectiveKind === "quote" ? "Devis" : "Facture"} ${invoice?.number ?? ""}`}
          </DialogTitle>
        </DialogHeader>
        {!loaded ? (
          <div className="py-12 text-center text-muted-foreground">Chargement…</div>
        ) : (
          <div className="space-y-5">
            <div className="grid md:grid-cols-3 gap-3">
              <div>
                <Label>Client</Label>
                <select
                  value={clientId}
                  onChange={(e) => pickClient(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                >
                  <option value="">—</option>
                  {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Émission</Label>
                <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
              </div>
              <div>
                <Label>Échéance</Label>
                <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <Label>Numéro</Label>
                <Input value={number} onChange={(e) => setNumber(e.target.value)} className="font-mono" />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Modifiable pour suivre votre historique. Format par défaut réglable dans Réglages → Facturation.
                </p>
              </div>
              <div>
                <Label>Statut</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                >
                  {statuses.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Lignes</Label>
                <div className="flex items-center gap-1">
                  <label className="inline-flex">
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      disabled={extracting}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void prefillFromPdf(f);
                      }}
                    />
                    <span className="inline-flex items-center h-8 px-3 rounded-md text-sm hover:bg-accent/10 cursor-pointer">
                      <Sparkles className="h-3.5 w-3.5 mr-1" /> {extracting ? "Lecture du PDF…" : "Préremplir depuis un PDF"}
                    </span>
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!clientId) { toast.error("Sélectionnez d'abord un client."); return; }
                      setTimeImport(true);
                    }}
                  >
                    <Timer className="h-3.5 w-3.5 mr-1" /> Importer le temps
                  </Button>
                  <Button size="sm" variant="ghost" onClick={addLine}><Plus className="h-3.5 w-3.5 mr-1" /> Ajouter</Button>
                </div>
              </div>
              <div className="border border-border/60 rounded-md overflow-hidden">
                <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                  <div className="col-span-4">Description</div>
                  <div className="col-span-1 text-right">Qté</div>
                  <div className="col-span-2 text-right">PU HT</div>
                  <div className="col-span-1 text-right">Rem. %</div>
                  <div className="col-span-1 text-right">TVA %</div>
                  <div className="col-span-2 text-right">Total HT</div>
                  <div className="col-span-1"></div>
                </div>
                {lines.map((l, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 px-3 py-2 border-t border-border/60 items-center">
                    <div className="col-span-4">
                      <Input value={l.description} onChange={(e) => updateLine(i, { description: e.target.value })} placeholder="Description de la prestation…" />
                    </div>
                    <div className="col-span-1">
                      <Input type="number" step="0.01" value={l.quantity} onChange={(e) => updateLine(i, { quantity: Number(e.target.value) })} className="text-right" />
                    </div>
                    <div className="col-span-2">
                      <Input type="number" step="0.01" value={l.unit_price} onChange={(e) => updateLine(i, { unit_price: Number(e.target.value) })} className="text-right" />
                    </div>
                    <div className="col-span-1">
                      <Input type="number" step="1" value={l.discount_percent} onChange={(e) => updateLine(i, { discount_percent: Number(e.target.value) })} className="text-right px-2" />
                    </div>
                    <div className="col-span-1">
                      <Input type="number" step="0.1" value={l.tax_rate} onChange={(e) => updateLine(i, { tax_rate: Number(e.target.value) })} className="text-right px-2" />
                    </div>
                    <div className="col-span-2 text-right text-sm font-medium">
                      {euros(lineNet(l))}
                      {Number(l.discount_percent) > 0 && (
                        <div className="text-[11px] text-muted-foreground line-through">{euros(lineGross(l))}</div>
                      )}
                    </div>
                    <div className="col-span-1 text-right">
                      <Button size="sm" variant="ghost" onClick={() => removeLine(i)} disabled={lines.length === 1}>
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label>Notes / conditions</Label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                  placeholder="Conditions de paiement, mentions légales…"
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total brut HT</span>
                  <span>{euros(totals.gross)}</span>
                </div>
                {totals.lineDiscounts > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Remises lignes</span>
                    <span>− {euros(totals.lineDiscounts)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm gap-2">
                  <span className="text-muted-foreground">Remise globale</span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                      className="w-24 h-8 text-right"
                    />
                    <select
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value)}
                      className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                    >
                      <option value="percent">%</option>
                      <option value="amount">€</option>
                    </select>
                  </div>
                </div>
                {totals.globalDiscount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Montant remise globale</span>
                    <span>− {euros(totals.globalDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Sous-total HT</span>
                  <span className="font-medium">{euros(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm gap-2">
                  <span className="text-muted-foreground">TVA (toutes lignes)</span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      step="0.1"
                      value={taxRate}
                      onChange={(e) => applyTaxRateToAll(Number(e.target.value))}
                      className="w-20 h-8 text-right"
                    />
                    <span className="text-muted-foreground">%</span>
                  </div>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Montant TVA</span>
                  <span>{euros(taxAmount)}</span>
                </div>
                <div className="flex justify-between text-base font-serif pt-2 border-t border-border/60">
                  <span>Total TTC</span>
                  <span>{euros(total)}</span>
                </div>
                <div className="pt-3 mt-1 border-t border-border/60 space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={usesUmbrella}
                      onChange={(e) => setUsesUmbrella(e.target.checked)}
                      className="h-4 w-4 rounded border-input"
                    />
                    Portage salarial
                  </label>
                  {usesUmbrella && (
                    <>
                      <div className="flex items-center justify-between text-sm gap-2">
                        <span className="text-muted-foreground">Frais de portage</span>
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            step="0.1"
                            value={umbrellaFee}
                            onChange={(e) => setUmbrellaFee(Number(e.target.value))}
                            className="w-20 h-8 text-right"
                          />
                          <span className="text-muted-foreground">%</span>
                        </div>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Coût du portage</span>
                        <span>− {euros(umbrellaCost)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-medium">
                        <span>Net perçu (HT)</span>
                        <span>{euros(netAfterUmbrella)}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {isNew ? (
              <p className="text-xs text-muted-foreground">Enregistrez d'abord pour pouvoir importer un PDF.</p>
            ) : (
              <InvoicePdfAttachment invoiceId={invoice.id} initialPath={invoice.pdf_path} initialName={invoice.pdf_filename} />
            )}
            {!isNew && (invoice.reminder_count ?? 0) > 0 && (
              <p className="text-xs text-muted-foreground">
                {invoice.reminder_count} relance(s) envoyée(s){invoice.last_reminder_at ? `, dernière le ${new Date(invoice.last_reminder_at).toLocaleDateString("fr-FR")}` : ""}.
              </p>
            )}

            <div className="flex flex-wrap justify-between gap-2">
              <div>
                {!isNew && <DeleteInvoiceButton invoice={invoice} onDeleted={onSaved} />}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={onClose}>Annuler</Button>
                {!isNew && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const inv = {
                        ...invoice,
                        subtotal,
                        tax_rate: totals.effectiveTaxRate,
                        tax_amount: taxAmount,
                        total,
                        discount_type: discountType,
                        discount_value: discountValue,
                        discount_amount: totals.discountAmount,
                        uses_umbrella: usesUmbrella,
                        umbrella_fee_percent: Number(umbrellaFee || 0),
                        notes,
                        due_date: dueDate,
                        issue_date: issueDate,
                        kind: effectiveKind,
                    };
                    const items = lines.map((l) => ({
                        description: l.description,
                        quantity: l.quantity,
                        unit_price: l.unit_price,
                        discount_percent: l.discount_percent,
                        tax_rate: l.tax_rate,
                    }));
                    const label = effectiveKind === "quote" ? "Devis" : "Facture";
                    setPreview({
                      html: buildInvoiceHtml(inv, items, settings ?? null),
                      title: `${label} ${invoice?.number ?? ""}`,
                    });
                  }}
                >
                  <Printer className="h-4 w-4 mr-1" /> Aperçu PDF
                </Button>
              )}
                <Button className="bg-accent hover:bg-accent/90 text-accent-foreground" disabled={saving} onClick={save}>
                  {saving ? "…" : isNew ? "Créer" : "Enregistrer"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
      {preview && (
        <PdfPreviewDialog html={preview.html} title={preview.title} onClose={() => setPreview(null)} />
      )}
      {timeImport && (
        <TimeImportDialog
          clientId={clientId}
          clientRate={Number(clients.find((c: any) => c.id === clientId)?.default_hourly_rate ?? 0)}
          defaultTaxRate={taxRate}
          onClose={() => setTimeImport(false)}
          onImport={(newLines) => {
            setLines((prev) => {
              const kept = prev.filter((l) => l.description.trim().length > 0);
              return [...kept, ...newLines];
            });
            setTimeImport(false);
            toast.success("Lignes de temps ajoutées.");
          }}
        />
      )}
    </Dialog>
  );
}
