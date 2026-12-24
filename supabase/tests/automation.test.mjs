/**
 * AUTOMATION ENGINE, END TO END
 * Talks to a running local stack through the same public API as the app:
 *   yarn db:start && yarn db:test
 * Every test signs up its own user, so they don't touch each other.
 */

import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  execFileSync("npx", ["--no-install", "supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n")
    .map((l) => l.match(/^(\w+)="(.*)"$/)?.slice(1))
    .filter(Boolean),
);

/** Straight to the database, for what the API rightly refuses (moving the clock). */
const sql = (q) => execFileSync("docker", ["exec", "supabase_db_nexus-hub-v2", "psql", "-U", "postgres", "-qtAc", q], { encoding: "utf8" }).trim();

const connect = () => createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
/** Unwraps a Supabase answer and fails the test on an error. */
const ok = async (query) => {
  const { data, error } = await query;
  assert.equal(error, null, error?.message);
  return data;
};
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function person(guest = false) {
  const db = connect();
  const { data, error } = guest
    ? await db.auth.signInAnonymously({ options: { data: { name: "Guest", handle: `g_${Math.random()}` } } })
    : await db.auth.signUp({ email: `t${Math.random().toString(36).slice(2)}@example.com`, password: "correct-horse-9" });
  assert.equal(error, null, error?.message);
  const id = data.user.id;
  return {
    db,
    id,
    task: (t) => ok(db.from("tasks").insert({ user_id: id, ...t }).select().single()),
    get: (table, rowId) => ok(db.from(table).select("*").eq("id", rowId).single()),
    automation: (a) => ok(db.from("automations").insert({ user_id: id, name: "Test", ...a }).select().single()),
    runs: (automation) => ok(db.from("automation_runs").select("*, changes:automation_changes(*)").eq("automation_id", automation.id).order("started_at")),
  };
}
const refuses = async (query, pattern) => {
  const { error } = await query;
  assert.ok(error, "expected an error");
  assert.match(error.message, pattern);
};

test("the app can save projects, and the activity log fills itself", async () => {
  const me = await person();
  const p = await ok(me.db.from("projects").insert({ user_id: me.id, title: "One", featured_image: null }).select().single());
  await me.task({ title: "Logged" });
  await ok(me.db.from("projects").delete().eq("id", p.id));
  const events = await ok(me.db.from("analytics_events").select("event_type"));
  assert.deepEqual(events.map((e) => e.event_type).sort(), ["project_created", "project_deleted", "task_created"]);
});

test("two people with the same name before the @ both get a profile", async () => {
  const name = `twin${Math.random().toString(36).slice(2)}`;
  for (const host of ["a.com", "b.com"]) {
    const db = connect();
    const { data } = await db.auth.signUp({ email: `${name}@${host}`, password: "correct-horse-9" });
    const rows = await ok(db.from("profiles").select("id"));
    assert.deepEqual(rows, [{ id: data.user.id }], "sees exactly one profile: their own");
  }
});

test("an account can be deleted with everything in it", async () => {
  const me = await person();
  await ok(me.db.from("projects").insert({ user_id: me.id, title: "Going" }));
  await me.automation({ trigger_type: "task_created", actions: [{ type: "notify", message: "hi" }] });
  await me.task({ title: "Going too" });
  sql(`delete from auth.users where id = '${me.id}'`);
  assert.equal(sql(`select count(*) from public.automation_runs where user_id = '${me.id}'`), "0");
});

