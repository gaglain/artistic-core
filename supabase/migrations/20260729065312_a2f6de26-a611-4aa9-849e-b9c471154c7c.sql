ALTER TABLE public.task_time_entries ALTER COLUMN task_id DROP NOT NULL;
ALTER TABLE public.task_time_entries ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;
ALTER TABLE public.task_time_entries ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
ALTER TABLE public.task_time_entries ADD COLUMN IF NOT EXISTS label text;