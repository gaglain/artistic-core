import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { z } from "zod";
import { Link } from "@tanstack/react-router";

const searchSchema = z.object({ redirect: z.string().optional() }).catch({} as any);

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Connexion — Studio OS" }, { name: "robots", content: "noindex" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = useSearch({ from: "/auth" });

  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // getSession() lit le localStorage : redirection immédiate au lancement
      // de la PWA si la session est encore valide, sans dépendre du réseau.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session?.user) {
        navigate({ to: redirect ?? "/dashboard", replace: true });
        return;
      }
      // Sinon, tenter un rafraîchissement avec le refresh token persisté.
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (cancelled) return;
      if (refreshed.session?.user) {
        navigate({ to: redirect ?? "/dashboard", replace: true });
        return;
      }
      setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, redirect]);

  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <span className="text-sm text-muted-foreground animate-pulse">Connexion…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-8">
          <span className="w-9 h-9 rounded-full bg-accent flex items-center justify-center text-accent-foreground font-serif text-lg">S</span>
          <span className="font-serif text-2xl">Studio OS</span>
        </Link>
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="font-serif text-2xl">Espace membre</CardTitle>
            <CardDescription>Studio, collaborateurs et clients.</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="signin">
              <TabsList className="grid grid-cols-3 mb-6">
                <TabsTrigger value="signin">Connexion</TabsTrigger>
                <TabsTrigger value="signup">Inscription</TabsTrigger>
                <TabsTrigger value="magic">Lien email</TabsTrigger>
              </TabsList>
              <TabsContent value="signin"><SignInForm redirect={redirect} /></TabsContent>
              <TabsContent value="signup"><SignUpForm redirect={redirect} /></TabsContent>
              <TabsContent value="magic"><MagicLinkForm /></TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SignInForm({ redirect }: { redirect?: string }) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    navigate({ to: redirect ?? "/dashboard" });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><Label htmlFor="si-email">Email</Label><Input id="si-email" name="email" type="email" required /></div>
      <div><Label htmlFor="si-password">Mot de passe</Label><Input id="si-password" name="password" type="password" required /></div>
      <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={loading}>
        {loading ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  );
}

function SignUpForm({ redirect }: { redirect?: string }) {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const full_name = String(form.get("full_name") ?? "");
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin, data: { full_name } },
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Compte créé. Bienvenue.");
    navigate({ to: redirect ?? "/dashboard" });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><Label htmlFor="su-name">Nom complet</Label><Input id="su-name" name="full_name" required maxLength={120} /></div>
      <div><Label htmlFor="su-email">Email</Label><Input id="su-email" name="email" type="email" required /></div>
      <div><Label htmlFor="su-password">Mot de passe</Label><Input id="su-password" name="password" type="password" required minLength={8} /></div>
      <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground" disabled={loading}>
        {loading ? "Création…" : "Créer un compte"}
      </Button>
      <p className="text-xs text-muted-foreground text-center">Le premier compte créé devient administrateur du studio.</p>
    </form>
  );
}

function MagicLinkForm() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: String(form.get("email") ?? ""),
      options: { emailRedirectTo: window.location.origin },
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    setSent(true);
  }

  if (sent) return <p className="text-sm text-muted-foreground">Un lien de connexion a été envoyé par email.</p>;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><Label htmlFor="mg-email">Email</Label><Input id="mg-email" name="email" type="email" required /></div>
      <Button type="submit" className="w-full" variant="outline" disabled={loading}>
        {loading ? "Envoi…" : "Recevoir un lien de connexion"}
      </Button>
      <p className="text-xs text-muted-foreground">Idéal pour les clients qui n'ont pas encore de mot de passe.</p>
    </form>
  );
}
