import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";

export interface ExtractedInvoice {
  number: string | null;
  issue_date: string | null;
  due_date: string | null;
  client_name: string | null;
  client_email: string | null;
  client_address: string | null;
  client_siret: string | null;
  tax_rate: number | null;
  total: number | null;
  lines: { description: string; quantity: number; unit_price: number }[];
}

const PROMPT = `Tu analyses une facture ou un devis PDF émis par un freelance.
Extrais les informations et réponds UNIQUEMENT avec un objet JSON valide (sans texte autour, sans balises markdown), au format :
{"number":string|null,"issue_date":"YYYY-MM-DD"|null,"due_date":"YYYY-MM-DD"|null,"client_name":string|null,"client_email":string|null,"client_address":string|null,"client_siret":string|null,"tax_rate":number|null,"total":number|null,"lines":[{"description":string,"quantity":number,"unit_price":number}]}
Règles : le client est le destinataire (pas l'émetteur). unit_price est HT. tax_rate en pourcentage (0 si "TVA non applicable"). total = montant TTC. Montants en nombres (pas de symbole). null si absent.`;

export async function extractInvoiceFromPdf(base64: string, filename: string): Promise<ExtractedInvoice> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("IA non configurée.");
  let runId: string | undefined;
  const provider = createOpenAI({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      if (runId) headers.set("X-Lovable-AIG-Run-ID", runId);
      const res = await fetch(input, { ...init, headers });
      runId ??= res.headers.get("X-Lovable-AIG-Run-ID") ?? undefined;
      if (res.status === 402) throw new Error("Crédits IA épuisés (Réglages → Plans & crédits).");
      if (res.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
      if (res.status === 403) throw new Error("Accès IA refusé pour cet espace de travail.");
      return res;
    },
  });
  let streamError: unknown;
  const result = streamText({
    model: provider.responses("openai/gpt-6-astra"),
    maxRetries: 0,
    onError: ({ error }) => { streamError = error; },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: PROMPT },
          { type: "file", filename, data: base64, mediaType: "application/pdf" },
        ],
      },
    ],
    providerOptions: {
      openai: {
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        store: false,
        include: ["reasoning.encrypted_content"],
      },
    },
  });
  const text = await result.text;
  if (streamError) throw streamError instanceof Error ? streamError : new Error(String(streamError));
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("L'IA n'a pas pu lire cette facture.");
  const raw = JSON.parse(match[0]);
  return {
    number: raw.number ?? null,
    issue_date: raw.issue_date ?? null,
    due_date: raw.due_date ?? null,
    client_name: raw.client_name ?? null,
    client_email: raw.client_email ?? null,
    client_address: raw.client_address ?? null,
    client_siret: raw.client_siret ?? null,
    tax_rate: typeof raw.tax_rate === "number" ? raw.tax_rate : null,
    total: typeof raw.total === "number" ? raw.total : null,
    lines: Array.isArray(raw.lines)
      ? raw.lines.map((l: any) => ({
          description: String(l.description ?? ""),
          quantity: Number(l.quantity) || 1,
          unit_price: Number(l.unit_price) || 0,
        }))
      : [],
  };
}