test("a task event runs at once, only when the checks pass", async () => {
  const me = await person();
  const a = await me.automation({
    trigger_type: "task_created",
    conditions: [{ field: "title", op: "contains", value: "bug" }],
    actions: [{ type: "set_priority", value: "urgent" }, { type: "add_tag", value: "Bug" }, { type: "notify", message: "New bug: {{title}} ({{priority}})" }],
    ask_first: false,
  });
  const other = await me.task({ title: "Write copy" });
  const bug = await me.task({ title: "Fix BUG \\1 in login" });
  const after = await me.get("tasks", bug.id);
  assert.equal(after.priority, "urgent");
  assert.deepEqual(after.tags, ["bug"]);
  assert.equal((await me.get("tasks", other.id)).priority, "medium");
  const [run, ...rest] = await me.runs(a);
  assert.equal(rest.length, 0);
  assert.equal(run.status, "done");
  assert.equal(run.about, "Fix BUG \\1 in login");
  const [n] = await ok(me.db.from("notifications").select("*"));
  assert.equal(n.body, "New bug: Fix BUG \\1 in login (medium)");
});

test("moving a task fires only for the chosen stage", async () => {
  const me = await person();
  const a = await me.automation({ trigger_type: "task_moved", trigger_config: { to: "review" }, actions: [{ type: "create_task", title: "Review {{title}}", days: "2", priority: "high" }], ask_first: false });
  const t = await me.task({ title: "Ship it" });
  await ok(me.db.from("tasks").update({ status: "in-progress" }).eq("id", t.id));
  assert.equal((await me.runs(a)).length, 0);
  await ok(me.db.from("tasks").update({ status: "review" }).eq("id", t.id));
  const made = await ok(me.db.from("tasks").select("*").eq("title", "Review Ship it").single());
  assert.equal(made.priority, "high");
  assert.equal(made.due_date.slice(0, 10), day(2));
});

test("ask first: nothing is written until the answer, then only what was ticked, and undo puts it back", async () => {
  const me = await person();
  const late = await Promise.all([1, 2, 3].map((n) => me.task({ title: `Late ${n}`, due_date: day(-n), tags: ["keep"] })));
  await me.task({ title: "Fine", due_date: day(5) });
  const a = await me.automation({
    trigger_type: "manual", subject: "tasks",
    conditions: [{ field: "due", op: "overdue" }],
    actions: [{ type: "set_priority", value: "urgent" }, { type: "add_tag", value: "late" }],
  });
  const id = await ok(me.db.rpc("run_automation", { p_id: a.id }));
  let [run] = await me.runs(a);
  assert.equal(run.id, id);
  assert.equal(run.status, "waiting");
  assert.equal(run.changes.length, 6);
  assert.equal((await me.get("tasks", late[0].id)).priority, "medium");

  const yes = run.changes.filter((c) => c.target_id !== late[2].id).map((c) => c.id);
  await ok(me.db.rpc("answer_run", { p_run: id, p_changes: yes }));
  assert.equal((await me.get("tasks", late[0].id)).priority, "urgent");
  assert.equal((await me.get("tasks", late[2].id)).priority, "medium");
  await refuses(me.db.rpc("answer_run", { p_run: id, p_changes: yes }), /already been answered/);

  // Edited since: that one is left alone
  await ok(me.db.from("tasks").update({ priority: "low" }).eq("id", late[1].id));
  assert.deepEqual(await ok(me.db.rpc("undo_run", { p_run: id })), { undone: 3, kept: 1 });
  const back = await me.get("tasks", late[0].id);
  assert.equal(back.priority, "medium");
  assert.deepEqual(back.tags, ["keep"]);
  assert.equal((await me.get("tasks", late[1].id)).priority, "low");
  [run] = await me.runs(a);
  assert.equal(run.status, "undone");
});

test("finishing and reopening a task keeps completed_at right, and undo is quiet", async () => {
  const me = await person();
  const t = await me.task({ title: "Close me" });
  const a = await me.automation({ trigger_type: "manual", subject: "tasks", actions: [{ type: "set_status", value: "done" }], ask_first: false });
  const listener = await me.automation({ name: "Listener", trigger_type: "task_moved", trigger_config: { to: "any" }, actions: [{ type: "notify", message: "moved" }] });
  const run = await ok(me.db.rpc("run_automation", { p_id: a.id }));
  assert.ok((await me.get("tasks", t.id)).completed_at);
  assert.equal((await me.runs(listener)).length, 1);
  await ok(me.db.rpc("undo_run", { p_run: run }));
  const back = await me.get("tasks", t.id);
  assert.equal(back.status, "todo");
  assert.equal(back.completed_at, null);
  assert.equal((await me.runs(listener)).length, 1, "undo set nothing off");
});

