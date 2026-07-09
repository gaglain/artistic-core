
-- 1) Private schema for internal helpers (not exposed via PostgREST)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM public, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- 2) Recreate has_role and is_staff in private schema
CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION private.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin','collaborator','accountant')
  )
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM public, anon;
REVOKE ALL ON FUNCTION private.is_staff(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_staff(uuid) TO authenticated, service_role;

-- 3) Recreate all policies that referenced public.has_role / public.is_staff
--    pointing to the private schema versions.

-- user_roles
DROP POLICY IF EXISTS user_roles_select_own ON public.user_roles;
DROP POLICY IF EXISTS user_roles_admin_all ON public.user_roles;
CREATE POLICY user_roles_select_own ON public.user_roles FOR SELECT
  USING ((user_id = auth.uid()) OR private.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY user_roles_admin_all ON public.user_roles FOR ALL
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

-- Helper to recreate a simple "staff ALL" policy
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname, cmd
           FROM pg_policies
           WHERE (qual LIKE '%is_staff(%' OR with_check LIKE '%is_staff(%'
                  OR qual LIKE '%has_role(%' OR with_check LIKE '%has_role(%')
             AND NOT (schemaname='public' AND tablename='user_roles')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- Recreate policies (mirroring original definitions, swapping schema)
CREATE POLICY companies_staff ON public.companies FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY clients_staff ON public.clients FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY contacts_staff ON public.contacts FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY opportunities_staff ON public.opportunities FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY projects_staff ON public.projects FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY project_phases_staff ON public.project_phases FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY tasks_staff ON public.tasks FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY meetings_staff ON public.meetings FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY documents_staff ON public.documents FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY messages_staff ON public.messages FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY reviews_staff ON public.project_reviews FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY activity_staff_read ON public.activity_logs FOR SELECT USING (private.is_staff(auth.uid()));
CREATE POLICY portfolio_auth_read ON public.portfolio_projects FOR SELECT USING ((is_published = true) OR private.is_staff(auth.uid()));
CREATE POLICY portfolio_staff_write ON public.portfolio_projects FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY testimonials_staff_write ON public.testimonials FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY services_staff_write ON public.services FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY content_blocks_staff_write ON public.content_blocks FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY leads_staff_read ON public.leads FOR SELECT USING (private.is_staff(auth.uid()));
CREATE POLICY leads_staff_write ON public.leads FOR UPDATE USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY leads_staff_delete ON public.leads FOR DELETE USING (private.is_staff(auth.uid()));
CREATE POLICY social_posts_staff ON public.social_posts FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY invoices_staff ON public.invoices FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY inbound_emails_staff ON public.inbound_emails FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY invoice_items_staff ON public.invoice_items FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY expenses_staff ON public.expenses FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY payments_staff ON public.payments FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY "Staff can manage recurrences" ON public.client_recurrences FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY "Staff can manage time entries" ON public.task_time_entries FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));
CREATE POLICY page_sections_staff_write ON public.page_sections FOR ALL USING (private.is_staff(auth.uid())) WITH CHECK (private.is_staff(auth.uid()));

-- storage.objects
CREATE POLICY resources_staff_read ON storage.objects FOR SELECT USING ((bucket_id = 'resources') AND private.is_staff(auth.uid()));
CREATE POLICY resources_staff_insert ON storage.objects FOR INSERT WITH CHECK ((bucket_id = 'resources') AND private.is_staff(auth.uid()));
CREATE POLICY resources_staff_update ON storage.objects FOR UPDATE USING ((bucket_id = 'resources') AND private.is_staff(auth.uid())) WITH CHECK ((bucket_id = 'resources') AND private.is_staff(auth.uid()));
CREATE POLICY resources_staff_delete ON storage.objects FOR DELETE USING ((bucket_id = 'resources') AND private.is_staff(auth.uid()));
CREATE POLICY site_assets_staff_write ON storage.objects FOR INSERT WITH CHECK ((bucket_id = 'site-assets') AND private.is_staff(auth.uid()));
CREATE POLICY site_assets_staff_update ON storage.objects FOR UPDATE USING ((bucket_id = 'site-assets') AND private.is_staff(auth.uid())) WITH CHECK ((bucket_id = 'site-assets') AND private.is_staff(auth.uid()));
CREATE POLICY site_assets_staff_delete ON storage.objects FOR DELETE USING ((bucket_id = 'site-assets') AND private.is_staff(auth.uid()));

-- 4) Drop the now-unused public.has_role / public.is_staff
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);
DROP FUNCTION IF EXISTS public.is_staff(uuid);

-- 5) Restrict profiles SELECT to owner + staff
DROP POLICY IF EXISTS profiles_select_own_or_authenticated ON public.profiles;
CREATE POLICY profiles_select_own_or_staff ON public.profiles FOR SELECT
  USING (auth.uid() = id OR private.is_staff(auth.uid()));
