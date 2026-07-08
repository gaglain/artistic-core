
-- Tighten public lead insert to require basic fields
DROP POLICY IF EXISTS "leads_public_insert" ON public.leads;
DROP POLICY IF EXISTS "leads_auth_insert" ON public.leads;
CREATE POLICY "leads_public_insert" ON public.leads FOR INSERT TO anon
  WITH CHECK (email IS NOT NULL AND full_name IS NOT NULL AND message IS NOT NULL);
CREATE POLICY "leads_auth_insert" ON public.leads FOR INSERT TO authenticated
  WITH CHECK (email IS NOT NULL AND full_name IS NOT NULL AND message IS NOT NULL);

-- SECURITY DEFINER helpers: only callable server-side by supabase auth, revoke from public/anon.
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff(UUID) TO authenticated, service_role;
