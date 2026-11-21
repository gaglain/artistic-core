ALTER TABLE public.content_blocks ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;
UPDATE public.content_blocks SET is_published = true;
ALTER POLICY content_blocks_auth_read ON public.content_blocks TO authenticated USING (is_published OR private.is_staff(auth.uid()));
ALTER POLICY content_blocks_public_read ON public.content_blocks TO anon USING (is_published);
ALTER POLICY testimonials_auth_read ON public.testimonials TO authenticated USING (is_published OR private.is_staff(auth.uid()));
ALTER POLICY services_auth_read ON public.services TO authenticated USING (is_published OR private.is_staff(auth.uid()));
ALTER POLICY site_assets_read_all ON storage.objects TO authenticated USING (bucket_id = 'site-assets' AND private.is_staff(auth.uid()));