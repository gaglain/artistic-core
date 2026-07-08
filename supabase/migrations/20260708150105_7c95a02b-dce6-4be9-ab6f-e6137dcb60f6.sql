
CREATE TABLE public.page_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  block_type text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.page_sections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_sections TO authenticated;
GRANT ALL ON public.page_sections TO service_role;

ALTER TABLE public.page_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "page_sections_public_read" ON public.page_sections
  FOR SELECT USING (is_published = true);

CREATE POLICY "page_sections_staff_write" ON public.page_sections
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TRIGGER update_page_sections_updated_at
  BEFORE UPDATE ON public.page_sections
  FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE INDEX idx_page_sections_page_pos ON public.page_sections (page, position);

-- Storage policies for site-assets
CREATE POLICY "site_assets_staff_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-assets' AND public.is_staff(auth.uid()));

CREATE POLICY "site_assets_staff_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'site-assets' AND public.is_staff(auth.uid()))
  WITH CHECK (bucket_id = 'site-assets' AND public.is_staff(auth.uid()));

CREATE POLICY "site_assets_staff_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'site-assets' AND public.is_staff(auth.uid()));

CREATE POLICY "site_assets_read_all" ON storage.objects
  FOR SELECT USING (bucket_id = 'site-assets');