test("automations can't loop", async () => {
  const me = await person();
  const make = (name) => me.automation({ name, trigger_type: "task_created", actions: [{ type: "create_task", title: `${name} again` }], ask_first: false });
  await make("Ping");
  await make("Pong");
  await me.task({ title: "Start" });
  const tasks = await ok(me.db.from("tasks").select("id"));
  // Start, Ping, Pong, and one answer to each
  assert.equal(tasks.length, 5);
});

test("a failing automation never blocks the person, and is switched off after five", async () => {
  const me = await person();
  const a = await me.automation({ trigger_type: "task_created", actions: [{ type: "notify", message: "x" }] });
  // Break it from below, as a future bug would
  sql(`set session_replication_role = replica; update public.automations set actions = '[{"type":"set_due","days":"boom"}]' where id = '${a.id}'`);
  for (let i = 0; i < 6; i++) await me.task({ title: `T${i}` });
  assert.equal((await ok(me.db.from("tasks").select("id"))).length, 6);
  const now = await me.get("automations", a.id);
  assert.equal(now.is_active, false);
  assert.equal((await me.runs(a)).length, 5);
  assert.equal((await ok(me.db.from("notifications").select("id").eq("kind", "problem"))).length, 5);
});

test("schedules land on the person's own clock, through a daylight saving change", () => {
  const next = (cfg, tz, after) => sql(`select to_char(automation.next_run('${JSON.stringify(cfg)}', '${tz}', '${after}') at time zone 'UTC', 'YYYY-MM-DD HH24:MI')`);
  assert.equal(next({ every: "day", at: "09:00" }, "Asia/Kolkata", "2026-12-23T03:29Z"), "2026-12-23 03:30");
  assert.equal(next({ every: "day", at: "09:00" }, "Asia/Kolkata", "2026-12-23T03:30Z"), "2026-12-24 03:30");
  assert.equal(next({ every: "weekday", at: "09:00" }, "UTC", "2026-12-25T10:00Z"), "2026-12-28 09:00");
  assert.equal(next({ every: "week", at: "18:30", day: 0 }, "UTC", "2026-12-23T00:00Z"), "2026-12-27 18:30");
  assert.equal(next({ every: "month", at: "08:00", day: 1 }, "UTC", "2026-12-23T00:00Z"), "2027-01-01 08:00");
  assert.equal(next({ every: "hour" }, "UTC", "2026-12-23T10:20Z"), "2026-12-23 11:00");
  // New York moves from UTC-5 to UTC-4 on 14 March 2027
  assert.equal(next({ every: "day", at: "09:00" }, "America/New_York", "2027-03-13T15:00Z"), "2027-03-14 13:00");
});

test("the clock runs what is due once, and a new look replaces unanswered suggestions", async () => {
  const me = await person();
  await me.task({ title: "Overdue", due_date: day(-1) });
  const a = await me.automation({ trigger_type: "schedule", trigger_config: { every: "day", at: "09:00" }, subject: "tasks", conditions: [{ field: "due", op: "overdue" }], actions: [{ type: "set_priority", value: "high" }] });
  assert.ok(new Date(a.next_run_at) > new Date());
  const rewind = () => sql(`set session_replication_role = replica; update public.automations set next_run_at = now() - interval '1 minute' where id = '${a.id}'`);
  rewind();
  sql("select automation.tick()");
  sql("select automation.tick()");
  assert.equal((await me.runs(a)).length, 1);
  assert.ok(new Date((await me.get("automations", a.id)).next_run_at) > new Date());
  rewind();
  const caught = await ok(me.db.rpc("catch_up_automations"));
  assert.equal(caught.clock, true);
  const runs = await me.runs(a);
  assert.deepEqual(runs.map((r) => r.status), ["replaced", "waiting"]);
  assert.equal((await ok(me.db.from("notifications").select("id").eq("kind", "approval"))).length, 1);
});

