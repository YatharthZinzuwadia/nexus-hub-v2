-- ============================================================================
-- AUTOMATION ENGINE
-- ============================================================================
-- An automation is WHEN (trigger) -> IF (conditions) -> THEN (actions). It all
-- runs inside Postgres, so it works with the browser closed:
--
--   task / project / file events   row triggers on those tables
--   schedules                      pg_cron calls automation.tick() every minute
--   incoming webhooks              public.automation_hook(token, payload)
--   "Run now" and the four agents  public.run_automation(), public.run_agent()
--
-- Every write an automation wants to make is first a row in
-- automation_changes. With "ask first" on it waits there for approval,
-- otherwise it is applied at once. Either way the old values are kept, so a
-- run can be undone.
--
-- Internals live in the schema "automation", which the API does not expose.
-- Safe to run more than once.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS automation;
REVOKE ALL ON SCHEMA automation FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- The first schema had a placeholder "automations" table that nothing used.
-- If it holds rows anyway they are kept under another name.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'automations' AND column_name = 'action_type') THEN
    IF EXISTS (SELECT 1 FROM public.automations) THEN
      ALTER TABLE public.automations RENAME TO automations_legacy;
    ELSE
      DROP TABLE public.automations;
    END IF;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  -- WHEN
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'schedule', 'task_created', 'task_moved', 'project_created', 'file_uploaded', 'webhook')),
  trigger_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  -- IF: what it looks at, and the checks that all have to pass
  subject TEXT NOT NULL DEFAULT 'none' CHECK (subject IN ('tasks', 'projects', 'files', 'none')),
  conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- THEN
  actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ask_first BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  -- Written by the engine only (see automation.check_automation)
  hook_token TEXT UNIQUE,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  run_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0, -- failures in a row
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automations_by_user ON public.automations(user_id, created_at);
CREATE INDEX IF NOT EXISTS automations_due ON public.automations(next_run_at) WHERE is_active;
CREATE INDEX IF NOT EXISTS automations_events ON public.automations(user_id, trigger_type) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.automation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  automation_id UUID REFERENCES public.automations(id) ON DELETE SET NULL,
  agent TEXT, -- set when one of the four agents was run by hand
  title TEXT NOT NULL, -- the name at the time, so history survives a delete
  source TEXT NOT NULL CHECK (source IN ('manual', 'schedule', 'event', 'webhook')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'waiting', 'done', 'failed', 'discarded', 'replaced', 'undone')),
  about TEXT, -- the task, project or file that set it off
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS automation_runs_by_user ON public.automation_runs(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS automation_runs_by_automation ON public.automation_runs(automation_id, started_at DESC);
CREATE INDEX IF NOT EXISTS automation_runs_by_age ON public.automation_runs(started_at);

CREATE TABLE IF NOT EXISTS public.automation_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.automation_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('update_task', 'create_task', 'update_project', 'webhook')),
  target_id UUID,
  title TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  params JSONB NOT NULL DEFAULT '{}'::jsonb,
  suggested BOOLEAN NOT NULL DEFAULT true, -- ticked to begin with
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'applied', 'rejected', 'failed', 'undone')),
  before JSONB, -- old values of the columns it changed
  after JSONB,
  request_id BIGINT, -- pg_net request of a webhook
  error TEXT
);
CREATE INDEX IF NOT EXISTS automation_changes_by_run ON public.automation_changes(run_id, seq);
CREATE INDEX IF NOT EXISTS automation_changes_requests ON public.automation_changes(request_id) WHERE request_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  run_id UUID REFERENCES public.automation_runs(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'message' CHECK (kind IN ('message', 'approval', 'problem')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  href TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS notifications_by_user ON public.notifications(user_id, created_at DESC);

-- ============================================================================
-- 2. ACCESS
-- ============================================================================
-- People own their automations outright. Runs, changes and notifications are
-- written by the engine; people can read them, clear them, and mark
-- notifications read.

ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.automations, public.automation_runs, public.automation_changes, public.notifications FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automations TO authenticated;
GRANT SELECT, DELETE ON public.automation_runs TO authenticated;
GRANT SELECT ON public.automation_changes TO authenticated;
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

DROP POLICY IF EXISTS "Own automations" ON public.automations;
CREATE POLICY "Own automations" ON public.automations FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Read own runs" ON public.automation_runs;
CREATE POLICY "Read own runs" ON public.automation_runs FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Clear own runs" ON public.automation_runs;
CREATE POLICY "Clear own runs" ON public.automation_runs FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Read own changes" ON public.automation_changes;
CREATE POLICY "Read own changes" ON public.automation_changes FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Own notifications" ON public.notifications;
CREATE POLICY "Own notifications" ON public.notifications FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================================
-- 3. SMALL HELPERS
-- ============================================================================

-- "1 task", "3 tasks"
CREATE OR REPLACE FUNCTION automation.count_of(n BIGINT, word TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT n || ' ' || word || CASE WHEN n = 1 THEN '' ELSE 's' END $$;

CREATE OR REPLACE FUNCTION automation.priority_rank(p TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT COALESCE(array_position(ARRAY['low', 'medium', 'high', 'urgent'], p), 0) $$;

-- Due dates are stored as midnight UTC of the day they name
CREATE OR REPLACE FUNCTION automation.due_day(due TIMESTAMPTZ)
RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT (due AT TIME ZONE 'UTC')::date $$;

CREATE OR REPLACE FUNCTION automation.size_text(b NUMERIC)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE
    WHEN b >= 1073741824 THEN round(b / 1073741824, 1) || ' GB'
    WHEN b >= 1048576 THEN round(b / 1048576, 1) || ' MB'
    WHEN b >= 1024 THEN round(b / 1024) || ' KB'
    ELSE COALESCE(b, 0) || ' B' END
$$;

-- Guests are anonymous strangers: they may automate their own sample data,
-- but nothing may leave the site on their behalf.
CREATE OR REPLACE FUNCTION automation.is_guest(p_user UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = ''
AS $$ SELECT COALESCE((SELECT is_anonymous FROM auth.users WHERE id = p_user), false) $$;

-- Outgoing webhooks: public https hosts by name only. No IP addresses, no
-- ports, no sign-ins in the address, nothing on a private network.
CREATE OR REPLACE FUNCTION automation.url_ok(url TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT COALESCE(length(url) <= 500
    AND url ~* '^https://([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(/[^\s]*)?$'
    AND url !~* '^https://([^/]*\.)?(localhost|local|internal|localdomain|home|lan|arpa)(/|$)', false)
$$;

-- Fills {{title}}, {{count}}, {{payload.sender.login}} from a JSON object
CREATE OR REPLACE FUNCTION automation.render(template TEXT, vars JSONB)
RETURNS TEXT LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  out TEXT := COALESCE(template, '');
  hit TEXT;
BEGIN
  FOR hit IN SELECT DISTINCT m[1] FROM regexp_matches(out, '\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}', 'g') m LOOP
    out := regexp_replace(out, '\{\{\s*' || replace(hit, '.', '\.') || '\s*\}\}',
                          -- A backslash in the value would be read as a group reference
                          replace(COALESCE(vars #>> string_to_array(hit, '.'), ''), '\', '\\'), 'g');
  END LOOP;
  RETURN left(out, 2000);
END $$;

-- The next moment a schedule fires after p_after, on the user's own clock.
-- config: { every: hour|day|weekday|week|month, at: "09:00", day: n }
-- where day is 0 (Sunday) to 6 for a week and 1 to 28 for a month.
CREATE OR REPLACE FUNCTION automation.next_run(config JSONB, tz TEXT, p_after TIMESTAMPTZ)
RETURNS TIMESTAMPTZ LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  every TEXT := config->>'every';
  at_time TIME := COALESCE(NULLIF(config->>'at', ''), '09:00')::time;
  wanted INTEGER := COALESCE((config->>'day')::integer, 1);
  today DATE := (p_after AT TIME ZONE tz)::date;
  d DATE;
  moment TIMESTAMPTZ;
BEGIN
  IF every = 'hour' THEN
    RETURN date_trunc('hour', p_after) + interval '1 hour';
  END IF;
  -- 62 days always contain the next hit, even for a monthly schedule
  FOR i IN 0..62 LOOP
    d := today + i;
    moment := (d + at_time) AT TIME ZONE tz;
    CONTINUE WHEN moment <= p_after;
    IF every = 'day'
      OR (every = 'weekday' AND extract(isodow FROM d) < 6)
      OR (every = 'week' AND extract(dow FROM d) = wanted)
      OR (every = 'month' AND extract(day FROM d) = wanted) THEN
      RETURN moment;
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- ============================================================================
-- 4. IF: DOES A RECORD PASS EVERY CHECK?
-- ============================================================================

CREATE OR REPLACE FUNCTION automation.matches(p_subject TEXT, rec JSONB, conditions JSONB, today DATE)
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  c JSONB;
  op TEXT;
  val TEXT;
  due DATE := automation.due_day((rec->>'due_date')::timestamptz);
  ok BOOLEAN;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(conditions) LOOP
    op := COALESCE(c->>'op', 'is');
    val := COALESCE(c->>'value', '');
    ok := CASE c->>'field'
      WHEN 'status' THEN CASE op WHEN 'is_not' THEN rec->>'status' <> val ELSE rec->>'status' = val END
      WHEN 'priority' THEN CASE op
        WHEN 'is_not' THEN rec->>'priority' <> val
        WHEN 'at_least' THEN automation.priority_rank(rec->>'priority') >= automation.priority_rank(val)
        ELSE rec->>'priority' = val END
      WHEN 'due' THEN CASE op
        WHEN 'overdue' THEN due < today AND rec->>'status' <> 'done'
        WHEN 'within' THEN due BETWEEN today AND today + val::integer AND rec->>'status' <> 'done'
        WHEN 'none' THEN due IS NULL
        ELSE due IS NOT NULL END
      WHEN 'tag' THEN CASE op
        WHEN 'has_not' THEN NOT COALESCE(rec->'tags' ? lower(val), false)
        ELSE COALESCE(rec->'tags' ? lower(val), false) END
      WHEN 'project' THEN rec->>'project_id' = val
      WHEN 'title' THEN position(lower(val) IN lower(COALESCE(rec->>'title', rec->>'name', ''))) > 0
      WHEN 'idle' THEN (rec->>'updated_at')::timestamptz < now() - make_interval(days => val::integer)
      WHEN 'missing' THEN CASE val
        WHEN 'repo' THEN COALESCE(rec->>'github_url', '') = ''
        WHEN 'demo' THEN COALESCE(rec->>'demo_url', '') = ''
        WHEN 'description' THEN length(btrim(COALESCE(rec->>'description', ''))) < 40
        WHEN 'tags' THEN COALESCE(jsonb_array_length(rec->'tags'), 0) = 0 END
      WHEN 'size' THEN (rec->>'size_bytes')::numeric > val::numeric * 1048576
      WHEN 'kind' THEN COALESCE(rec->>'mime_type', '') LIKE val || '%'
      -- Incoming webhooks: one value inside the JSON that was sent
      WHEN 'payload' THEN
        CASE op
          WHEN 'contains' THEN position(lower(val) IN lower(COALESCE(rec #>> string_to_array(c->>'path', '.'), ''))) > 0
          WHEN 'is_not' THEN COALESCE(rec #>> string_to_array(c->>'path', '.'), '') <> val
          ELSE COALESCE(rec #>> string_to_array(c->>'path', '.'), '') = val END
      ELSE false END;
    IF NOT COALESCE(ok, false) THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END $$;

-- Every record of one user that passes, newest trouble first
CREATE OR REPLACE FUNCTION automation.find(p_user UUID, p_subject TEXT, conditions JSONB, today DATE)
RETURNS SETOF JSONB LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
BEGIN
  IF p_subject = 'tasks' THEN
    RETURN QUERY SELECT to_jsonb(t) - 'search_vector' FROM public.tasks t
      WHERE t.user_id = p_user AND automation.matches(p_subject, to_jsonb(t), conditions, today)
      ORDER BY t.due_date NULLS LAST, t.created_at;
  ELSIF p_subject = 'projects' THEN
    RETURN QUERY SELECT to_jsonb(t) - 'search_vector' FROM public.projects t
      WHERE t.user_id = p_user AND automation.matches(p_subject, to_jsonb(t), conditions, today)
      ORDER BY t.updated_at DESC;
  ELSIF p_subject = 'files' THEN
    RETURN QUERY SELECT to_jsonb(t) - 'search_vector' FROM public.files t
      WHERE t.user_id = p_user AND t.type = 'file' AND automation.matches(p_subject, to_jsonb(t), conditions, today)
      ORDER BY t.size_bytes DESC;
  END IF;
END $$;

-- ============================================================================
-- 5. CHECKING WHAT PEOPLE SAVE
-- ============================================================================

-- Raises a plain sentence when a check is not one the engine knows
CREATE OR REPLACE FUNCTION automation.check_conditions(p_subject TEXT, p_trigger TEXT, conditions JSONB)
RETURNS VOID LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  c JSONB;
  f TEXT;
  op TEXT;
  val TEXT;
  allowed TEXT[] := CASE p_subject
    WHEN 'tasks' THEN ARRAY['status', 'priority', 'due', 'tag', 'project', 'title', 'idle']
    WHEN 'projects' THEN ARRAY['status', 'missing', 'tag', 'title', 'idle']
    WHEN 'files' THEN ARRAY['size', 'kind', 'title']
    ELSE CASE WHEN p_trigger = 'webhook' THEN ARRAY['payload'] ELSE ARRAY[]::text[] END END;
BEGIN
  IF jsonb_typeof(conditions) <> 'array' OR jsonb_array_length(conditions) > 8 THEN
    RAISE EXCEPTION 'An automation can have up to 8 conditions.' USING ERRCODE = '22023';
  END IF;
  FOR c IN SELECT * FROM jsonb_array_elements(conditions) LOOP
    f := c->>'field';
    op := COALESCE(c->>'op', 'is');
    val := COALESCE(c->>'value', '');
    IF f IS NULL OR NOT f = ANY (allowed) THEN
      RAISE EXCEPTION 'That condition can''t be used here.' USING ERRCODE = '22023';
    END IF;
    IF (f = 'idle' OR (f = 'due' AND op = 'within')) AND val !~ '^\d{1,3}$' THEN
      RAISE EXCEPTION 'Give the condition a number of days.' USING ERRCODE = '22023';
    ELSIF f = 'size' AND val !~ '^\d{1,6}(\.\d+)?$' THEN
      RAISE EXCEPTION 'Give the condition a size in MB.' USING ERRCODE = '22023';
    ELSIF f IN ('tag', 'title', 'project') AND btrim(val) = '' THEN
      RAISE EXCEPTION 'One of the conditions is empty.' USING ERRCODE = '22023';
    ELSIF f = 'payload' AND COALESCE(c->>'path', '') !~ '^[A-Za-z0-9_.-]{1,120}$' THEN
      RAISE EXCEPTION 'Name the field to look at, for example action or sender.login.' USING ERRCODE = '22023';
    END IF;
  END LOOP;
END $$;

-- Same for the steps
CREATE OR REPLACE FUNCTION automation.check_actions(p_subject TEXT, actions JSONB, p_user UUID)
RETURNS VOID LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  a JSONB;
  kind TEXT;
BEGIN
  IF jsonb_typeof(actions) <> 'array' OR jsonb_array_length(actions) NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'Add between one and six steps.' USING ERRCODE = '22023';
  END IF;
  FOR a IN SELECT * FROM jsonb_array_elements(actions) LOOP
    kind := a->>'type';
    IF kind IN ('set_status', 'set_priority', 'add_tag', 'remove_tag', 'set_due') AND p_subject <> 'tasks' THEN
      RAISE EXCEPTION 'Only automations that look at tasks can change tasks.' USING ERRCODE = '22023';
    END IF;
    CASE kind
      WHEN 'set_status' THEN
        IF NOT COALESCE(a->>'value' IN ('todo', 'in-progress', 'review', 'done'), false) THEN
          RAISE EXCEPTION 'Pick a stage to move the task to.' USING ERRCODE = '22023'; END IF;
      WHEN 'set_priority' THEN
        IF automation.priority_rank(a->>'value') = 0 THEN
          RAISE EXCEPTION 'Pick a priority.' USING ERRCODE = '22023'; END IF;
      WHEN 'add_tag', 'remove_tag' THEN
        IF COALESCE(a->>'value', '') !~ '^[^\s,#]{1,30}$' THEN
          RAISE EXCEPTION 'Give the tag as one word.' USING ERRCODE = '22023'; END IF;
      WHEN 'set_due' THEN
        IF COALESCE(a->>'days', '') !~ '^\d{1,3}$' THEN
          RAISE EXCEPTION 'Say how many days from now the task is due.' USING ERRCODE = '22023'; END IF;
      WHEN 'set_project_status' THEN
        IF p_subject <> 'projects' OR NOT COALESCE(a->>'value' IN ('active', 'archived', 'wip', 'completed'), false) THEN
          RAISE EXCEPTION 'Pick a project status.' USING ERRCODE = '22023'; END IF;
      WHEN 'create_task' THEN
        IF length(btrim(COALESCE(a->>'title', ''))) NOT BETWEEN 1 AND 200 THEN
          RAISE EXCEPTION 'Give the new task a title.' USING ERRCODE = '22023'; END IF;
        IF COALESCE(a->>'days', '') !~ '^\d{0,3}$' OR automation.priority_rank(COALESCE(a->>'priority', 'medium')) = 0 THEN
          RAISE EXCEPTION 'Check the new task''s priority and due date.' USING ERRCODE = '22023'; END IF;
      WHEN 'notify' THEN
        IF length(btrim(COALESCE(a->>'message', ''))) NOT BETWEEN 1 AND 300 THEN
          RAISE EXCEPTION 'Write the message to send.' USING ERRCODE = '22023'; END IF;
      WHEN 'webhook' THEN
        IF NOT automation.url_ok(a->>'url') THEN
          RAISE EXCEPTION 'The webhook needs a public https:// address.' USING ERRCODE = '22023'; END IF;
        IF automation.is_guest(p_user) THEN
          RAISE EXCEPTION 'Create an account to send webhooks. Guests can use every other step.' USING ERRCODE = '22023'; END IF;
      WHEN 'run_agent' THEN
        IF NOT COALESCE(a->>'agent' IN ('triage', 'plan-week', 'project-audit', 'storage-report'), false) THEN
          RAISE EXCEPTION 'Pick an agent to run.' USING ERRCODE = '22023'; END IF;
      ELSE
        RAISE EXCEPTION 'That step isn''t one automations can do.' USING ERRCODE = '22023';
    END CASE;
  END LOOP;
END $$;

-- Runs before every save. Keeps engine-owned columns out of reach, fills in
-- what follows from the trigger, and works out the next run.
CREATE OR REPLACE FUNCTION automation.check_automation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  engine BOOLEAN := COALESCE(current_setting('automation.engine', true), '') = 'on';
BEGIN
  NEW.updated_at := now();
  IF engine THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    -- One lock per user, so parallel inserts can't slip past the limit
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 7));
    IF (SELECT count(*) FROM public.automations WHERE user_id = NEW.user_id) >= 50 THEN
      RAISE EXCEPTION 'You have 50 automations, which is the limit. Delete one to add another.' USING ERRCODE = '22023';
    END IF;
    NEW.last_run_at := NULL;
    NEW.next_run_at := NULL;
    NEW.run_count := 0;
    NEW.fail_count := 0;
    NEW.hook_token := NULL;
  ELSE
    NEW.id := OLD.id;
    NEW.user_id := OLD.user_id;
    NEW.created_at := OLD.created_at;
    NEW.last_run_at := OLD.last_run_at;
    NEW.next_run_at := OLD.next_run_at;
    NEW.run_count := OLD.run_count;
    NEW.hook_token := OLD.hook_token;
    -- Switching it back on is a fresh start
    NEW.fail_count := CASE WHEN NEW.is_active AND NOT OLD.is_active THEN 0 ELSE OLD.fail_count END;
  END IF;

  BEGIN
    PERFORM now() AT TIME ZONE NEW.timezone;
  EXCEPTION WHEN OTHERS THEN
    NEW.timezone := 'UTC';
  END;

  -- Events decide what is looked at
  NEW.subject := CASE NEW.trigger_type
    WHEN 'task_created' THEN 'tasks'
    WHEN 'task_moved' THEN 'tasks'
    WHEN 'project_created' THEN 'projects'
    WHEN 'file_uploaded' THEN 'files'
    WHEN 'webhook' THEN 'none'
    ELSE NEW.subject END;

  IF NEW.trigger_type = 'schedule' THEN
    IF NOT COALESCE(NEW.trigger_config->>'every' IN ('hour', 'day', 'weekday', 'week', 'month'), false)
      OR COALESCE(NEW.trigger_config->>'at', '09:00') !~ '^([01]\d|2[0-3]):[0-5]\d$'
      OR COALESCE(NEW.trigger_config->>'day', '1') !~ '^\d{1,2}$'
      OR COALESCE((NEW.trigger_config->>'day')::integer, 1) NOT BETWEEN
           (CASE NEW.trigger_config->>'every' WHEN 'month' THEN 1 ELSE 0 END) AND
           (CASE NEW.trigger_config->>'every' WHEN 'month' THEN 28 WHEN 'week' THEN 6 ELSE 31 END) THEN
      RAISE EXCEPTION 'Check the schedule: pick how often, and a time.' USING ERRCODE = '22023';
    END IF;
  ELSIF NEW.trigger_type = 'task_moved'
    AND NOT COALESCE(NEW.trigger_config->>'to' IN ('any', 'todo', 'in-progress', 'review', 'done'), false) THEN
    RAISE EXCEPTION 'Pick the stage that sets it off.' USING ERRCODE = '22023';
  END IF;

  PERFORM automation.check_conditions(NEW.subject, NEW.trigger_type, NEW.conditions);
  PERFORM automation.check_actions(NEW.subject, NEW.actions, NEW.user_id);

  IF NEW.trigger_type = 'webhook' AND NEW.hook_token IS NULL THEN
    -- Two UUIDs: 244 random bits, unguessable
    NEW.hook_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  END IF;

  IF NEW.trigger_type <> 'schedule' OR NOT NEW.is_active THEN
    NEW.next_run_at := NULL;
  ELSIF NEW.next_run_at IS NULL OR TG_OP = 'INSERT'
    OR (NEW.trigger_config, NEW.timezone) IS DISTINCT FROM (OLD.trigger_config, OLD.timezone) THEN
    NEW.next_run_at := automation.next_run(NEW.trigger_config, NEW.timezone, now());
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS check_automation ON public.automations;
CREATE TRIGGER check_automation BEFORE INSERT OR UPDATE ON public.automations
  FOR EACH ROW EXECUTE FUNCTION automation.check_automation();

-- ============================================================================
-- 6. RUNS
-- ============================================================================

CREATE OR REPLACE FUNCTION automation.open_run(p_user UUID, p_automation UUID, p_agent TEXT, p_title TEXT, p_source TEXT, p_about TEXT)
RETURNS UUID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  id UUID;
BEGIN
  -- A fresh look replaces suggestions nobody answered, so they never pile up.
  -- Events are about one record each, so those all stay.
  IF p_source IN ('manual', 'schedule') THEN
    WITH old AS (
      UPDATE public.automation_runs r SET status = 'replaced', finished_at = clock_timestamp()
      WHERE r.user_id = p_user AND r.status = 'waiting' AND r.source IN ('manual', 'schedule')
        AND r.automation_id IS NOT DISTINCT FROM p_automation AND r.agent IS NOT DISTINCT FROM p_agent
      RETURNING r.id
    ), gone AS (
      DELETE FROM public.notifications n USING old WHERE n.run_id = old.id AND n.kind = 'approval'
    )
    UPDATE public.automation_changes c SET status = 'rejected' FROM old WHERE c.run_id = old.id AND c.status = 'proposed';
  END IF;
  INSERT INTO public.automation_runs (user_id, automation_id, agent, title, source, about)
  VALUES (p_user, p_automation, p_agent, p_title, p_source, p_about)
  RETURNING automation_runs.id INTO id;
  RETURN id;
END $$;

CREATE OR REPLACE FUNCTION automation.step(p_run UUID, p_label TEXT, p_detail TEXT)
RETURNS VOID LANGUAGE sql SET search_path = ''
AS $$
  UPDATE public.automation_runs
  SET steps = steps || jsonb_build_object('label', p_label, 'detail', p_detail)
  WHERE id = p_run;
$$;

CREATE OR REPLACE FUNCTION automation.propose(p_run UUID, p_kind TEXT, p_target UUID, p_title TEXT, p_reason TEXT, p_params JSONB, p_suggested BOOLEAN DEFAULT true)
RETURNS VOID LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.automation_changes (run_id, user_id, seq, kind, target_id, title, reason, params, suggested)
  SELECT r.id, r.user_id, (SELECT count(*) FROM public.automation_changes c WHERE c.run_id = r.id),
         p_kind, p_target, left(p_title, 300), left(COALESCE(p_reason, ''), 500), p_params, p_suggested
  FROM public.automation_runs r WHERE r.id = p_run;
$$;

-- Makes one change. Returns nothing; raises a plain sentence if it can't.
CREATE OR REPLACE FUNCTION automation.apply_change(p_change UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  c public.automation_changes;
  t public.tasks;
  n public.tasks;
  p public.projects;
  old_values JSONB;
  new_values JSONB;
  made UUID;
  request BIGINT;
BEGIN
  SELECT * INTO c FROM public.automation_changes WHERE id = p_change FOR UPDATE;

  IF c.kind = 'update_task' THEN
    SELECT * INTO t FROM public.tasks WHERE id = c.target_id AND user_id = c.user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'That task no longer exists.'; END IF;
    n := t;
    n.priority := COALESCE(c.params->>'priority', t.priority);
    n.due_date := COALESCE((c.params->>'due_date')::timestamptz, t.due_date);
    IF c.params ? 'add_tag' AND NOT COALESCE(t.tags, '[]'::jsonb) ? (c.params->>'add_tag') THEN
      n.tags := COALESCE(t.tags, '[]'::jsonb) || to_jsonb(c.params->>'add_tag');
    ELSIF c.params ? 'remove_tag' THEN
      n.tags := COALESCE(t.tags, '[]'::jsonb) - (c.params->>'remove_tag');
    END IF;
    IF c.params ? 'status' AND c.params->>'status' <> t.status THEN
      n.status := c.params->>'status';
      n.position := COALESCE((SELECT max(x.position) + 1 FROM public.tasks x WHERE x.user_id = c.user_id AND x.status = n.status), 0);
      n.completed_at := CASE WHEN n.status = 'done' THEN now() END;
    END IF;
    -- Keep only the columns that really change
    SELECT jsonb_object_agg(o.key, o.value), jsonb_object_agg(o.key, w.value) INTO old_values, new_values
    FROM jsonb_each(jsonb_build_object('status', t.status, 'priority', t.priority, 'due_date', t.due_date, 'tags', t.tags)) o
    JOIN jsonb_each(jsonb_build_object('status', n.status, 'priority', n.priority, 'due_date', n.due_date, 'tags', n.tags)) w USING (key)
    WHERE o.value IS DISTINCT FROM w.value;
    IF old_values IS NOT NULL THEN
      UPDATE public.tasks SET status = n.status, priority = n.priority, due_date = n.due_date, tags = n.tags,
                              position = n.position, completed_at = n.completed_at
      WHERE id = t.id;
    END IF;

  ELSIF c.kind = 'create_task' THEN
    INSERT INTO public.tasks (user_id, project_id, title, description, status, priority, tags, due_date, position)
    VALUES (c.user_id,
            (SELECT x.id FROM public.projects x WHERE x.id = (c.params->>'project_id')::uuid AND x.user_id = c.user_id),
            left(c.params->>'title', 300), COALESCE(c.params->>'description', ''), 'todo',
            COALESCE(c.params->>'priority', 'medium'), COALESCE(c.params->'tags', '[]'::jsonb),
            (c.params->>'due_date')::timestamptz,
            COALESCE((SELECT max(x.position) + 1 FROM public.tasks x WHERE x.user_id = c.user_id AND x.status = 'todo'), 0))
    RETURNING id INTO made;
    new_values := jsonb_build_object('title', left(c.params->>'title', 300), 'status', 'todo');

  ELSIF c.kind = 'update_project' THEN
    SELECT * INTO p FROM public.projects WHERE id = c.target_id AND user_id = c.user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'That project no longer exists.'; END IF;
    IF p.status IS DISTINCT FROM c.params->>'status' THEN
      old_values := jsonb_build_object('status', p.status);
      new_values := jsonb_build_object('status', c.params->>'status');
      UPDATE public.projects SET status = c.params->>'status' WHERE id = p.id;
    END IF;

  ELSIF c.kind = 'webhook' THEN
    IF automation.is_guest(c.user_id) OR NOT automation.url_ok(c.params->>'url') THEN
      RAISE EXCEPTION 'The webhook address isn''t allowed.';
    END IF;
    BEGIN
      -- Queued now, sent after this transaction commits; tick() reads the reply
      EXECUTE 'SELECT net.http_post(url := $1, body := $2, timeout_milliseconds := 8000)'
        INTO request USING c.params->>'url', c.params->'body';
    EXCEPTION WHEN invalid_schema_name OR undefined_function THEN
      RAISE EXCEPTION 'Webhooks need the pg_net extension, which is off in this database.';
    END;
  END IF;

  UPDATE public.automation_changes
  SET status = 'applied', before = old_values, after = new_values, target_id = COALESCE(made, target_id), request_id = request, error = NULL
  WHERE id = c.id;
END $$;

-- Applies the proposed changes of a run (all, or the ones listed) and closes it
CREATE OR REPLACE FUNCTION automation.apply_run(p_run UUID, p_only UUID[] DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  r public.automation_runs;
  c RECORD;
  chain TEXT := COALESCE(current_setting('automation.chain', true), '');
  good INTEGER := 0;
  bad INTEGER := 0;
BEGIN
  SELECT * INTO r FROM public.automation_runs WHERE id = p_run;
  -- Other automations may react to these changes; the chain stops loops
  PERFORM set_config('automation.chain', chain || COALESCE(r.automation_id::text, 'agent') || ',', true);
  FOR c IN SELECT id FROM public.automation_changes
           WHERE run_id = p_run AND status = 'proposed' AND (p_only IS NULL OR id = ANY (p_only)) ORDER BY seq LOOP
    BEGIN
      PERFORM automation.apply_change(c.id);
      good := good + 1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.automation_changes SET status = 'failed', error = left(SQLERRM, 300) WHERE id = c.id;
      bad := bad + 1;
    END;
  END LOOP;
  PERFORM set_config('automation.chain', chain, true);
  UPDATE public.automation_changes SET status = 'rejected' WHERE run_id = p_run AND status = 'proposed';
  UPDATE public.automation_runs
  SET status = CASE WHEN bad > 0 THEN 'failed' ELSE 'done' END,
      error = CASE WHEN bad > 0 THEN bad || ' of ' || automation.count_of(good + bad, 'change') || ' didn''t go through.' END,
      steps = steps || CASE WHEN good + bad > 0 THEN jsonb_build_array(jsonb_build_object('label', 'Make the changes', 'detail', good || ' made' || CASE WHEN bad > 0 THEN ', ' || bad || ' failed' ELSE '' END)) ELSE '[]'::jsonb END,
      finished_at = clock_timestamp()
  WHERE id = p_run;
END $$;

-- After the thinking: apply straight away, or wait for a yes
CREATE OR REPLACE FUNCTION automation.finish(p_run UUID, p_ask BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  n INTEGER;
  r public.automation_runs;
BEGIN
  SELECT count(*) INTO n FROM public.automation_changes WHERE run_id = p_run AND status = 'proposed';
  SELECT * INTO r FROM public.automation_runs WHERE id = p_run;
  IF n > 0 AND p_ask THEN
    UPDATE public.automation_runs SET status = 'waiting' WHERE id = p_run;
    -- Pressing "Run" yourself already puts the answer in front of you
    IF r.source <> 'manual' THEN
      INSERT INTO public.notifications (user_id, run_id, kind, title, body, href)
      VALUES (r.user_id, p_run, 'approval', r.title, automation.count_of(n, 'change') || ' waiting for your OK', '/agents?run=' || p_run);
    END IF;
  ELSE
    PERFORM automation.apply_run(p_run);
  END IF;
END $$;

-- ============================================================================
-- 7. THE FOUR AGENTS
-- ============================================================================
-- Each reads the workspace, adds steps, findings and numbers to an open run,
-- and proposes changes. None of them writes to the workspace itself.

CREATE OR REPLACE FUNCTION automation.finding(p_level TEXT, p_text TEXT, p_href TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT jsonb_strip_nulls(jsonb_build_object('level', p_level, 'text', p_text, 'href', p_href)) $$;

CREATE OR REPLACE FUNCTION automation.metric(p_label TEXT, p_value TEXT)
RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT jsonb_build_object('label', p_label, 'value', p_value) $$;

-- Triage my board: late, stuck and undated work
CREATE OR REPLACE FUNCTION automation.agent_triage(p_run UUID, p_user UUID, today DATE)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  t RECORD;
  late INTEGER := 0;
  soon INTEGER := 0;
  stuck INTEGER := 0;
  undated INTEGER := 0;
  total INTEGER;
  open_n INTEGER;
  found JSONB := '[]'::jsonb;
  days INTEGER;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE status <> 'done') INTO total, open_n FROM public.tasks WHERE user_id = p_user;
  PERFORM automation.step(p_run, 'Read every task on the board', automation.count_of(total, 'task') || ', ' || open_n || ' open');

  FOR t IN SELECT *, automation.due_day(due_date) AS due FROM public.tasks
           WHERE user_id = p_user AND status <> 'done' AND automation.due_day(due_date) < today + 3 ORDER BY due_date LOOP
    IF t.due >= today THEN
      soon := soon + 1;
      IF soon <= 4 THEN found := found || automation.finding('info', '“' || t.title || '” is due ' || to_char(t.due, 'FMDD Mon') || '.', '/tasks'); END IF;
      CONTINUE;
    END IF;
    late := late + 1;
    days := today - t.due;
    IF late <= 6 THEN found := found || automation.finding('risk', '“' || t.title || '” is ' || automation.count_of(days, 'day') || ' late.', '/tasks'); END IF;
    IF t.priority <> 'urgent' THEN
      PERFORM automation.propose(p_run, 'update_task', t.id, 'Raise “' || t.title || '” to urgent',
        'It was due ' || to_char(t.due, 'FMDD Mon') || ', ' || automation.count_of(days, 'day') || ' ago.', '{"priority": "urgent"}');
    END IF;
  END LOOP;
  PERFORM automation.step(p_run, 'Check due dates against today', late || ' late, ' || soon || ' due in 3 days');

  FOR t IN SELECT * FROM public.tasks WHERE user_id = p_user AND status IN ('in-progress', 'review')
           AND updated_at < now() - interval '7 days' ORDER BY updated_at LOOP
    stuck := stuck + 1;
    days := extract(day FROM now() - t.updated_at);
    IF stuck <= 4 THEN found := found || automation.finding('warn', '“' || t.title || '” hasn''t moved for ' || automation.count_of(days, 'day') || '.', '/tasks'); END IF;
    IF NOT COALESCE(t.tags, '[]'::jsonb) ? 'stalled' THEN
      PERFORM automation.propose(p_run, 'update_task', t.id, 'Tag “' || t.title || '” as stalled',
        'No change for ' || automation.count_of(days, 'day') || '.', '{"add_tag": "stalled"}');
    END IF;
  END LOOP;

  FOR t IN SELECT * FROM public.tasks WHERE user_id = p_user AND status <> 'done' AND due_date IS NULL
           AND priority IN ('high', 'urgent') ORDER BY created_at LOOP
    undated := undated + 1;
    -- Not ticked: only you know the real date
    PERFORM automation.propose(p_run, 'update_task', t.id, 'Make “' || t.title || '” due ' || to_char(today + 3, 'FMDD Mon'),
      initcap(t.priority) || ' priority with no date.', jsonb_build_object('due_date', today + 3), false);
  END LOOP;
  PERFORM automation.step(p_run, 'Look for work that stopped moving', stuck || ' stalled, ' || undated || ' important without a date');

  UPDATE public.automation_runs SET
    findings = findings || found,
    metrics = metrics || jsonb_build_array(automation.metric('Read', total::text), automation.metric('Late', late::text), automation.metric('Stalled', stuck::text)),
    summary = CASE
      WHEN total = 0 THEN 'Your board is empty, so there is nothing to triage yet.'
      WHEN late + stuck = 0 THEN 'The board looks healthy: ' || automation.count_of(open_n, 'open task') || ', nothing late or stuck.'
      ELSE late || ' late and ' || stuck || ' stalled out of ' || automation.count_of(open_n, 'open task') || '.' END
  WHERE id = p_run;
END $$;

-- Plan my week: the five that matter most, and a Friday review
CREATE OR REPLACE FUNCTION automation.agent_plan_week(p_run UUID, p_user UUID, today DATE)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  t RECORD;
  n INTEGER := 0;
  open_n INTEGER;
  shipped INTEGER;
  friday DATE := today + ((5 - extract(isodow FROM today)::integer + 7) % 7);
  list TEXT := '';
  found JSONB := '[]'::jsonb;
BEGIN
  SELECT count(*) FILTER (WHERE status <> 'done'),
         count(*) FILTER (WHERE status = 'done' AND completed_at > now() - interval '7 days')
  INTO open_n, shipped FROM public.tasks WHERE user_id = p_user;
  PERFORM automation.step(p_run, 'Read tasks and projects', automation.count_of(open_n, 'open task'));
  PERFORM automation.step(p_run, 'Count what got finished in the last 7 days', shipped || ' finished');

  -- Priority first, then lateness, then what is already under way
  FOR t IN
    SELECT x.*, p.title AS project, automation.due_day(x.due_date) AS due FROM public.tasks x
    LEFT JOIN public.projects p ON p.id = x.project_id
    WHERE x.user_id = p_user AND x.status <> 'done'
    ORDER BY automation.priority_rank(x.priority) * 10
      + CASE WHEN automation.due_day(x.due_date) < today THEN 25 WHEN automation.due_day(x.due_date) < today + 7 THEN 15 ELSE 0 END
      + CASE x.status WHEN 'in-progress' THEN 8 WHEN 'review' THEN 6 ELSE 0 END DESC, x.due_date NULLS LAST, x.created_at
    LIMIT 5
  LOOP
    n := n + 1;
    list := list || E'\n- ' || t.title;
    found := found || automation.finding(CASE WHEN t.due < today THEN 'risk' ELSE 'info' END,
      n || '. ' || t.title || COALESCE(' (' || t.project || ')', ''), '/tasks');
    IF NOT COALESCE(t.tags, '[]'::jsonb) ? 'this-week' THEN
      PERFORM automation.propose(p_run, 'update_task', t.id, 'Add “' || t.title || '” to this week',
        concat_ws(', ', initcap(t.priority) || ' priority', CASE WHEN t.due < today THEN 'late' ELSE 'due ' || to_char(t.due, 'FMDD Mon') END, t.project),
        '{"add_tag": "this-week"}');
    END IF;
  END LOOP;
  PERFORM automation.step(p_run, 'Rank open work by urgency', automation.count_of(open_n, 'task') || ' ranked');

  -- One review a week: skip it when Friday already has one
  IF n > 0 AND NOT EXISTS (SELECT 1 FROM public.tasks WHERE user_id = p_user AND title = 'Weekly review'
                           AND status <> 'done' AND automation.due_day(due_date) >= today) THEN
    PERFORM automation.propose(p_run, 'create_task', NULL, 'Add a weekly review on ' || to_char(friday, 'FMDD Mon'),
      'Closes the loop on this list.',
      jsonb_build_object('title', 'Weekly review', 'description', 'Go over this week''s list:' || list,
                         'priority', 'medium', 'tags', '["review", "this-week"]'::jsonb, 'due_date', friday));
  END IF;

  UPDATE public.automation_runs SET
    findings = findings || found,
    metrics = metrics || jsonb_build_array(automation.metric('Finished in 7 days', shipped::text), automation.metric('Open', open_n::text), automation.metric('In focus', n::text)),
    summary = CASE WHEN n = 0 THEN 'Nothing is open, so there is no week to plan.'
      ELSE 'You finished ' || shipped || ' in the last week. These matter most now.' END
  WHERE id = p_run;
END $$;

-- Audit my projects: missing links, copy and tags
CREATE OR REPLACE FUNCTION automation.agent_project_audit(p_run UUID, p_user UUID, today DATE)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  g RECORD;
  live INTEGER;
  gaps INTEGER := 0;
  quiet INTEGER := 0;
  gappy UUID[] := '{}'::uuid[];
  found JSONB := '[]'::jsonb;
BEGIN
  SELECT count(*) INTO live FROM public.projects WHERE user_id = p_user AND status <> 'archived';
  PERFORM automation.step(p_run, 'Read every project', automation.count_of(live, 'project'));

  FOR g IN
    SELECT p.id, p.title, m.missing, m.task, m.high FROM public.projects p
    CROSS JOIN LATERAL (VALUES
      (1, COALESCE(p.github_url, '') = '', 'repository link', 'Link the repo for ' || p.title, true),
      (2, COALESCE(p.demo_url, '') = '' AND p.status = 'active', 'live demo', 'Ship a live demo for ' || p.title, false),
      (3, length(btrim(COALESCE(p.description, ''))) < 40, 'real description', 'Write a two-line pitch for ' || p.title, false),
      (4, COALESCE(jsonb_array_length(p.tags), 0) = 0, 'tags', 'Tag ' || p.title || ' with its stack', false)
    ) AS m(ord, gap, missing, task, high)
    WHERE p.user_id = p_user AND p.status <> 'archived' AND m.gap
    ORDER BY p.created_at, m.ord
  LOOP
    gaps := gaps + 1;
    gappy := gappy || g.id;
    IF gaps <= 8 THEN found := found || automation.finding(CASE WHEN g.high THEN 'risk' ELSE 'warn' END, g.title || ' has no ' || g.missing || '.', '/projects'); END IF;
    -- Don't ask for a task that is already on the board
    IF gaps <= 12 AND NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.user_id = p_user AND t.title = g.task AND t.status <> 'done') THEN
      PERFORM automation.propose(p_run, 'create_task', NULL, g.task, g.title || ' has no ' || g.missing || '.',
        jsonb_build_object('title', g.task, 'description', 'From the project audit: ' || g.title || ' has no ' || g.missing || '.',
                           'priority', CASE WHEN g.high THEN 'high' ELSE 'medium' END, 'tags', '["portfolio"]'::jsonb, 'project_id', g.id),
        g.missing <> 'tags');
    END IF;
  END LOOP;
  PERFORM automation.step(p_run, 'Check links, copy and tags', automation.count_of(gaps, 'gap'));

  FOR g IN SELECT title, extract(day FROM now() - updated_at)::integer AS days FROM public.projects
           WHERE user_id = p_user AND status = 'wip' AND updated_at < now() - interval '30 days' LOOP
    quiet := quiet + 1;
    found := found || automation.finding('info', g.title || ' is in progress but hasn''t changed for ' || g.days || ' days.', '/projects');
  END LOOP;
  PERFORM automation.step(p_run, 'Spot projects that went quiet', quiet || ' quiet for a month');

  UPDATE public.automation_runs SET
    findings = findings || found,
    metrics = metrics || jsonb_build_array(automation.metric('Projects', live::text),
      automation.metric('Complete', (live - (SELECT count(DISTINCT x) FROM unnest(gappy) x))::text), automation.metric('Gaps', gaps::text)),
    summary = CASE WHEN live = 0 THEN 'No projects yet. Add one and it can be audited.'
      WHEN gaps = 0 THEN 'Every project has a repo, a demo, a description and tags.'
      ELSE automation.count_of(gaps, 'gap') || ' across ' || automation.count_of(live, 'project') || '.' END
  WHERE id = p_run;
END $$;

-- Storage report: reads only
CREATE OR REPLACE FUNCTION automation.agent_storage_report(p_run UUID, p_user UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  used NUMERIC;
  quota NUMERIC;
  n INTEGER;
  f RECORD;
  kinds INTEGER := 0;
  found JSONB := '[]'::jsonb;
BEGIN
  SELECT count(*), COALESCE(sum(size_bytes), 0) INTO n, used FROM public.files WHERE user_id = p_user AND type = 'file';
  quota := COALESCE((SELECT quota_bytes FROM public.storage_quotas WHERE user_id = p_user), 1073741824);
  PERFORM automation.step(p_run, 'Measure your storage', automation.size_text(used) || ' of ' || automation.size_text(quota));

  FOR f IN SELECT name, size_bytes FROM public.files WHERE user_id = p_user AND type = 'file' ORDER BY size_bytes DESC LIMIT 5 LOOP
    found := found || automation.finding(CASE WHEN f.size_bytes > 3145728 THEN 'warn' ELSE 'info' END, f.name || ', ' || automation.size_text(f.size_bytes), '/files');
  END LOOP;
  PERFORM automation.step(p_run, 'Find the heaviest files, in every folder', automation.count_of(n, 'file') || ' read');

  FOR f IN SELECT CASE split_part(COALESCE(mime_type, 'other'), '/', 1) WHEN 'application' THEN 'Documents' ELSE initcap(split_part(COALESCE(mime_type, 'other'), '/', 1)) END AS kind,
                  sum(size_bytes) AS bytes
           FROM public.files WHERE user_id = p_user AND type = 'file' GROUP BY 1 ORDER BY 2 DESC LIMIT 6 LOOP
    kinds := kinds + 1;
    found := found || automation.finding('info', f.kind || ': ' || automation.size_text(f.bytes));
  END LOOP;
  PERFORM automation.step(p_run, 'Group them by type', automation.count_of(kinds, 'type'));

  UPDATE public.automation_runs SET
    findings = findings || found,
    metrics = metrics || jsonb_build_array(automation.metric('Used', automation.size_text(used)), automation.metric('Of your space', round(used / quota * 100, 1) || '%'), automation.metric('Files', n::text)),
    summary = CASE WHEN n = 0 THEN 'No files yet, so all ' || automation.size_text(quota) || ' are free.'
      WHEN used / quota > 0.8 THEN 'You''ve used ' || round(used / quota * 100) || '% of your space. The biggest files are the quickest wins.'
      ELSE 'Plenty of room: ' || automation.size_text(quota - used) || ' free.' END
  WHERE id = p_run;
END $$;

CREATE OR REPLACE FUNCTION automation.agent_name(p_agent TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT CASE p_agent WHEN 'triage' THEN 'Triage my board' WHEN 'plan-week' THEN 'Plan my week'
  WHEN 'project-audit' THEN 'Audit my projects' WHEN 'storage-report' THEN 'Storage report' END $$;

CREATE OR REPLACE FUNCTION automation.agent(p_run UUID, p_user UUID, p_agent TEXT, today DATE)
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  CASE p_agent
    WHEN 'triage' THEN PERFORM automation.agent_triage(p_run, p_user, today);
    WHEN 'plan-week' THEN PERFORM automation.agent_plan_week(p_run, p_user, today);
    WHEN 'project-audit' THEN PERFORM automation.agent_project_audit(p_run, p_user, today);
    WHEN 'storage-report' THEN PERFORM automation.agent_storage_report(p_run, p_user);
  END CASE;
END $$;

-- ============================================================================
-- 8. RUNNING ONE AUTOMATION
-- ============================================================================

-- Most a person's automations may do in an hour, over all of them
CREATE OR REPLACE FUNCTION automation.has_budget(p_user UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF (SELECT count(*) FROM public.automation_runs WHERE user_id = p_user AND started_at > now() - interval '1 hour') < 200 THEN
    RETURN true;
  END IF;
  -- Say so once an hour rather than going quiet
  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = p_user AND title = 'Automations are resting' AND created_at > now() - interval '1 hour') THEN
    INSERT INTO public.notifications (user_id, kind, title, body, href)
    VALUES (p_user, 'problem', 'Automations are resting', 'They ran 200 times in an hour, which is the limit. They pick up again by themselves.', '/agents');
  END IF;
  RETURN false;
END $$;

-- p_record: the one record an event is about. p_payload: what a webhook sent.
CREATE OR REPLACE FUNCTION automation.execute(p_auto public.automations, p_source TEXT, p_record JSONB DEFAULT NULL, p_payload JSONB DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  run UUID;
  today DATE := (now() AT TIME ZONE p_auto.timezone)::date;
  records JSONB[];
  rec JSONB;
  a JSONB;
  vars JSONB;
  one JSONB;
  total INTEGER;
  word TEXT := CASE p_auto.subject WHEN 'projects' THEN 'project' WHEN 'files' THEN 'file' ELSE 'task' END;
  due DATE;
  sent INTEGER := 0;
BEGIN
  run := automation.open_run(p_auto.user_id, p_auto.id, NULL, p_auto.name, p_source, COALESCE(p_record->>'title', p_record->>'name'));

  IF p_record IS NOT NULL THEN
    records := ARRAY[p_record];
    total := 1;
  ELSIF p_auto.subject = 'none' THEN
    records := ARRAY['{}'::jsonb];
    total := 0;
  ELSE
    SELECT COALESCE(array_agg(r), '{}'), count(*) INTO records, total
    FROM automation.find(p_auto.user_id, p_auto.subject, p_auto.conditions, today) r;
    PERFORM automation.step(run, 'Look for ' || word || 's that match', automation.count_of(total, word) || ' found');
    IF total > 100 THEN
      records := records[1:100];
      PERFORM automation.step(run, 'Keep it manageable', 'Taking the first 100');
    END IF;
  END IF;

  -- What {{…}} can refer to, whatever set it off
  vars := jsonb_build_object('count', total, 'date', to_char(today, 'FMDD Mon YYYY'), 'automation', p_auto.name, 'payload', COALESCE(p_payload, '{}'::jsonb),
    'list', (SELECT string_agg(COALESCE(x->>'title', x->>'name'), ', ') FROM unnest(records[1:10]) x));

  FOR a IN SELECT * FROM jsonb_array_elements(p_auto.actions) LOOP
    IF a->>'type' = 'run_agent' THEN
      PERFORM automation.agent(run, p_auto.user_id, a->>'agent', today);
    ELSIF a->>'type' IN ('notify', 'webhook') THEN
      -- Once per run, never once per record. Nothing found, nothing to say.
      CONTINUE WHEN p_auto.subject <> 'none' AND cardinality(records) = 0;
      one := vars || jsonb_build_object('title', COALESCE(records[1]->>'title', records[1]->>'name'), 'status', records[1]->>'status',
        'priority', records[1]->>'priority', 'due', to_char(automation.due_day((records[1]->>'due_date')::timestamptz), 'FMDD Mon'));
      IF a->>'type' = 'notify' THEN
        INSERT INTO public.notifications (user_id, run_id, kind, title, body, href)
        VALUES (p_auto.user_id, run, 'message', p_auto.name, automation.render(a->>'message', one),
                CASE p_auto.subject WHEN 'tasks' THEN '/tasks' WHEN 'projects' THEN '/projects' WHEN 'files' THEN '/files' ELSE '/agents?run=' || run END);
        sent := sent + 1;
      ELSE
        -- "text" is what Slack reads, "content" is what Discord reads
        PERFORM automation.propose(run, 'webhook', NULL, 'Send to ' || split_part(a->>'url', '/', 3),
          automation.render(a->>'message', one),
          jsonb_build_object('url', a->>'url', 'body', jsonb_build_object(
            'text', COALESCE(NULLIF(automation.render(a->>'message', one), ''), p_auto.name),
            'content', COALESCE(NULLIF(automation.render(a->>'message', one), ''), p_auto.name),
            'automation', p_auto.name, 'count', total,
            'items', (SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x->>'id', 'title', COALESCE(x->>'title', x->>'name'), 'status', x->>'status', 'priority', x->>'priority', 'due_date', x->>'due_date'))), '[]'::jsonb)
                      FROM unnest(records) x WHERE x <> '{}'::jsonb))));
      END IF;
    ELSE
      FOREACH rec IN ARRAY records LOOP
        due := automation.due_day((rec->>'due_date')::timestamptz);
        one := vars || jsonb_build_object('title', COALESCE(rec->>'title', rec->>'name'), 'status', rec->>'status', 'priority', rec->>'priority', 'due', to_char(due, 'FMDD Mon'));
        -- Only real changes are proposed: a task that is already urgent is left out
        CASE a->>'type'
          WHEN 'set_status' THEN
            IF rec->>'status' <> a->>'value' THEN
              PERFORM automation.propose(run, 'update_task', (rec->>'id')::uuid,
                'Move “' || (rec->>'title') || '” to ' || CASE a->>'value' WHEN 'todo' THEN 'To do' WHEN 'in-progress' THEN 'In progress' WHEN 'review' THEN 'Review' ELSE 'Done' END,
                'It is in ' || replace(rec->>'status', '-', ' ') || ' now.', jsonb_build_object('status', a->>'value'));
            END IF;
          WHEN 'set_priority' THEN
            IF rec->>'priority' <> a->>'value' THEN
              PERFORM automation.propose(run, 'update_task', (rec->>'id')::uuid, 'Make “' || (rec->>'title') || '” ' || (a->>'value') || ' priority',
                concat_ws(', ', initcap(rec->>'priority') || ' now', CASE WHEN due < today THEN automation.count_of(today - due, 'day') || ' late' END), jsonb_build_object('priority', a->>'value'));
            END IF;
          WHEN 'add_tag' THEN
            IF NOT COALESCE(rec->'tags' ? lower(a->>'value'), false) THEN
              PERFORM automation.propose(run, 'update_task', (rec->>'id')::uuid, 'Tag “' || (rec->>'title') || '” with #' || lower(a->>'value'), '', jsonb_build_object('add_tag', lower(a->>'value')));
            END IF;
          WHEN 'remove_tag' THEN
            IF COALESCE(rec->'tags' ? lower(a->>'value'), false) THEN
              PERFORM automation.propose(run, 'update_task', (rec->>'id')::uuid, 'Take #' || lower(a->>'value') || ' off “' || (rec->>'title') || '”', '', jsonb_build_object('remove_tag', lower(a->>'value')));
            END IF;
          WHEN 'set_due' THEN
            IF due IS DISTINCT FROM today + (a->>'days')::integer THEN
              PERFORM automation.propose(run, 'update_task', (rec->>'id')::uuid, 'Make “' || (rec->>'title') || '” due ' || to_char(today + (a->>'days')::integer, 'FMDD Mon'),
                COALESCE('It was due ' || to_char(due, 'FMDD Mon') || '.', 'It has no date yet.'), jsonb_build_object('due_date', today + (a->>'days')::integer));
            END IF;
          WHEN 'set_project_status' THEN
            IF rec->>'status' <> a->>'value' THEN
              PERFORM automation.propose(run, 'update_project', (rec->>'id')::uuid, 'Mark ' || (rec->>'title') || ' as ' || CASE a->>'value' WHEN 'active' THEN 'live' WHEN 'wip' THEN 'in progress' ELSE a->>'value' END,
                '', jsonb_build_object('status', a->>'value'));
            END IF;
          WHEN 'create_task' THEN
            PERFORM automation.propose(run, 'create_task', NULL, 'New task: ' || automation.render(a->>'title', one), '',
              jsonb_strip_nulls(jsonb_build_object('title', COALESCE(NULLIF(btrim(automation.render(a->>'title', one)), ''), 'New task'), 'priority', COALESCE(a->>'priority', 'medium'),
                'description', 'Added by “' || p_auto.name || '”.',
                'tags', CASE WHEN COALESCE(a->>'tag', '') <> '' THEN jsonb_build_array(lower(a->>'tag')) ELSE '[]'::jsonb END,
                'due_date', CASE WHEN COALESCE(a->>'days', '') <> '' THEN today + (a->>'days')::integer END,
                'project_id', CASE p_auto.subject WHEN 'projects' THEN rec->>'id' ELSE rec->>'project_id' END)));
        END CASE;
      END LOOP;
    END IF;
  END LOOP;

  IF sent > 0 THEN PERFORM automation.step(run, 'Send you a message', automation.count_of(sent, 'message')); END IF;
  SELECT count(*) INTO sent FROM public.automation_changes WHERE run_id = run;
  PERFORM automation.step(run, 'Work out what to change', CASE WHEN sent = 0 THEN 'Nothing to change' ELSE automation.count_of(sent, 'change') END);
  UPDATE public.automation_runs r SET summary = COALESCE(r.summary, CASE
      WHEN p_auto.subject <> 'none' AND total = 0 THEN 'No ' || word || 's matched this time.'
      WHEN sent = 0 AND p_auto.subject <> 'none' THEN automation.count_of(total, word) || ' matched. Nothing needed changing.'
      WHEN p_auto.subject <> 'none' THEN automation.count_of(total, word) || ' matched, ' || automation.count_of(sent, 'change') || '.'
      WHEN sent = 0 THEN 'Finished.'
      ELSE automation.count_of(sent, 'change') || '.' END)
  WHERE r.id = run;

  PERFORM automation.finish(run, p_auto.ask_first);
  RETURN run;
END $$;

-- Runs one automation so that nothing it does wrong can reach the caller:
-- someone saving a task must never see an automation's error. Keeps the books,
-- and switches an automation off after five failures in a row.
CREATE OR REPLACE FUNCTION automation.run_safely(p_auto public.automations, p_source TEXT, p_record JSONB DEFAULT NULL, p_payload JSONB DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  run UUID;
  failed BOOLEAN := false;
  fails INTEGER;
  chain TEXT := COALESCE(current_setting('automation.chain', true), '');
BEGIN
  IF NOT automation.has_budget(p_auto.user_id) THEN RETURN NULL; END IF;
  BEGIN
    run := automation.execute(p_auto, p_source, p_record, p_payload);
    SELECT status = 'failed' INTO failed FROM public.automation_runs WHERE id = run;
  EXCEPTION WHEN OTHERS THEN
    failed := true;
    INSERT INTO public.automation_runs (user_id, automation_id, title, source, status, about, error, finished_at)
    VALUES (p_auto.user_id, p_auto.id, p_auto.name, p_source, 'failed', COALESCE(p_record->>'title', p_record->>'name'), left(SQLERRM, 300), clock_timestamp())
    RETURNING id INTO run;
  END;
  PERFORM set_config('automation.chain', chain, true);

  PERFORM set_config('automation.engine', 'on', true);
  UPDATE public.automations SET
    last_run_at = now(),
    run_count = run_count + 1,
    fail_count = CASE WHEN failed THEN fail_count + 1 ELSE 0 END,
    is_active = is_active AND NOT (failed AND fail_count + 1 >= 5),
    next_run_at = CASE WHEN trigger_type = 'schedule' AND is_active AND NOT (failed AND fail_count + 1 >= 5)
                       THEN automation.next_run(trigger_config, timezone, now()) END
  WHERE id = p_auto.id RETURNING fail_count INTO fails;
  PERFORM set_config('automation.engine', '', true);

  IF failed AND p_source <> 'manual' THEN
    INSERT INTO public.notifications (user_id, run_id, kind, title, body, href)
    VALUES (p_auto.user_id, run, 'problem', p_auto.name,
            CASE WHEN fails >= 5 THEN 'It failed five times in a row, so it was switched off.' ELSE 'Something went wrong. Open it to see what.' END,
            '/agents?run=' || run);
  END IF;
  RETURN run;
END $$;

-- ============================================================================
-- 9. WHEN: EVENTS, THE CLOCK, INCOMING WEBHOOKS
-- ============================================================================

-- Fires the automations that listen for this event. The arguments of the
-- trigger name the event.
CREATE OR REPLACE FUNCTION automation.on_event()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  event TEXT := TG_ARGV[0];
  chain TEXT := COALESCE(current_setting('automation.chain', true), '');
  rec JSONB;
  a public.automations;
BEGIN
  -- Undoing is quiet, and a chain of automations stops at the third link
  IF COALESCE(current_setting('automation.quiet', true), '') = 'on' OR length(chain) - length(replace(chain, ',', '')) >= 3 THEN
    RETURN NULL;
  END IF;
  rec := to_jsonb(NEW) - 'search_vector';
  IF event = 'task_moved' AND rec->>'status' = to_jsonb(OLD)->>'status' THEN RETURN NULL; END IF;
  IF event = 'file_uploaded' AND rec->>'type' <> 'file' THEN RETURN NULL; END IF;

  FOR a IN SELECT * FROM public.automations
           WHERE user_id = NEW.user_id AND trigger_type = event AND is_active ORDER BY created_at LOOP
    -- An automation never sets itself off again
    CONTINUE WHEN position(a.id::text IN chain) > 0;
    CONTINUE WHEN event = 'task_moved' AND a.trigger_config->>'to' NOT IN ('any', rec->>'status');
    BEGIN
      CONTINUE WHEN NOT automation.matches(a.subject, rec, a.conditions, (now() AT TIME ZONE a.timezone)::date);
      PERFORM automation.run_safely(a, 'event', rec);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Automation % failed: %', a.id, SQLERRM;
    END;
  END LOOP;
  RETURN NULL;
END $$;

-- "zz_" makes these fire after the table's own bookkeeping triggers
DROP TRIGGER IF EXISTS zz_automation_created ON public.tasks;
CREATE TRIGGER zz_automation_created AFTER INSERT ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION automation.on_event('task_created');
DROP TRIGGER IF EXISTS zz_automation_moved ON public.tasks;
CREATE TRIGGER zz_automation_moved AFTER UPDATE OF status ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION automation.on_event('task_moved');
DROP TRIGGER IF EXISTS zz_automation_created ON public.projects;
CREATE TRIGGER zz_automation_created AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION automation.on_event('project_created');
DROP TRIGGER IF EXISTS zz_automation_created ON public.files;
CREATE TRIGGER zz_automation_created AFTER INSERT ON public.files
  FOR EACH ROW EXECUTE FUNCTION automation.on_event('file_uploaded');

-- Runs whatever is due. p_user limits it to one person (see catch_up).
CREATE OR REPLACE FUNCTION automation.run_due(p_user UUID DEFAULT NULL)
RETURNS INTEGER LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  a public.automations;
  n INTEGER := 0;
BEGIN
  -- SKIP LOCKED: two clocks at once can't run the same automation twice
  FOR a IN SELECT * FROM public.automations
           WHERE is_active AND next_run_at <= now() AND (p_user IS NULL OR user_id = p_user)
           ORDER BY next_run_at LIMIT 50 FOR UPDATE SKIP LOCKED LOOP
    IF automation.run_safely(a, 'schedule') IS NULL THEN
      -- Over budget: try again at the next slot, not every minute
      PERFORM set_config('automation.engine', 'on', true);
      UPDATE public.automations SET next_run_at = automation.next_run(trigger_config, timezone, now()) WHERE id = a.id;
      PERFORM set_config('automation.engine', '', true);
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- Reads the replies of webhooks sent in the last day and marks the refused ones
CREATE OR REPLACE FUNCTION automation.check_webhooks()
RETURNS VOID LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  c RECORD;
BEGIN
  IF to_regclass('net._http_response') IS NULL THEN RETURN; END IF;
  FOR c IN EXECUTE '
    SELECT c.id, c.run_id, r.status_code, r.timed_out, r.error_msg
    FROM public.automation_changes c JOIN net._http_response r ON r.id = c.request_id
    WHERE c.request_id IS NOT NULL'
  LOOP
    IF c.status_code BETWEEN 200 AND 399 THEN
      UPDATE public.automation_changes SET request_id = NULL WHERE id = c.id;
    ELSE
      UPDATE public.automation_changes SET request_id = NULL, status = 'failed',
        error = CASE WHEN c.status_code IS NOT NULL THEN 'The other side answered with error ' || c.status_code || '.' ELSE 'The other side didn''t answer.' END
      WHERE id = c.id;
      UPDATE public.automation_runs SET status = 'failed', error = 'The webhook didn''t get through.' WHERE id = c.run_id AND status = 'done';
      INSERT INTO public.notifications (user_id, run_id, kind, title, body, href)
      SELECT user_id, id, 'problem', title, 'The webhook didn''t get through.', '/agents?run=' || id FROM public.automation_runs WHERE id = c.run_id;
    END IF;
  END LOOP;
END $$;

-- The clock: once a minute from pg_cron
CREATE OR REPLACE FUNCTION automation.tick()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  n INTEGER;
BEGIN
  n := automation.run_due();
  PERFORM automation.check_webhooks();
  -- Housekeeping, once an hour
  IF extract(minute FROM now()) = 7 THEN
    DELETE FROM public.automation_runs WHERE started_at < now() - interval '60 days';
    DELETE FROM public.notifications WHERE created_at < now() - interval '60 days';
    -- Guests who left a week ago don't need their schedules
    PERFORM set_config('automation.engine', 'on', true);
    UPDATE public.automations a SET is_active = false, next_run_at = NULL FROM auth.users u
    WHERE u.id = a.user_id AND u.is_anonymous AND a.is_active AND a.next_run_at IS NOT NULL
      AND COALESCE(u.last_sign_in_at, u.created_at) < now() - interval '7 days';
    PERFORM set_config('automation.engine', '', true);
  END IF;
  RETURN n;
END $$;

-- ============================================================================
-- 10. WHAT THE APP CALLS
-- ============================================================================

-- Run one now. Returns the run.
CREATE OR REPLACE FUNCTION public.run_automation(p_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  a public.automations;
  run UUID;
BEGIN
  SELECT * INTO a FROM public.automations WHERE id = p_id AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'That automation no longer exists.' USING ERRCODE = 'P0002'; END IF;
  -- Event automations run over everything that passes their checks
  run := automation.run_safely(a, 'manual');
  IF run IS NULL THEN RAISE EXCEPTION 'Automations ran 200 times in the last hour. Try again later.' USING ERRCODE = '22023'; END IF;
  RETURN run;
END $$;

-- Run one of the four agents by hand. It always asks first.
CREATE OR REPLACE FUNCTION public.run_agent(p_agent TEXT, p_timezone TEXT DEFAULT 'UTC')
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  who UUID := auth.uid();
  run UUID;
  today DATE;
BEGIN
  IF who IS NULL OR automation.agent_name(p_agent) IS NULL THEN RAISE EXCEPTION 'There is no such agent.' USING ERRCODE = '22023'; END IF;
  IF NOT automation.has_budget(who) THEN RAISE EXCEPTION 'Automations ran 200 times in the last hour. Try again later.' USING ERRCODE = '22023'; END IF;
  BEGIN
    today := (now() AT TIME ZONE p_timezone)::date;
  EXCEPTION WHEN OTHERS THEN
    today := (now() AT TIME ZONE 'UTC')::date;
  END;
  run := automation.open_run(who, NULL, p_agent, automation.agent_name(p_agent), 'manual', NULL);
  PERFORM automation.agent(run, who, p_agent, today);
  PERFORM automation.finish(run, true);
  RETURN run;
END $$;

-- Dry run for the editor: how many records pass right now, and the first few
CREATE OR REPLACE FUNCTION public.preview_automation(p_subject TEXT, p_conditions JSONB, p_timezone TEXT DEFAULT 'UTC')
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  today DATE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  PERFORM automation.check_conditions(p_subject, 'manual', p_conditions);
  BEGIN
    today := (now() AT TIME ZONE p_timezone)::date;
  EXCEPTION WHEN OTHERS THEN
    today := (now() AT TIME ZONE 'UTC')::date;
  END;
  RETURN (
    SELECT jsonb_build_object('count', count(*),
      'titles', COALESCE(jsonb_agg(COALESCE(r->>'title', r->>'name')) FILTER (WHERE n <= 5), '[]'::jsonb))
    FROM (SELECT r, row_number() OVER () AS n FROM automation.find(auth.uid(), p_subject, p_conditions, today) r) x);
END $$;

-- Answer a waiting run: make these changes, drop the rest. None = discard.
CREATE OR REPLACE FUNCTION public.answer_run(p_run UUID, p_changes UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  r public.automation_runs;
BEGIN
  SELECT * INTO r FROM public.automation_runs WHERE id = p_run AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That run no longer exists.' USING ERRCODE = 'P0002'; END IF;
  IF r.status <> 'waiting' THEN RAISE EXCEPTION 'This run has already been answered.' USING ERRCODE = '22023'; END IF;
  IF COALESCE(cardinality(p_changes), 0) = 0 THEN
    UPDATE public.automation_changes SET status = 'rejected' WHERE run_id = p_run AND status = 'proposed';
    UPDATE public.automation_runs SET status = 'discarded', finished_at = clock_timestamp() WHERE id = p_run;
  ELSE
    PERFORM automation.apply_run(p_run, p_changes);
  END IF;
  DELETE FROM public.notifications WHERE run_id = p_run AND kind = 'approval';
END $$;

-- Put everything back that a run changed. Anything edited since is left alone.
-- Returns how many changes were taken back and how many were kept.
CREATE OR REPLACE FUNCTION public.undo_run(p_run UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  r public.automation_runs;
  c public.automation_changes;
  t public.tasks;
  now_values JSONB;
  undone INTEGER := 0;
  kept INTEGER := 0;
  hit INTEGER;
BEGIN
  SELECT * INTO r FROM public.automation_runs WHERE id = p_run AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That run no longer exists.' USING ERRCODE = 'P0002'; END IF;
  IF r.status NOT IN ('done', 'failed') THEN RAISE EXCEPTION 'There is nothing to undo.' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('automation.quiet', 'on', true);
  FOR c IN SELECT * FROM public.automation_changes WHERE run_id = p_run AND status = 'applied' AND kind <> 'webhook' ORDER BY seq DESC LOOP
    hit := 0;
    IF c.kind = 'create_task' THEN
      DELETE FROM public.tasks WHERE id = c.target_id AND user_id = r.user_id AND title = c.after->>'title' AND status = c.after->>'status';
      GET DIAGNOSTICS hit = ROW_COUNT;
    ELSIF c.before IS NULL THEN
      hit := 1; -- it had changed nothing
    ELSIF c.kind = 'update_project' THEN
      UPDATE public.projects SET status = c.before->>'status' WHERE id = c.target_id AND user_id = r.user_id AND status = c.after->>'status';
      GET DIAGNOSTICS hit = ROW_COUNT;
    ELSE
      SELECT * INTO t FROM public.tasks WHERE id = c.target_id AND user_id = r.user_id FOR UPDATE;
      IF FOUND THEN
        now_values := jsonb_build_object('status', t.status, 'priority', t.priority, 'due_date', t.due_date, 'tags', t.tags);
        IF now_values @> c.after AND (NOT c.after ? 'tags' OR now_values->'tags' = c.after->'tags') THEN
          UPDATE public.tasks SET
            status = COALESCE(c.before->>'status', t.status),
            priority = COALESCE(c.before->>'priority', t.priority),
            due_date = CASE WHEN c.before ? 'due_date' THEN (c.before->>'due_date')::timestamptz ELSE t.due_date END,
            tags = COALESCE(c.before->'tags', t.tags),
            completed_at = CASE WHEN COALESCE(c.before->>'status', t.status) = 'done' THEN COALESCE(t.completed_at, now()) END
          WHERE id = t.id;
          hit := 1;
        END IF;
      END IF;
    END IF;
    IF hit > 0 THEN
      UPDATE public.automation_changes SET status = 'undone' WHERE id = c.id;
      undone := undone + 1;
    ELSE
      kept := kept + 1;
    END IF;
  END LOOP;
  PERFORM set_config('automation.quiet', '', true);
  IF undone > 0 THEN UPDATE public.automation_runs SET status = 'undone' WHERE id = p_run; END IF;
  RETURN jsonb_build_object('undone', undone, 'kept', kept);
END $$;

-- Called when the app opens: runs this person's schedules that are due. With
-- pg_cron working there is never anything left; without it, this keeps
-- schedules going whenever the app is in use. Also says whether the clock works.
CREATE OR REPLACE FUNCTION public.catch_up_automations()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  n INTEGER;
  clock BOOLEAN := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501'; END IF;
  n := automation.run_due(auth.uid());
  BEGIN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = ''nexushub-automations'' AND active)' INTO clock;
  EXCEPTION WHEN OTHERS THEN
    clock := false;
  END;
  RETURN jsonb_build_object('ran', n, 'clock', clock);
END $$;

-- An incoming webhook. The token is the only key, so it gives nothing away:
-- a wrong one and a switched-off one look the same.
CREATE OR REPLACE FUNCTION public.automation_hook(p_token TEXT, p_payload JSONB DEFAULT '{}'::jsonb)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  a public.automations;
BEGIN
  SELECT * INTO a FROM public.automations WHERE hook_token = p_token AND trigger_type = 'webhook' AND is_active;
  IF NOT FOUND THEN RETURN 'unknown'; END IF;
  IF pg_column_size(p_payload) > 65536 THEN RETURN 'too_big'; END IF;
  IF (SELECT count(*) FROM public.automation_runs WHERE automation_id = a.id AND source = 'webhook' AND started_at > now() - interval '1 hour') >= 60 THEN
    RETURN 'busy';
  END IF;
  IF NOT automation.matches('none', COALESCE(p_payload, '{}'::jsonb), a.conditions, current_date) THEN RETURN 'skipped'; END IF;
  RETURN CASE WHEN automation.run_safely(a, 'webhook', NULL, p_payload) IS NULL THEN 'busy' ELSE 'ok' END;
END $$;

-- Functions are open to everyone unless told otherwise
REVOKE ALL ON FUNCTION public.run_automation(UUID), public.run_agent(TEXT, TEXT), public.preview_automation(TEXT, JSONB, TEXT),
  public.answer_run(UUID, UUID[]), public.undo_run(UUID), public.catch_up_automations(), public.automation_hook(TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automation(UUID), public.run_agent(TEXT, TEXT), public.preview_automation(TEXT, JSONB, TEXT),
  public.answer_run(UUID, UUID[]), public.undo_run(UUID), public.catch_up_automations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.automation_hook(TEXT, JSONB) TO anon, authenticated;

-- ============================================================================
-- 11. THE CLOCK, OUTGOING WEBHOOKS, LIVE UPDATES
-- ============================================================================

-- Outgoing webhooks. Without it everything else still works.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_net is not available: %', SQLERRM;
END $$;

-- The clock. cron.schedule replaces a job of the same name.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.schedule('nexushub-automations', '* * * * *', 'SELECT automation.tick()');
  -- pg_cron logs every run and never tidies up: 1,440 rows a day
  PERFORM cron.schedule('nexushub-cron-log', '13 3 * * *', 'DELETE FROM cron.job_run_details WHERE end_time < now() - interval ''3 days''');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron is not available, schedules run while the app is open: %', SQLERRM;
END $$;

-- Tables the app listens to, so a change made by an automation shows at once
DO $$
DECLARE
  t TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN RETURN; END IF;
  FOREACH t IN ARRAY ARRAY['tasks', 'projects', 'files', 'automations', 'automation_runs', 'notifications'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- Tell the API about the new functions right away
NOTIFY pgrst, 'reload schema';
