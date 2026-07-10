ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS notion_page_id text;
CREATE UNIQUE INDEX IF NOT EXISTS tasks_notion_page_id_key ON public.tasks (notion_page_id) WHERE notion_page_id IS NOT NULL;