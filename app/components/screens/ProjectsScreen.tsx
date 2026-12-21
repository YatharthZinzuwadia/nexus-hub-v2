"use client";

/**
 * PROJECTS — the portfolio. Cards with generated covers (or the project's
 * own image), real links, a detail view with dev tools, and a create/edit
 * form. Shares the ["projects", uid] cache with the dashboard.
 */

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Edit3,
  ExternalLink,
  FolderGit2,
  FolderSearch,
  Github,
  MoreHorizontal,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { createProject, deleteProject, getProjects, updateProject } from "@/lib/api/projects";
import type { Project, ProjectStatus } from "@/lib/types/database";
import { ProjectDetailModal } from "../ui/ProjectDetailModal";
import { ProjectCover } from "../ui/ProjectCover";
import { ConfirmDialog, Dialog, EmptyState, Menu, PageHeader, StatTile, enter, relativeTime } from "../ui/kit";

interface ProjectsScreenProps {
  onNavigate: (screen: string) => void;
}

type Filter = "all" | "active" | "wip" | "archived";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Live" },
  { id: "wip", label: "In progress" },
  { id: "archived", label: "Archived" },
];

const STATUS_DOT: Record<string, string> = {
  active: "bg-success",
  wip: "bg-[var(--warning)]",
  completed: "bg-ink-2",
  archived: "bg-ink-3",
};

interface FormState {
  title: string;
  description: string;
  status: ProjectStatus;
  tags: string;
  github_url: string;
  demo_url: string;
}
const EMPTY_FORM: FormState = { title: "", description: "", status: "active", tags: "", github_url: "", demo_url: "" };

