
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS default_hourly_rate numeric(10,2);

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS estimated_minutes integer,
  ADD COLUMN IF NOT EXISTS hourly_rate numeric(10,2);

CREATE TABLE IF NOT EXISTS public.task_time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid,
  minutes integer NOT NULL CHECK (minutes > 0),
  occurred_on date NOT NULL DEFAULT (now()::date),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_time_entries TO authenticated;
GRANT ALL ON public.task_time_entries TO service_role;

ALTER TABLE public.task_time_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage time entries"
  ON public.task_time_entries
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TRIGGER trg_task_time_entries_updated_at
  BEFORE UPDATE ON public.task_time_entries
  FOR EACH ROW EXECUTE FUNCTION public.tg_updated_at();

CREATE INDEX IF NOT EXISTS idx_task_time_entries_task ON public.task_time_entries(task_id);
CREATE INDEX IF NOT EXISTS idx_task_time_entries_date ON public.task_time_entries(occurred_on);
