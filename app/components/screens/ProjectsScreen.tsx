"use client";

/**
 * PROJECTS: a parts tray. Every project is a chip whose pins are its tasks,
 * so the tray shows at a glance what is busy, late or finished. The featured
 * one sits on the red plate with its next steps; the last cell is an empty
 * footprint waiting for a new part. Shares the ["projects", uid] and
 * ["tasks", uid] caches with the dashboard.
 */

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, ExternalLink, Github, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { createProject, deleteProject, getProjects, updateProject } from "@/lib/api/projects";
import { getTasks } from "@/lib/api/tasks";
import { dueText, nextUp, useMoveTask } from "@/lib/board/tasks";
import { isOverdue } from "@/lib/board/useWorkspace";
import type { Project, ProjectStatus, Task } from "@/lib/types/database";
import { ProjectDetailModal } from "../ui/ProjectDetailModal";
import { ProjectChip } from "../ui/ProjectChip";
import { ConfirmDialog, Dialog, EmptyState, Menu, PageHeader } from "../ui/kit";
import { ProjectsIcon } from "../ui/icons";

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

const NO_TASKS: Task[] = [];

interface FormState {
  title: string;
  description: string;
  status: ProjectStatus;
  tags: string;
  github_url: string;
  demo_url: string;
}
const EMPTY_FORM: FormState = { title: "", description: "", status: "active", tags: "", github_url: "", demo_url: "" };

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the route passes onNavigate to every screen
export default function ProjectsScreen(_props: ProjectsScreenProps) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const key = ["projects", user?.id];
  const { data: projects = [], isPending: isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () => getProjects(user!.id),
    enabled: !!user,
  });
  const { data: tasks = NO_TASKS } = useQuery({
    queryKey: ["tasks", user?.id],
    queryFn: () => getTasks(user!.id),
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
  const tasksOf = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) if (t.project_id) map.set(t.project_id, [...(map.get(t.project_id) ?? []), t]);
    return (p: Project) => map.get(p.id) ?? NO_TASKS;
  }, [tasks]);

  // One project gets the plate: the one marked featured, else the latest live one
  const lead = visible.find((p) => p.featured) ?? visible.find((p) => p.status === "active");
  const tray = visible.filter((p) => p !== lead);

  const live = projects.filter((p) => p.status === "active").length;
  const stars = projects.reduce((s, p) => s + (p.stars || 0), 0);
  const summary = isLoading
    ? "Reading your projects…"
    : projects.length === 0
      ? "Everything you build gets a chip here."
      : `${projects.length} ${projects.length === 1 ? "project" : "projects"}, ${live} live${stars ? `, ${stars.toLocaleString()} stars between them` : ""}.`;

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
        title="PROJECT_REPOSITORY"
        path={summary}
        actions={
          <>
            <div className="segmented" role="group" aria-label="Filter projects">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary" onClick={() => openForm("new")}>
              <Plus /> New project
            </button>
          </>
        }
      />

      {error ? (
        <EmptyState icon={ProjectsIcon} title="Couldn't load projects" body={(error as Error).message} />
      ) : isLoading ? (
        <div className="space-y-8" role="status" aria-label="Loading projects">
          <div className="skeleton h-72" />
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-60" />
            ))}
          </div>
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={ProjectsIcon}
          title={filter === "all" ? "No projects yet" : "Nothing in this filter"}
          body={filter === "all" ? "Add the first thing you've built. Its tasks will show up as pins on the chip." : "Try another filter."}
          action={
            filter === "all" && (
              <button type="button" className="btn btn-primary" onClick={() => openForm("new")}>
                <Plus /> New project
              </button>
            )
          }
        />
      ) : (
        <>
          {lead && <Lead project={lead} tasks={tasksOf(lead)} onOpen={() => setViewing(lead)} onEdit={() => openForm(lead)} />}
          <ul className={`grid border-l border-t border-line sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4 ${lead ? "mt-8" : ""}`}>
            {tray.map((p) => (
              <li key={p.id} data-build className="group relative flex flex-col border-b border-r border-line bg-surface-0 p-4 pb-3 sm:p-5 sm:pb-3">
                <h2 className="sr-only">{p.title}</h2>
                <button
                  type="button"
                  onClick={() => setViewing(p)}
                  className="block w-full text-left transition-transform duration-200 [transition-timing-function:var(--ease-out)] active:scale-[0.985] motion-safe:group-hover:-translate-y-1"
                  aria-label={`Open ${p.title}`}
                >
                  <ProjectChip project={p} tasks={tasksOf(p)} />
                </button>
                <p className="mt-3 line-clamp-2 flex-1 px-1 text-ink-2">{p.description || "No description yet."}</p>
                <div className="mt-2 flex h-11 items-center px-1">
                  {p.stars > 0 && <span className="text-[15px] text-ink-2">{p.stars.toLocaleString()} stars</span>}
                  <span className="ml-auto flex items-center">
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
                    <Menu
                      label={`Actions for ${p.title}`}
                      trigger={<MoreHorizontal />}
                      items={[
                        { label: "Edit", icon: Edit3, onSelect: () => openForm(p) },
                        { label: "Delete", icon: Trash2, onSelect: () => setConfirm(p), danger: true },
                      ]}
                    />
                  </span>
                </div>
              </li>
            ))}
            {/* The next part's place on the tray */}
            <li className="border-b border-r border-line bg-surface-0 p-4 sm:p-5" data-build>
              <button
                type="button"
                onClick={() => openForm("new")}
                className="footprint grid h-full min-h-44 w-full place-items-center font-semibold text-ink-2 transition-colors hover:border-gold hover:text-ink"
              >
                <span className="flex items-center gap-2">
                  <Plus className="h-5 w-5" /> Add a project
                </span>
              </button>
            </li>
          </ul>
        </>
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
                Stack <span className="font-normal text-ink-3">(comma separated)</span>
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
          {formError && <p role="alert" className="font-semibold text-signal">{formError}</p>}
        </form>
      </Dialog>

      {viewing && (
        <ProjectDetailModal
          project={viewing}
          tasks={tasksOf(viewing)}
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

/* -------------------------------------------------------------------------- */

/** The project on the plate: its chip, its pitch and its next few tasks. */
function Lead({ project, tasks, onOpen, onEdit }: { project: Project; tasks: Task[]; onOpen: () => void; onEdit: () => void }) {
  const move = useMoveTask();
  const steps = nextUp(tasks.filter((t) => t.status !== "done")).slice(0, 3);
  return (
    <section aria-label="Featured project" data-build className="plate group grid gap-7 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-10">
      <h2 className="sr-only">{project.title}</h2>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${project.title}`}
        className="block w-full self-center text-left transition-transform duration-200 [transition-timing-function:var(--ease-out)] active:scale-[0.99]"
      >
        <ProjectChip project={project} tasks={tasks} size="lg" />
      </button>
      <div className="flex flex-col">
        <p className="max-w-[52ch] text-[18px] leading-snug">{project.description || "No description yet."}</p>
        {steps.length > 0 && (
          <ul className="mt-4 border-t border-line">
            {steps.map((t) => (
              <li key={t.id} className="flex items-center border-b border-line">
                <button
                  type="button"
                  onClick={() => void move(t, "done", `Done: ${t.title}`)}
                  className="-ml-3 grid h-12 w-11 shrink-0 place-items-center"
                  aria-label={`Mark “${t.title}” done`}
                >
                  <span className="pad" />
                </button>
                <span className="min-w-0 flex-1 truncate font-semibold">{t.title}</span>
                <span className={`shrink-0 pl-3 text-[15px] ${isOverdue(t) ? "font-semibold text-gold" : "text-ink-2"}`}>{dueText(t)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
          {project.demo_url && (
            <a href={project.demo_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              Open live site
            </a>
          )}
          {project.github_url && (
            <a href={project.github_url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
              <Github /> Repository
            </a>
          )}
          <button type="button" className="btn btn-secondary" onClick={onEdit}>
            <Edit3 /> Edit
          </button>
        </div>
      </div>
    </section>
  );
}
