"use client";

/**
 * Project details. "Overview" is the chip, what it's about and its tasks as
 * pads you can fill; "Dev tools" are links that work off the GitHub URL
 * (github.dev, CodeSandbox, GitIngest, GitMCP).
 */

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Edit3, ExternalLink, Github, Trash2 } from "lucide-react";
import { dueText, nextUp, useMoveTask } from "@/lib/board/tasks";
import { isOverdue } from "@/lib/board/useWorkspace";
import type { Project, Task } from "@/lib/types/database";
import { Dialog, relativeTime } from "./kit";
import { ProjectChip } from "./ProjectChip";

const NO_TASKS: Task[] = [];

interface ProjectDetailModalProps {
  project: Project;
  /** The project's own tasks, shown as pins and as a list */
  tasks?: Task[];
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (project: Project) => void;
  onDelete?: (projectId: string) => void;
}

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="field-label">{label}</p>
      <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-line-strong bg-surface-0 py-1 pl-3 pr-1">
        <code className="min-w-0 flex-1 truncate text-[14.5px] text-ink">{value}</code>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label={`Copy ${label}`}
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? <Check className="text-success" /> : <Copy />}
        </button>
      </div>
    </div>
  );
}

export const ProjectDetailModal = ({ project, tasks = NO_TASKS, isOpen, onClose, onEdit, onDelete }: ProjectDetailModalProps) => {
  const move = useMoveTask();
  const [tab, setTab] = useState<"overview" | "tools">("overview");
  const githubUrl = project.github_url || "";
  const hasGithub = githubUrl.includes("github.com");
  const repoPath = githubUrl.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
  const list = [...nextUp(tasks.filter((t) => t.status !== "done")), ...tasks.filter((t) => t.status === "done")];
  const counts = [
    [project.stars, "stars"],
    [project.forks, "forks"],
    [project.issues, "open issues"],
  ].filter(([n]) => Number(n) > 0);
  const stack = Array.from(new Set([...(project.tech_stack || []), ...(project.tags || [])]));

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="lg"
      title={project.title}
      description={[hasGithub && repoPath, `updated ${relativeTime(project.updated_at)}`, ...counts.map(([n, w]) => `${Number(n).toLocaleString()} ${w}`)]
        .filter(Boolean)
        .join(", ")}
      footer={
        <>
          {onDelete && (
            <button type="button" className="btn btn-ghost sm:mr-auto" onClick={() => onDelete(project.id)}>
              <Trash2 /> Delete
            </button>
          )}
          {onEdit && (
            <button type="button" className="btn btn-secondary" onClick={() => onEdit(project)}>
              <Edit3 /> Edit
            </button>
          )}
          {project.demo_url && (
            <a href={project.demo_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
              Open live site
            </a>
          )}
        </>
      }
    >
      <div className="segmented mb-6 w-full" role="tablist" aria-label="Project sections">
        <button type="button" role="tab" aria-selected={tab === "overview"} onClick={() => setTab("overview")}>
          Overview
        </button>
        <button type="button" role="tab" aria-selected={tab === "tools"} onClick={() => setTab("tools")}>
          Dev tools
        </button>
      </div>

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid items-start gap-6 md:grid-cols-2">
            {project.featured_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={project.featured_image} alt="" className="cut aspect-video w-full object-cover" />
            ) : (
              <div className="group">
                <ProjectChip project={project} tasks={tasks} />
              </div>
            )}
            <div>
              <p className="whitespace-pre-line text-[17px] text-ink">{project.description || "No description yet."}</p>
              {stack.length > 0 && <p className="mt-3 text-ink-2">Built with {stack.join(", ")}.</p>}
              {hasGithub && (
                <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary mt-5">
                  <Github /> Repository
                </a>
              )}
            </div>
          </div>
          <div>
            <h3 className="font-trace text-[19px] text-ink">Tasks</h3>
            {list.length === 0 ? (
              <p className="mt-1.5 text-ink-2">
                No tasks yet. Pick this project when you add one on the{" "}
                <Link href="/tasks" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold">
                  task board
                </Link>
                .
              </p>
            ) : (
              <ul className="mt-2 border-t border-line">
                {list.map((t) => {
                  const done = t.status === "done";
                  const late = isOverdue(t);
                  return (
                    <li key={t.id} className="flex items-center border-b border-line">
                      <button
                        type="button"
                        onClick={() => void move(t, done ? "todo" : "done")}
                        aria-pressed={done}
                        aria-label={`“${t.title}” done`}
                        className="-ml-3 grid h-12 w-11 shrink-0 place-items-center"
                      >
                        <span className="pad" data-filled={done} data-tone={late ? "signal" : undefined} />
                      </button>
                      <span className={`min-w-0 flex-1 truncate ${done ? "text-ink-3 line-through" : "text-ink"}`}>{t.title}</span>
                      <span className={`shrink-0 pl-3 text-[15px] ${late ? "font-semibold text-signal" : "text-ink-2"}`}>{done ? "Done" : dueText(t)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {project.readme && (
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap border-l-2 border-gold-deep pl-4 text-[14.5px] leading-relaxed text-ink-2">{project.readme}</pre>
          )}
        </div>
      ) : hasGithub ? (
        <div className="space-y-5">
          <ul className="border-t border-line">
            {[
              { href: `https://github.dev/${repoPath}`, label: "github.dev", sub: "Edit it in VS Code in the browser" },
              { href: `https://githubbox.com/${repoPath}`, label: "CodeSandbox", sub: "Run it in a sandbox" },
              { href: `https://gitingest.com/${repoPath}`, label: "GitIngest", sub: "Turn it into one text file for an LLM" },
              { href: `https://gitmcp.io/${repoPath}`, label: "GitMCP", sub: "Open the repo as an MCP server" },
            ].map((l) => (
              <li key={l.href} className="border-b border-line">
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="group flex min-h-14 items-center gap-4 py-2 text-ink">
                  <span className="min-w-0 flex-1 sm:flex sm:gap-4">
                    <span className="block font-semibold underline-offset-4 group-hover:underline sm:w-36">{l.label}</span>
                    <span className="block text-ink-2">{l.sub}</span>
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-ink-3" />
                </a>
              </li>
            ))}
          </ul>
          <CopyField label="MCP server URL (paste into Claude, Cursor or any MCP client)" value={`https://gitmcp.io/${repoPath}`} />
          <CopyField label="Clone" value={`git clone ${githubUrl.replace(/\/$/, "")}.git`} />
        </div>
      ) : (
        <p className="footprint p-6 text-center text-ink-2">
          Add a GitHub URL to this project to unlock the editor, sandbox and MCP links.
        </p>
      )}
    </Dialog>
  );
};
