
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS end_at timestamptz,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS google_event_id text UNIQUE,
  ADD COLUMN IF NOT EXISTS google_calendar_id text DEFAULT 'primary',
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz;

CREATE TABLE IF NOT EXISTS public.google_calendar_sync (
  id boolean PRIMARY KEY DEFAULT true,
  calendar_id text NOT NULL DEFAULT 'primary',
  sync_token text,
  last_full_sync_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT singleton CHECK (id = true)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_calendar_sync TO authenticated;
GRANT ALL ON public.google_calendar_sync TO service_role;

ALTER TABLE public.google_calendar_sync ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff manage sync state" ON public.google_calendar_sync;
CREATE POLICY "Staff manage sync state" ON public.google_calendar_sync
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(),'admin'::app_role) OR private.has_role(auth.uid(),'collaborator'::app_role) OR private.has_role(auth.uid(),'accountant'::app_role))
  WITH CHECK (private.has_role(auth.uid(),'admin'::app_role) OR private.has_role(auth.uid(),'collaborator'::app_role) OR private.has_role(auth.uid(),'accountant'::app_role));

INSERT INTO public.google_calendar_sync (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
