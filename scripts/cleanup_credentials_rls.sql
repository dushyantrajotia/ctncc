-- Run this once in Supabase Dashboard -> SQL Editor if SUPABASE_SERVICE_ROLE_KEY is not configured.
-- 1. Allow admin/backend deletes on credentials (or tighten to service_role if using service role key):
CREATE POLICY IF NOT EXISTS "Allow delete on credentials"
  ON public.credentials
  FOR DELETE
  USING (true);

-- 2. Remove any leftover credential rows for cadets no longer in public.cadets:
DELETE FROM public.credentials c
WHERE NOT EXISTS (
  SELECT 1 FROM public.cadets k WHERE k.reg_no = c.reg_no
);
