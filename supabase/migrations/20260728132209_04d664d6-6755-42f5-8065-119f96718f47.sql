ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS documents_task_id_idx ON public.documents(task_id);