import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/notification-bell";
import { InboxBell } from "@/components/inbox-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import { TimeTrackerWidget } from "@/components/time-tracker-widget";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // Session locale d'abord (localStorage) : évite de renvoyer vers /auth au
    // démarrage de la PWA quand le réseau est lent ou indisponible.
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;
    if (session?.user) {
      return { user: session.user };
    }
    // Pas de session en mémoire/localStorage : tenter un rafraîchissement via
    // le refresh token persisté (cas du redémarrage à froid de la PWA).
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session?.user) {
      return { user: refreshed.session.user };
    }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  // Enregistre le service worker de notifications au démarrage pour que la
  // pastille (badge) reste synchronisée même app fermée.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/firebase-messaging-sw.js", { scope: "/" })
      .catch(() => {});
  }, []);

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b border-border/60 px-4 sticky top-0 bg-background/90 backdrop-blur z-30">
            <SidebarTrigger />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <InboxBell />
              <NotificationBell />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto">
            <Outlet />
          </main>
        </div>
        <TimeTrackerWidget />
      </div>
    </SidebarProvider>
  );
}
