import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageSections, usePageHasSections } from "@/components/page-sections";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { pageSeoQueryOptions, buildSeoMeta, globalBrandQueryOptions, globalSeoQueryOptions, webPageJsonLd, type SeoData, type BrandData } from "@/lib/seo-content";

const schema = z.object({
  full_name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  company: z.string().trim().max(200).optional().or(z.literal("")),
  activity_type: z.string().optional(),
  message: z.string().trim().min(10).max(2000),
});

export const Route = createFileRoute("/contact")({
  loader: async ({ context }) => {
    const [page, global, brand] = await Promise.all([
      context.queryClient.ensureQueryData(pageSeoQueryOptions("contact")).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalSeoQueryOptions()).catch(() => ({} as SeoData)),
      context.queryClient.ensureQueryData(globalBrandQueryOptions()).catch(() => ({} as BrandData)),
    ]);
    return { seo: { page, global, brand } };
  },
  head: ({ loaderData }) => ({
    meta: [
      ...buildSeoMeta({
        page: loaderData?.seo?.page ?? {},
        global: loaderData?.seo?.global,
        brand: loaderData?.seo?.brand,
        fallback: {
          title: "Contact — Studio OS",
          description: "Parlez-moi de votre projet. Réponse sous 48 heures ouvrées.",
        },
      }),
      { property: "og:url", content: "/contact" },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
    scripts: [
      webPageJsonLd({
        type: "ContactPage",
        name: loaderData?.seo?.page?.title ?? "Contact",
        description: loaderData?.seo?.page?.description,
        path: "/contact",
        image: loaderData?.seo?.page?.og_image ?? loaderData?.seo?.global?.og_image,
      }),
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const hasSections = usePageHasSections("contact");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      full_name: form.get("full_name"),
      email: form.get("email"),
      company: form.get("company") || "",
      activity_type: form.get("activity_type") || "",
      message: form.get("message"),
    });
    if (!parsed.success) {
      toast.error("Vérifiez les champs du formulaire.");
      return;
    }
    setLoading(true);
    const { data: inserted, error } = await supabase
      .from("leads")
      .insert({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        company: parsed.data.company || null,
        activity_type: parsed.data.activity_type || null,
        message: parsed.data.message,
      })
      .select("id")
      .maybeSingle();
    setLoading(false);
    if (error) {
      toast.error("Impossible d'envoyer le message. Réessayez.");
      return;
    }
    if (inserted?.id) {
      // Fire-and-forget push notification to admins
      fetch("/api/public/notify-new-lead", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: inserted.id }),
      }).catch(() => {});
    }
    setSent(true);
    toast.success("Message envoyé. Je reviens vers vous rapidement.");
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <PageSections page="contact" />
      <main className="container-studio py-20 max-w-2xl">
        {!hasSections && <>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Contact</p>
          <h1 className="font-serif text-5xl mb-4">Un projet en tête ?</h1>
          <p className="text-muted-foreground mb-10">Décrivez-moi ce que vous préparez. Je réponds sous 48 heures ouvrées.</p>
        </>}
        {sent ? (
          <div className="p-8 bg-card border border-border/60 rounded-lg">
            <h2 className="font-serif text-2xl mb-2">Message reçu.</h2>
            <p className="text-muted-foreground">Je reviens vers vous rapidement.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="full_name">Nom complet</Label>
                <Input id="full_name" name="full_name" required maxLength={120} />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required maxLength={255} />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="company">Entreprise / groupe</Label>
                <Input id="company" name="company" maxLength={200} />
              </div>
              <div>
                <Label htmlFor="activity_type">Type de projet</Label>
                <Select name="activity_type">
                  <SelectTrigger id="activity_type"><SelectValue placeholder="Sélectionner…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="graphisme">Graphisme / DA</SelectItem>
                    <SelectItem value="marketing">Direction marketing</SelectItem>
                    <SelectItem value="social">Community management</SelectItem>
                    <SelectItem value="booking">Booking / tournée</SelectItem>
                    <SelectItem value="autre">Autre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="message">Votre message</Label>
              <Textarea id="message" name="message" required minLength={10} maxLength={2000} rows={6} />
            </div>
            <Button type="submit" size="lg" disabled={loading} className="bg-accent hover:bg-accent/90 text-accent-foreground">
              {loading ? "Envoi…" : "Envoyer"}
            </Button>
          </form>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
