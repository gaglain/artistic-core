
REVOKE EXECUTE ON FUNCTION public.notify_task_assigned() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_meeting_scheduled() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_inbound_email() FROM PUBLIC, anon, authenticated;
