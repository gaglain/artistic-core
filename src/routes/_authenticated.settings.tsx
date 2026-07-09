import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { saveMyPushToken } from "@/lib/push.functions";
import { sendTestEmail } from "@/lib/mail.functions";
import { ensurePushSupported, registerPushToken } from "@/integrations/firebase/messaging";
import { Switch } from "@/components/ui/switch";
import { BillingSettingsCard } from "@/components/billing-settings-card";
import { EmailTemplatesCard } from "@/components/email-templates-card";

type Prefs = {
  notify_lead: boolean;
  notify_validation: boolean;
  notify_invoice: boolean;
};
const DEFAULT_PREFS: Prefs = {
  notify_lead: true,
  notify_validation: true,
  notify_invoice: true,
};
const PREF_LABELS: Record<keyof Prefs, { title: string; desc: string }> = {
  notify_lead: {
    title: "Nouveau contact / lead",
    desc: "Un visiteur envoie le formulaire de contact.",
  },
  notify_validation: {
    title: "Demandes de validation",
    desc: "Un document, devis ou livrable attend votre validation.",
  },
  notify_invoice: {
    title: "Facture émise",
    desc: "Une nouvelle facture a été créée ou envoyée.",
  },
};

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Réglages — Studio OS" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const [profile, setProfile] = useState<any>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [userId, setUserId] = useState<string | null>(null);
  const savePushToken = useServerFn(saveMyPushToken);
  const sendTest = useServerFn(sendTestEmail);
  const [testBusy, setTestBusy] = useState(false);
  const [testTo, setTestTo] = useState("");

  async function sendTestNow() {
    if (!testTo) return toast.error("Renseigne un email destinataire.");
    setTestBusy(true);
    try {
      await sendTest({ data: { to: testTo } });
      toast.success(`Email de test envoyé à ${testTo}.`);
    } catch (e: any) {
      toast.error(e?.message || "Envoi impossible.");
    } finally {
      setTestBusy(false);
    }
  }

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      setUserId(data.user.id);
      const [p, r] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", data.user.id),
      ]);
      setProfile(p.data);
      setRoles((r.data ?? []).map((x: any) => x.role));
      const { data: subs } = await supabase
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", data.user.id)
        .limit(1);
      setPushEnabled((subs?.length ?? 0) > 0);
      const { data: pref } = await supabase
        .from("notification_preferences")
        .select("notify_lead, notify_validation, notify_invoice")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (pref) setPrefs(pref as Prefs);
    });
    ensurePushSupported().then(setPushSupported);
  }, []);

  async function togglePref(key: keyof Prefs, value: boolean) {
    if (!userId) return;
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    const { error } = await supabase
      .from("notification_preferences")
      .upsert({ user_id: userId, ...next }, { onConflict: "user_id" });
    if (error) {
      setPrefs(previous);
      toast.error("Impossible d'enregistrer la préférence.");
    }
  }

  async function enablePush() {
    setPushBusy(true);
    try {
      const token = await registerPushToken();
      await savePushToken({ data: { token, userAgent: navigator.userAgent } });
      setPushEnabled(true);
      toast.success("Notifications push activées.");
    } catch (e: any) {
      toast.error(e?.message || "Activation impossible.");
    } finally {
      setPushBusy(false);
    }
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profile) return;
    const form = new FormData(e.currentTarget);
    const { error } = await supabase.from("profiles").update({
      full_name: String(form.get("full_name") || ""),
      phone: String(form.get("phone") || "") || null,
      company: String(form.get("company") || "") || null,
    }).eq("id", profile.id);
    if (error) return toast.error(error.message);
    toast.success("Profil mis à jour.");
  }

  return (
    <div className="p-8 max-w-4xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Compte</p>
      <h1 className="font-serif text-4xl mb-8">Réglages</h1>

      <div className="grid md:grid-cols-3 gap-6">
        <Card className="md:col-span-2">
          <CardHeader><CardTitle className="font-serif">Profil</CardTitle></CardHeader>
          <CardContent>
            {profile ? (
              <form onSubmit={save} className="space-y-4">
                <div><Label>Nom complet</Label><Input name="full_name" defaultValue={profile.full_name ?? ""} /></div>
                <div><Label>Email</Label><Input value={profile.email ?? ""} disabled /></div>
                <div><Label>Téléphone</Label><Input name="phone" defaultValue={profile.phone ?? ""} /></div>
                <div><Label>Entreprise / studio</Label><Input name="company" defaultValue={profile.company ?? ""} /></div>
                <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Chargement…</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="font-serif">Rôles</CardTitle></CardHeader>
          <CardContent>
            {roles.length ? (
              <ul className="space-y-2 text-sm">
                {roles.map((r) => <li key={r} className="px-3 py-2 bg-secondary/50 rounded-md">{r}</li>)}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucun rôle attribué.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 space-y-4">
        <Card>
          <CardHeader><CardTitle className="font-serif">Email (SMTP Infomaniak)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Envoi via <strong>laurent@gaglain.fr</strong> (SMTP Infomaniak). Teste la configuration en envoyant un email à ton adresse.
            </p>
            <div className="flex gap-2">
              <Input
                type="email"
                placeholder="destinataire@exemple.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
              <Button
                onClick={sendTestNow}
                disabled={testBusy}
                className="bg-accent hover:bg-accent/90 text-accent-foreground shrink-0"
              >
                {testBusy ? "Envoi…" : "Envoyer un test"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="font-serif">Notifications push</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!pushSupported ? (
              <p className="text-sm text-muted-foreground">
                Ce navigateur ne supporte pas les notifications push. Utilisez Chrome, Edge ou Firefox sur desktop, ou installez l'app sur Android.
              </p>
            ) : pushEnabled ? (
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                  Notifications activées sur cet appareil. Vous recevrez une alerte pour chaque nouveau contact.
                </p>
                <Button variant="outline" onClick={enablePush} disabled={pushBusy}>
                  Réactiver
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                  Recevez une notification instantanée sur cet appareil dès qu'un nouveau contact est créé.
                </p>
                <Button onClick={enablePush} disabled={pushBusy} className="bg-accent hover:bg-accent/90 text-accent-foreground">
                  {pushBusy ? "Activation…" : "Activer les notifications"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="font-serif">Préférences de notifications</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Choisissez les événements pour lesquels vous souhaitez recevoir une alerte (push + notifications in-app).
            </p>
            <div className="divide-y divide-border/60">
              {(Object.keys(PREF_LABELS) as (keyof Prefs)[]).map((key) => (
                <div key={key} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{PREF_LABELS[key].title}</p>
                    <p className="text-xs text-muted-foreground">{PREF_LABELS[key].desc}</p>
                  </div>
                  <Switch
                    checked={prefs[key]}
                    onCheckedChange={(v) => togglePref(key, v)}
                    disabled={!userId}
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <BillingSettingsCard />

        <EmailTemplatesCard />

        <Card>
          <CardHeader><CardTitle className="font-serif">À venir</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground grid md:grid-cols-2 gap-x-6 gap-y-2">
            <div>· Gestion des collaborateurs et rôles</div>
            <div>· Templates de projet et checklists</div>
            <div>· Automatisations (règles trigger → action)</div>
            <div>· Templates d'emails Resend</div>
            <div>· Circuits de validation configurables</div>
            <div>· Journal d'activité complet</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
