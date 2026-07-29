import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type StaffRole = "admin" | "collaborator" | "accountant" | "viewer" | "client";

export interface CurrentUser {
  user: User | null;
  roles: StaffRole[];
  isStaff: boolean;
  loading: boolean;
}

export function useCurrentUser(): CurrentUser {
  const [state, setState] = useState<CurrentUser>({
    user: null,
    roles: [],
    isStaff: false,
    loading: true,
  });

  useEffect(() => {
    let mounted = true;

    async function load(user: User | null) {
      if (!user) {
        if (mounted) setState({ user: null, roles: [], isStaff: false, loading: false });
        return;
      }
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      const roles = (data ?? []).map((r) => r.role as StaffRole);
      const isStaff = roles.some((r) => r === "admin" || r === "collaborator" || r === "accountant");
      if (mounted) setState({ user, roles, isStaff, loading: false });
    }

    // Session locale (localStorage) en priorité pour rester connecté au
    // lancement de la PWA même sans réseau immédiat.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        void load(data.session.user);
        return;
      }
      void supabase.auth.getUser().then(({ data: userData }) => load(userData.user));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      load(session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}

export async function signOutAndRedirect(navigate: (path: string) => void) {
  await supabase.auth.signOut();
  navigate("/auth");
}