test("incoming webhooks: token, checks, payload values, and switching off", async () => {
  const me = await person();
  const a = await me.automation({
    trigger_type: "webhook",
    conditions: [{ field: "payload", path: "action", op: "is", value: "opened" }],
    actions: [{ type: "create_task", title: "Look at: {{payload.issue.title}}", tag: "github" }],
    ask_first: false,
  });
  assert.match(a.hook_token, /^[0-9a-f]{64}$/);
  const anyone = connect();
  const hook = (token, payload) => ok(anyone.rpc("automation_hook", { p_token: token, p_payload: payload }));
  assert.equal(await hook("nope", {}), "unknown");
  assert.equal(await hook(a.hook_token, { action: "closed" }), "skipped");
  assert.equal(await hook(a.hook_token, { action: "opened", issue: { title: "Crash on load" } }), "ok");
  const [t] = await ok(me.db.from("tasks").select("*"));
  assert.equal(t.title, "Look at: Crash on load");
  assert.deepEqual(t.tags, ["github"]);
  await ok(me.db.from("automations").update({ is_active: false }).eq("id", a.id));
  assert.equal(await hook(a.hook_token, { action: "opened" }), "unknown");
});

test("outgoing webhooks only go to public https hosts, and never from guests", async () => {
  for (const url of ["http://example.com", "https://localhost/x", "https://127.0.0.1/", "https://a.internal/", "https://[::1]/", "https://user@example.com/", "https://example.com:8080/", "https://db/", "ftp://example.com"])
    assert.equal(sql(`select automation.url_ok('${url}')`), "f", url);
  assert.equal(sql("select automation.url_ok('https://hooks.slack.com/services/T0/B0/x')"), "t");
  const guest = await person(true);
  const draft = { user_id: guest.id, name: "Out", trigger_type: "manual", actions: [{ type: "webhook", url: "https://example.com/hook" }] };
  await refuses(guest.db.from("automations").insert(draft), /Create an account to send webhooks/);
  const me = await person();
  const a = await me.automation({ trigger_type: "manual", actions: draft.actions, ask_first: false });
  await ok(me.db.rpc("run_automation", { p_id: a.id }));
  const [run] = await me.runs(a);
  assert.equal(run.status, "done", JSON.stringify(run));
  assert.ok(run.changes[0].request_id);
});