export default function ProjectsScreen({ onNavigate }: ProjectsScreenProps) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const key = ["projects", user?.id];
  const { data: projects = [], isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () => getProjects(user!.id),
    enabled: !!user,
  });
  const setProjects = (fn: (p: Project[]) => Project[]) => qc.setQueryData<Project[]>(key, (old = []) => fn(old));

  const [filter, setFilter] = useState<Filter>("all");
  const [viewing, setViewing] = useState<Project | null>(null);
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<Project | null>(null);

  const visible = useMemo(
    () => (filter === "all" ? projects : projects.filter((p) => p.status === filter)),
    [projects, filter],
  );
  const stars = projects.reduce((s, p) => s + (p.stars || 0), 0);

  const openForm = (p: Project | "new") => {
    setFormError("");
    setForm(
      p === "new"
        ? EMPTY_FORM
        : {
            title: p.title,
            description: p.description || "",
            status: p.status,
            tags: (p.tags || []).join(", "),
            github_url: p.github_url || "",
            demo_url: p.demo_url || "",
          },
    );
    setViewing(null);
    setEditing(p);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editing) return;
    if (!form.title.trim()) return setFormError("Every project needs a name.");
    const fields = {
      title: form.title.trim(),
      description: form.description.trim(),
      status: form.status,
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      github_url: form.github_url.trim() || null,
      demo_url: form.demo_url.trim() || null,
    };
    setSaving(true);
    try {
      if (editing === "new") {
        const created = await createProject({
          ...fields,
          user_id: user.id,
          icon: "Code2",
          gradient: "",
          readme: null,
          npm_url: null,
          featured_image: null,
          visibility: "public",
          featured: false,
          tech_stack: [],
          language: null,
          last_commit_at: null,
        });
        setProjects((p) => [created, ...p]);
        toast.success("Project created");
      } else {
        const updated = await updateProject(editing.id, fields);
        setProjects((p) => p.map((x) => (x.id === updated.id ? updated : x)));
        toast.success("Project saved");
      }
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't save the project.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const p = confirm;
    if (!p) return;
    setConfirm(null);
    setViewing(null);
    setProjects((list) => list.filter((x) => x.id !== p.id));
    try {
      await deleteProject(p.id);
      toast.success("Project deleted");
    } catch {
      setProjects((list) => [p, ...list]);
      toast.error("Couldn't delete the project.");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="02 · Projects"
        title="Projects"
        description="What you've built, with the links that prove it. Open a card for stats and dev tools."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => onNavigate("agents?run=project-audit")}>
              <FolderSearch /> Audit
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openForm("new")}>
              <Plus /> New project
            </button>
          </>
        }
      >
        <div className="no-scrollbar -mx-[var(--gutter)] overflow-x-auto px-[var(--gutter)]">
          <div className="segmented" role="group" aria-label="Filter projects">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                <span className="ml-1.5 text-ink-3">
                  {f.id === "all" ? projects.length : projects.filter((p) => p.status === f.id).length}
                </span>
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      <motion.section aria-label="Project numbers" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" {...enter(0.05)}>
        <StatTile label="Projects" value={projects.length} icon={FolderGit2} loading={isLoading} />
        <StatTile label="Live" value={projects.filter((p) => p.status === "active").length} loading={isLoading} />
        <StatTile label="In progress" value={projects.filter((p) => p.status === "wip").length} loading={isLoading} />
        <StatTile label="Stars" value={stars.toLocaleString()} icon={Star} loading={isLoading} />
      </motion.section>

      {error ? (
        <EmptyState icon={FolderGit2} title="Couldn't load projects" body={(error as Error).message} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="panel overflow-hidden">
              <div className="skeleton h-36 rounded-none" />
              <div className="space-y-2 p-5">
                <div className="skeleton h-5 w-1/2" />
                <div className="skeleton h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title={filter === "all" ? "No projects yet" : "Nothing in this filter"}
          body={filter === "all" ? "Add the first thing you've built. A repo link and a live demo make it count." : "Try another filter."}
          action={
            filter === "all" && (
              <button type="button" className="btn btn-primary" onClick={() => openForm("new")}>
                <Plus /> New project
              </button>
            )
          }
        />
      ) : (
        <motion.ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4" {...enter(0.1)}>
          {visible.map((p) => (
            <li key={p.id} className="group card-link panel relative flex flex-col overflow-hidden">
              <button
                type="button"
                onClick={() => setViewing(p)}
                className="flex flex-1 flex-col text-left"
                aria-label={`Open ${p.title}`}
              >
                <div className="h-36 shrink-0 border-b border-line">
                  <ProjectCover project={p} />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="pr-8 text-base font-semibold text-ink">{p.title}</h2>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-relaxed text-ink-2">
                    {p.description || "No description yet."}
                  </p>
                  {p.tags?.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-1.5">
                      {p.tags.slice(0, 4).map((t) => (
                        <li key={t} className="chip">
                          {t}
                        </li>
                      ))}
                      {p.tags.length > 4 && <li className="chip">+{p.tags.length - 4}</li>}
                    </ul>
                  )}
                </div>
              </button>
              <div className="flex items-center gap-3 border-t border-line px-5 py-3 font-mono text-xs text-ink-3">
                <span className="flex items-center gap-1.5 capitalize">
                  <span className={`status-dot ${STATUS_DOT[p.status] ?? "bg-ink-3"}`} />
                  {p.status === "wip" ? "in progress" : p.status === "active" ? "live" : p.status}
                </span>
                <span className="flex items-center gap-1">
                  <Star className="h-3 w-3" /> {(p.stars || 0).toLocaleString()}
                </span>
                <span className="hidden sm:inline">· {relativeTime(p.updated_at)}</span>
                <span className="ml-auto flex items-center gap-0.5">
                  {p.github_url && (
                    <a href={p.github_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-icon btn-sm" aria-label={`${p.title} on GitHub`}>
                      <Github />
                    </a>
                  )}
                  {p.demo_url && (
                    <a href={p.demo_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-icon btn-sm" aria-label={`${p.title} live demo`}>
                      <ExternalLink />
                    </a>
                  )}
                </span>
              </div>
              <div className="absolute right-2 top-2 rounded-[var(--radius-sm)] bg-black/45 [&>div>.btn]:text-white">
                <Menu
                  label={`Actions for ${p.title}`}
                  trigger={<MoreHorizontal />}
                  items={[
                    { label: "Edit", icon: Edit3, onSelect: () => openForm(p) },
                    { label: "Delete", icon: Trash2, onSelect: () => setConfirm(p), danger: true },
                  ]}
                />
              </div>
            </li>
          ))}
        </motion.ul>
      )}

      {/* Create / edit */}
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New project" : "Edit project"}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="submit" form="project-form" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing === "new" ? "Create project" : "Save changes"}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="p-title" className="field-label">
              Name
            </label>
            <input id="p-title" data-autofocus className="field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Pulse" />
          </div>
          <div>
            <label htmlFor="p-desc" className="field-label">
              Two-line pitch
            </label>
            <textarea
              id="p-desc"
              className="field min-h-[88px]"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What it does and who it's for."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="p-status" className="field-label">
                Status
              </label>
              <select id="p-status" className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                <option value="active">Live</option>
                <option value="wip">In progress</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div>
              <label htmlFor="p-tags" className="field-label">
                Stack <span className="text-ink-3">(comma separated)</span>
              </label>
              <input id="p-tags" className="field" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="go, sqlite" />
            </div>
          </div>
          <div>
            <label htmlFor="p-gh" className="field-label">
              GitHub URL
            </label>
            <input id="p-gh" type="url" inputMode="url" className="field" value={form.github_url} onChange={(e) => setForm({ ...form, github_url: e.target.value })} placeholder="https://github.com/you/repo" />
          </div>
          <div>
            <label htmlFor="p-demo" className="field-label">
              Live demo URL
            </label>
            <input id="p-demo" type="url" inputMode="url" className="field" value={form.demo_url} onChange={(e) => setForm({ ...form, demo_url: e.target.value })} placeholder="https://…" />
          </div>
          {formError && <p className="text-sm text-signal">{formError}</p>}
        </form>
      </Dialog>

      {viewing && (
        <ProjectDetailModal
          project={viewing}
          isOpen={!!viewing}
          onClose={() => setViewing(null)}
          onEdit={(p) => openForm(p)}
          onDelete={() => {
            setConfirm(viewing);
            setViewing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirm}
        title="Delete this project?"
        body={
          <>
            <span className="text-ink">{confirm?.title}</span> and its links will be removed. Tasks linked to it stay on your board.
          </>
        }
        onConfirm={remove}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
