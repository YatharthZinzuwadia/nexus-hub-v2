-- ============================================================================
-- WORKSPACE REPAIRS
-- ============================================================================
-- Fixes for gaps between the app and the first schema. Safe to run more than
-- once and never removes data.
-- ============================================================================

-- The app writes this column on every new project, but it was never created,
-- so adding a project failed.
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS featured_image TEXT;

-- Notes could be written and deleted but not edited.
DROP POLICY IF EXISTS "Users can update own notes" ON public.notes;
CREATE POLICY "Users can update own notes"
  ON public.notes FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Profiles hold emails and integration tokens. With guest sign-in on, "every
-- signed-in user can read every profile" meant anyone could. Own row only.
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

-- Views run as their owner by default, which skips row level security. Totals
-- are subqueries: joining all three tables multiplied the star count.
DROP VIEW IF EXISTS public.profile_stats;
CREATE VIEW public.profile_stats WITH (security_invoker = true) AS
SELECT
  p.id,
  p.name,
  p.handle,
  p.avatar_url,
  (SELECT count(*) FROM public.projects x WHERE x.user_id = p.id) AS total_projects,
  (SELECT count(*) FROM public.tasks x WHERE x.user_id = p.id) AS total_tasks,
  (SELECT count(*) FROM public.tasks x WHERE x.user_id = p.id AND x.status = 'done') AS completed_tasks,
  (SELECT count(*) FROM public.files x WHERE x.user_id = p.id AND x.type = 'file') AS total_files,
  (SELECT COALESCE(sum(x.stars), 0) FROM public.projects x WHERE x.user_id = p.id) AS total_stars
FROM public.profiles p;

-- Same reason: this one let any caller ask for any user's total.
ALTER FUNCTION public.get_user_storage_bytes(UUID) SECURITY INVOKER;

-- New accounts: two people with the same name before the @ used to collide on
-- the unique handle, which left the second one without a profile, and without
-- a profile nothing can be saved. A taken handle now gets a suffix.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  wanted TEXT := COALESCE(NULLIF(NEW.raw_user_meta_data->>'handle', ''), NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), NEW.id::text);
  shown TEXT := COALESCE(NULLIF(NEW.raw_user_meta_data->>'name', ''), NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'User');
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE handle = wanted) THEN
    wanted := wanted || '_' || substr(NEW.id::text, 1, 8);
  END IF;
  INSERT INTO public.profiles (id, email, name, handle)
  VALUES (NEW.id, NEW.email, shown, wanted)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block a sign-up over a profile
  RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END $$;

-- Anyone the old version left without a profile gets one now.
INSERT INTO public.profiles (id, email, name, handle)
SELECT u.id, u.email,
       COALESCE(NULLIF(u.raw_user_meta_data->>'name', ''), NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''), 'User'),
       'user_' || replace(u.id::text, '-', '')
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT DO NOTHING;

-- Activity log -----------------------------------------------------------------
-- One writer for all of it. It checks that the account still exists: deleting
-- an account deletes its rows, and logging those deletions made it fail.
CREATE OR REPLACE FUNCTION public.log_activity(p_user UUID, p_event TEXT, p_kind TEXT, p_id UUID, p_meta JSONB)
RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO public.analytics_events (user_id, event_type, resource_type, resource_id, metadata)
  SELECT p_user, p_event, p_kind, p_id, p_meta
  WHERE EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user);
$$;
REVOKE ALL ON FUNCTION public.log_activity(UUID, TEXT, TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.track_project_events()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.log_activity(OLD.user_id, 'project_deleted', 'project', OLD.id, jsonb_build_object('title', OLD.title));
  ELSE
    PERFORM public.log_activity(NEW.user_id, CASE TG_OP WHEN 'INSERT' THEN 'project_created' ELSE 'project_updated' END,
                                'project', NEW.id, jsonb_build_object('title', NEW.title));
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.track_task_completion()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'done' AND OLD.status <> 'done' THEN
    UPDATE public.tasks SET completed_at = now() WHERE id = NEW.id AND completed_at IS NULL;
    PERFORM public.log_activity(NEW.user_id, 'task_completed', 'task', NEW.id, jsonb_build_object('title', NEW.title));
  END IF;
  RETURN NULL;
END $$;

-- New tasks and uploads had event types but nothing that recorded them.
CREATE OR REPLACE FUNCTION public.track_new_item()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'tasks' THEN
    PERFORM public.log_activity(NEW.user_id, 'task_created', 'task', NEW.id, jsonb_build_object('title', NEW.title));
  ELSIF NEW.type = 'file' THEN
    PERFORM public.log_activity(NEW.user_id, 'file_uploaded', 'file', NEW.id, jsonb_build_object('name', NEW.name));
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS on_task_added ON public.tasks;
CREATE TRIGGER on_task_added AFTER INSERT ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.track_new_item();
DROP TRIGGER IF EXISTS on_file_added ON public.files;
CREATE TRIGGER on_file_added AFTER INSERT ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.track_new_item();
