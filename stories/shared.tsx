/**
 * Shared bits for the story files: the icon picker used by several controls
 * and realistic sample records shaped like the database types.
 */

import {
  Activity,
  CheckSquare,
  FolderGit2,
  FolderOpen,
  HardDrive,
  Search,
  Star,
  Trash2,
  Workflow,
} from "lucide-react";
import type { ArgType } from "@/lib/design/csf";
import type { File as DBFile, Project, Task } from "@/lib/types/database";

/** Icons offered in icon controls, by the name used in code. */
export const ICONS = {
  Activity,
  CheckSquare,
  FolderGit2,
  FolderOpen,
  HardDrive,
  Search,
  Star,
  Trash2,
  Workflow,
};

/** A select control for icon props. "none" leaves the icon out. */
export const iconArg = (description: string): ArgType => ({
  description,
  control: "select",
  options: ["none", ...Object.keys(ICONS)],
  mapping: { none: undefined, ...ICONS },
  table: { type: { summary: "LucideIcon" } },
});

/** Dates relative to now, so sample cards never look stale. */
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

export const sampleProject: Project = {
  id: "sample-pulse",
  user_id: "sample",
  title: "Pulse",
  description: "Uptime checks for side projects. One binary, a tiny dashboard and an alert when something goes quiet.",
  icon: "Code2",
  gradient: "",
  readme: null,
  demo_url: "https://example.com",
  github_url: "https://github.com/YatharthZinzuwadia/nexus-hub-v2",
  npm_url: null,
  featured_image: null,
  status: "active",
  visibility: "public",
  featured: false,
  tags: ["go", "sqlite", "htmx"],
  tech_stack: ["Go", "SQLite"],
  stars: 128,
  forks: 9,
  watchers: 14,
  issues: 3,
  language: "Go",
  total_commits: 212,
  last_commit_at: daysFromNow(-2),
  created_at: daysFromNow(-90),
  updated_at: daysFromNow(-2),
};

export const sampleTask: Task = {
  id: "sample-task",
  user_id: "sample",
  project_id: null,
  title: "Record the demo video",
  description: "Two minutes, one take. Show the system map, then the command bar.",
  status: "in-progress",
  priority: "high",
  position: 0,
  tags: ["portfolio", "video"],
  assigned_to: null,
  due_date: daysFromNow(3),
  start_date: null,
  completed_at: null,
  created_at: daysFromNow(-6),
  updated_at: daysFromNow(-1),
};

export const sampleFile: DBFile = {
  id: "sample-file",
  user_id: "sample",
  parent_folder_id: null,
  project_id: null,
  name: "case-study-cover.png",
  type: "file",
  mime_type: "image/png",
  storage_path: null,
  storage_bucket: "user-files",
  size_bytes: 842_113,
  extension: "png",
  is_public: false,
  uploaded_at: daysFromNow(-4),
  created_at: daysFromNow(-4),
  updated_at: daysFromNow(-4),
};

/** A project's worth of tasks: two late or due, a few open, two finished. */
export const sampleTasks: Task[] = (
  [
    ["Alert when a check fails twice", "todo", -2],
    ["Record the demo video", "in-progress", 3],
    ["Pick a status page domain", "todo", null],
    ["Write the install guide", "review", 6],
    ["Ship the first release", "done", -9],
    ["Store checks in SQLite", "done", -14],
  ] as const
).map(([title, status, due], i) => ({
  ...sampleTask,
  id: `sample-task-${i}`,
  title,
  status,
  due_date: due === null ? null : daysFromNow(due),
}));