test("bad automations are refused in plain words", async () => {
  const me = await person();
  const save = (a) => me.db.from("automations").insert({ user_id: me.id, name: "Bad", trigger_type: "manual", actions: [{ type: "notify", message: "x" }], ...a });
  await refuses(save({ actions: [] }), /between one and six/);
  await refuses(save({ actions: [{ type: "set_priority", value: "high" }] }), /look at tasks/);
  await refuses(save({ subject: "tasks", conditions: [{ field: "due", op: "within", value: "soon" }] }), /number of days/);
  await refuses(save({ subject: "files", conditions: [{ field: "priority", value: "high" }] }), /can't be used here/);
  await refuses(save({ trigger_type: "schedule", trigger_config: { every: "day", at: "25:00" } }), /Check the schedule/);
  await refuses(save({ trigger_type: "schedule", trigger_config: { every: "month", day: 31 } }), /Check the schedule/);
  await refuses(save({ actions: [{ type: "drop_table" }] }), /isn't one automations can do/);
});

test("people only reach their own, and can't write what the engine writes", async () => {
  const [me, other] = await Promise.all([person(), person()]);
  const a = await me.automation({ trigger_type: "manual", actions: [{ type: "create_task", title: "Mine" }] });
  const run = await ok(me.db.rpc("run_automation", { p_id: a.id }));
  for (const table of ["automations", "automation_runs", "automation_changes", "notifications"]) assert.deepEqual(await ok(other.db.from(table).select("id")), []);
  await refuses(other.db.rpc("run_automation", { p_id: a.id }), /no longer exists/);
  await refuses(other.db.rpc("answer_run", { p_run: run, p_changes: [] }), /no longer exists/);
  await refuses(other.db.rpc("undo_run", { p_run: run }), /no longer exists/);
  await refuses(other.db.from("automations").insert({ user_id: me.id, name: "x", trigger_type: "manual", actions: [{ type: "notify", message: "x" }] }), /row-level security/);
  await refuses(me.db.from("automation_changes").update({ status: "applied" }).eq("run_id", run), /permission denied/);
  await refuses(me.db.from("notifications").insert({ user_id: me.id, title: "x" }), /permission denied/);
  await refuses(connect().rpc("run_agent", { p_agent: "triage" }), /permission denied/);
  await refuses(connect().from("automations").select("id"), /permission denied/);
  const forged = await ok(me.db.from("automations").update({ run_count: 99, next_run_at: day(0), hook_token: "short" }).eq("id", a.id).select().single());
  assert.equal(forged.run_count, 1);
  assert.equal(forged.hook_token, null);
});

test("the four agents read the workspace, and suggest nothing twice", async () => {
  const me = await person();
  const project = await ok(me.db.from("projects").insert({ user_id: me.id, title: "Bare", status: "active" }).select().single());
  await me.task({ title: "Late", due_date: day(-3), project_id: project.id });
  await me.task({ title: "No date", priority: "high" });
  await ok(me.db.from("files").insert({ user_id: me.id, name: "big.mov", type: "file", mime_type: "video/quicktime", size_bytes: 5e6 }));
  const run = async (agent) => {
    const id = await ok(me.db.rpc("run_agent", { p_agent: agent, p_timezone: "UTC" }));
    return ok(me.db.from("automation_runs").select("*, changes:automation_changes(*)").eq("id", id).single());
  };
  const triage = await run("triage");
  assert.equal(triage.summary, "1 late and 0 stalled out of 2 open tasks.");
  assert.deepEqual(triage.changes.map((c) => c.suggested).sort(), [false, true]);
  assert.equal(triage.steps.length, 3);

  const audit = await run("project-audit");
  assert.equal(audit.changes.length, 4);
  await ok(me.db.rpc("answer_run", { p_run: audit.id, p_changes: audit.changes.map((c) => c.id) }));
  const again = await run("project-audit");
  assert.equal(again.changes.length, 0, "the tasks already exist");
  assert.equal(again.status, "done");

  const plan = await run("plan-week");
  assert.equal(plan.changes.filter((c) => c.kind === "update_task").length, 5);
  assert.equal(plan.changes.filter((c) => c.kind === "create_task").length, 1);
  assert.equal(plan.findings[0].text, "1. Late (Bare)");

  const storage = await run("storage-report");
  assert.equal(storage.status, "done");
  assert.match(storage.findings[0].text, /big\.mov, 4\.8 MB/);
});

test("the dry run counts what passes", async () => {
  const me = await person();
  for (let i = 0; i < 7; i++) await me.task({ title: `T${i}`, priority: i < 6 ? "high" : "low" });
  const seen = await ok(me.db.rpc("preview_automation", { p_subject: "tasks", p_conditions: [{ field: "priority", op: "at_least", value: "high" }], p_timezone: "UTC" }));
  assert.equal(seen.count, 6);
  assert.equal(seen.titles.length, 5);
});

test("a schedule can run an agent and leave its suggestions waiting", async () => {
  const me = await person();
  await me.task({ title: "Late", due_date: day(-2) });
  const a = await me.automation({ trigger_type: "schedule", trigger_config: { every: "weekday", at: "08:00" }, actions: [{ type: "run_agent", agent: "triage" }] });
  sql(`set session_replication_role = replica; update public.automations set next_run_at = now() where id = '${a.id}'`);
  await ok(me.db.rpc("catch_up_automations"));
  const [run] = await me.runs(a);
  assert.equal(run.status, "waiting");
  assert.equal(run.summary, "1 late and 0 stalled out of 1 open task.");
  assert.equal(run.metrics.length, 3);
});
