/**
 * AUTOMATIONS API: the browser's side of the automation engine. Saving and
 * reading go through the tables (row level security keeps people apart);
 * anything that runs, answers or undoes goes through a database function.
 */

import { createClient } from "../supabase/client";
import type { AgentId, Automation, AutomationDraft, Change, Condition, Notification, Run, RunWithChanges, Subject } from "../automation/types";

/** The database is missing the automation migration. */
export class NotInstalledError extends Error {}

interface DbError {
  code?: string;
  message: string;
}

/** Errors the engine writes itself are already plain sentences. */
function explain(error: DbError): Error {
  // Unknown table, unknown function, unknown column
  if (["PGRST205", "PGRST202", "PGRST204", "42P01", "42703", "42883"].includes(error.code ?? "")) return new NotInstalledError("The database doesn't have the automation update yet.");
  return new Error(error.code === "22023" || error.code === "P0002" ? error.message : "That didn't work. Check your connection and try again.");
}

function unwrap<T>({ data, error }: { data: T | null; error: DbError | null }): T {
  if (error) throw explain(error);
  return data as T;
}

/* Automations -------------------------------------------------------------- */

export async function getAutomations(userId: string): Promise<Automation[]> {
  return unwrap(await createClient().from("automations").select("*").eq("user_id", userId).order("created_at"));
}

export async function createAutomation(userId: string, draft: AutomationDraft): Promise<Automation> {
  return unwrap(await createClient().from("automations").insert({ user_id: userId, ...draft }).select().single());
}

export async function updateAutomation(id: string, patch: Partial<AutomationDraft> & { is_active?: boolean }): Promise<Automation> {
  return unwrap(await createClient().from("automations").update(patch).eq("id", id).select().single());
}

export async function deleteAutomation(id: string): Promise<void> {
  unwrap(await createClient().from("automations").delete().eq("id", id));
}

/** How many records pass these checks right now, and the first five names. */
export async function previewAutomation(subject: Subject, conditions: Condition[], timezone: string): Promise<{ count: number; titles: string[] }> {
  return unwrap(await createClient().rpc("preview_automation", { p_subject: subject, p_conditions: conditions, p_timezone: timezone }));
}

/* Runs --------------------------------------------------------------------- */

type RunRow = Omit<Run, "change_count"> & { changes: { count: number }[] };

/** The latest runs, plus every one that still waits for an answer. */
export async function getRuns(userId: string): Promise<Run[]> {
  const runs = () => createClient().from("automation_runs").select("*, changes:automation_changes(count)").eq("user_id", userId).order("started_at", { ascending: false });
  const [recent, waiting] = await Promise.all([runs().limit(30), runs().eq("status", "waiting").limit(20)]);
  const rows = [...unwrap<RunRow[]>(recent), ...unwrap<RunRow[]>(waiting)];
  return [...new Map(rows.map((r) => [r.id, r])).values()].map(({ changes, ...run }) => ({ ...run, change_count: changes[0]?.count ?? 0 }));
}

export async function getRun(id: string): Promise<RunWithChanges | null> {
  const row = unwrap<(RunWithChanges & { changes: Change[] }) | null>(
    await createClient().from("automation_runs").select("*, changes:automation_changes(*)").eq("id", id).order("seq", { referencedTable: "automation_changes" }).maybeSingle(),
  );
  return row && { ...row, change_count: row.changes.length };
}

/** Both return the id of the new run. */
export async function runAutomation(id: string): Promise<string> {
  return unwrap(await createClient().rpc("run_automation", { p_id: id }));
}
export async function runAgent(agent: AgentId, timezone: string): Promise<string> {
  return unwrap(await createClient().rpc("run_agent", { p_agent: agent, p_timezone: timezone }));
}

/** Makes the listed changes and drops the rest. An empty list discards the run. */
export async function answerRun(id: string, changeIds: string[]): Promise<void> {
  unwrap(await createClient().rpc("answer_run", { p_run: id, p_changes: changeIds }));
}

export async function undoRun(id: string): Promise<{ undone: number; kept: number }> {
  return unwrap(await createClient().rpc("undo_run", { p_run: id }));
}

/** Clears the history. Runs that still wait for an answer stay. */
export async function clearRuns(userId: string): Promise<void> {
  unwrap(await createClient().from("automation_runs").delete().eq("user_id", userId).neq("status", "waiting"));
}

/** Runs whatever is due for this person. `clock` says if the database does that by itself. */
export async function catchUp(): Promise<{ ran: number; clock: boolean }> {
  return unwrap(await createClient().rpc("catch_up_automations"));
}

/* Notifications ------------------------------------------------------------ */

export async function getNotifications(userId: string): Promise<Notification[]> {
  return unwrap(await createClient().from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(40));
}

export async function markAllRead(userId: string): Promise<void> {
  unwrap(await createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null));
}

export async function clearNotifications(userId: string): Promise<void> {
  unwrap(await createClient().from("notifications").delete().eq("user_id", userId));
}
