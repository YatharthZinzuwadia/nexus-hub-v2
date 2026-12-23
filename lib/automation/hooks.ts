"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { NotInstalledError, catchUp, getAutomations, getNotifications, getRuns } from "@/lib/api/automations";
import { useAuthStore } from "@/lib/store/auth-store";
import { createClient } from "@/lib/supabase/client";
import type { Automation, Notification, Run } from "./types";

const NO_AUTOMATIONS: Automation[] = [];
const NO_RUNS: Run[] = [];
const NO_NOTES: Notification[] = [];

/** Asking again won't install a migration, anything else gets two more tries. */
const retry = (failures: number, error: Error) => !(error instanceof NotInstalledError) && failures < 2;

/** Everything about automation the app shows. Pass false to hold the requests. */
export function useAutomations(enabled = true) {
  const uid = useAuthStore((s) => s.user?.id);
  const on = enabled && Boolean(uid);
  const automationsQ = useQuery({ queryKey: ["automations", uid], queryFn: () => getAutomations(uid!), enabled: on, retry });
  const runsQ = useQuery({ queryKey: ["automation-runs", uid], queryFn: () => getRuns(uid!), enabled: on, retry });
  const automations = automationsQ.data ?? NO_AUTOMATIONS;
  const runs = runsQ.data ?? NO_RUNS;
  const error = runsQ.error ?? automationsQ.error;
  return {
    automations,
    runs,
    waiting: runs.filter((r) => r.status === "waiting"),
    loading: (automationsQ.isPending || runsQ.isPending) && !error,
    error,
    refetch: () => Promise.all([automationsQ.refetch(), runsQ.refetch()]),
  };
}

export function useNotifications() {
  const uid = useAuthStore((s) => s.user?.id);
  const { data = NO_NOTES } = useQuery({ queryKey: ["notifications", uid], queryFn: () => getNotifications(uid!), enabled: Boolean(uid), retry });
  return { notes: data, unread: data.filter((n) => !n.read_at).length };
}

/** Which cached queries go stale when a table changes. */
const STALE: Record<string, string[]> = {
  tasks: ["tasks"],
  projects: ["projects"],
  files: ["files", "storage-quota"],
  automations: ["automations"],
  automation_runs: ["automation-runs", "automation-run"],
  notifications: ["notifications"],
};

/**
 * Keeps every screen current while automations work in the background: listens
 * to the person's own rows and refreshes what they touch. Mounted once, in
 * the shell. Also runs schedules that came due while no clock was running.
 */
export function useLiveWorkspace() {
  const uid = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (!uid) return;
    const supabase = createClient();
    const changed = new Set<string>();
    let timer = 0;
    // One run can touch a hundred rows: collect them, then refresh once
    const refresh = (table: string) => {
      changed.add(table);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        for (const t of changed) for (const key of STALE[t]) void qc.invalidateQueries({ queryKey: [key] });
        changed.clear();
      }, 350);
    };

    let channel = supabase.channel(`workspace-${uid}`);
    for (const table of Object.keys(STALE)) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${uid}` }, (change) => {
        refresh(table);
        if (table !== "notifications" || change.eventType !== "INSERT") return;
        const note = change.new as Notification;
        toast(note.title, {
          id: note.id,
          description: note.body,
          action: note.href ? { label: note.kind === "approval" ? "Review" : "Open", onClick: () => router.push(note.href!) } : undefined,
        });
      });
    }
    channel.subscribe();

    // Without a clock in the database, an open tab keeps the schedules going
    let interval = 0;
    const tick = () =>
      catchUp()
        .then(({ clock }) => {
          if (!clock && !interval) interval = window.setInterval(tick, 60_000);
        })
        .catch(() => window.clearInterval(interval));
    void tick();

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [uid, qc, router]);
}
