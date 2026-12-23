"use client";

import { useQuery } from "@tanstack/react-query";
import { getStorageQuota } from "@/lib/api/files";
import { getProjects } from "@/lib/api/projects";
import { getTasks } from "@/lib/api/tasks";
import { useAuthStore } from "@/lib/store/auth-store";
import type { Project, Task } from "@/lib/types/database";

const NO_TASKS: Task[] = [];
const NO_PROJECTS: Project[] = [];

/** "842 KB": sizes as people say them. */
export function formatSize(bytes: number) {
  if (!bytes) return "0 KB";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i > 1 ? 1 : 0)} ${units[i]}`;
}

export const isOverdue = (task: Task) => {
  if (!task.due_date || task.status === "done") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${task.due_date.slice(0, 10)}T00:00:00`) < today;
};

/**
 * The numbers the rail and the dashboard show, from the same cached queries
 * the screens use. Pass false to hold the requests until they're needed.
 */
export function useWorkspace(enabled = true) {
  const uid = useAuthStore((s) => s.user?.id);
  const on = enabled && Boolean(uid);
  const tasksQ = useQuery({ queryKey: ["tasks", uid], queryFn: () => getTasks(uid!), enabled: on });
  const projectsQ = useQuery({ queryKey: ["projects", uid], queryFn: () => getProjects(uid!), enabled: on });
  const storageQ = useQuery({ queryKey: ["storage-quota", uid], queryFn: () => getStorageQuota(uid!), enabled: on });

  const tasks = tasksQ.data ?? NO_TASKS;
  const projects = projectsQ.data ?? NO_PROJECTS;
  const open = tasks.filter((t) => t.status !== "done");
  return {
    tasks,
    projects,
    open,
    overdue: open.filter(isOverdue),
    activeProjects: projects.filter((p) => p.status === "active"),
    storage: storageQ.data?.used_bytes ?? 0,
    storageLimit: storageQ.data?.quota_bytes ?? 0,
    /** True until tasks and projects have both arrived */
    loading: !tasksQ.isFetched || !projectsQ.isFetched,
    /** Also true after a failed read: no figure beats a wrong "0 KB" */
    storageLoading: !storageQ.data,
  };
}
