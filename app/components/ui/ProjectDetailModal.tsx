"use client";

/**
 * Project details: overview (stack, stats, links) and developer tools that
 * work off the GitHub URL (github.dev, CodeSandbox, GitIngest, GitMCP).
 */

import { useState } from "react";
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  GitBranch,
  Github,
  Bug,
  Eye,
  Play,
  Star,
  Trash2,
} from "lucide-react";
import type { Project } from "@/lib/types/database";
import { Dialog, relativeTime } from "./kit";
import { ProjectCover } from "./ProjectCover";

interface ProjectDetailModalProps {
  project: Project;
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
      <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-line bg-surface-2 py-1 pl-3 pr-1">
        <code className="min-w-0 flex-1 truncate text-[13px] text-ink">{value}</code>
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
          {copied ? <Check className="text-[var(--success)]" /> : <Copy />}
        </button>
      </div>
    </div>
  );
}

export const ProjectDetailModal = ({ project, isOpen, onClose, onEdit, onDelete }: ProjectDetailModalProps) => {
  const [tab, setTab] = useState<"overview" | "tools">("overview");
  const githubUrl = project.github_url || "";
  const hasGithub = githubUrl.includes("github.com");
  const repoPath = githubUrl.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
  const stack = Array.from(new Set([...(project.tech_stack || []), ...(project.tags || [])]));

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="lg"
      title={project.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <span className="chip capitalize">{project.status}</span>
          {hasGithub && (
            <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-3">
              <Github className="h-3 w-3" /> {repoPath}
            </span>
          )}
          <span className="font-mono text-xs text-ink-3">updated {relativeTime(project.updated_at)}</span>
        </span>
      }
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
              <Play /> Live demo
            </a>
          )}
        </>
      }
    >
      <div className="-mx-5 -mt-5 mb-5 h-36 border-b border-line sm:-mx-6 sm:h-44">
        <ProjectCover project={project} large />
      </div>

      <div className="segmented mb-5" role="tablist" aria-label="Project sections">
        <button type="button" role="tab" aria-selected={tab === "overview"} onClick={() => setTab("overview")}>
          Overview
        </button>
        <button type="button" role="tab" aria-selected={tab === "tools"} onClick={() => setTab("tools")}>
          Dev tools
        </button>
      </div>

      {tab === "overview" ? (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_240px]">
          <div className="min-w-0 space-y-5">
            <div>
              <p className="eyebrow mb-2">About</p>
              <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink-2">
                {project.description || "No description yet. The project audit agent will flag this."}
              </p>
              {project.readme && (
                <pre className="mt-4 max-h-64 overflow-auto whitespace-pre-wrap rounded-[var(--radius-sm)] border border-line bg-surface-2 p-4 text-[12.5px] leading-relaxed text-ink-2">
                  {project.readme}
                </pre>
              )}
            </div>
            {stack.length > 0 && (
              <div>
                <p className="eyebrow mb-2">Stack</p>
                <ul className="flex flex-wrap gap-1.5">
                  {stack.map((t) => (
                    <li key={t} className="chip">
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-md)] border border-line bg-line">
              {[
                { icon: Star, label: "Stars", v: project.stars },
                { icon: GitBranch, label: "Forks", v: project.forks },
                { icon: Eye, label: "Watchers", v: project.watchers },
                { icon: Bug, label: "Issues", v: project.issues },
              ].map((s) => (
                <div key={s.label} className="bg-surface-1 p-3">
                  <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-3">
                    <s.icon className="h-3 w-3" /> {s.label}
                  </dt>
                  <dd className="mt-1.5 font-mono text-xl tabular-nums text-ink">{(s.v ?? 0).toLocaleString()}</dd>
                </div>
              ))}
            </dl>
            <div className="space-y-2">
              {hasGithub && (
                <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full justify-between">
                  <span className="flex items-center gap-2">
                    <Github /> Repository
                  </span>
                  <ExternalLink className="opacity-60" />
                </a>
              )}
              {project.demo_url && (
                <a href={project.demo_url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full justify-between">
                  <span className="flex items-center gap-2">
                    <Play /> Live demo
                  </span>
                  <ExternalLink className="opacity-60" />
                </a>
              )}
            </div>
          </aside>
        </div>
      ) : hasGithub ? (
        <div className="space-y-5">
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { href: `https://github.dev/${repoPath}`, label: "Open in github.dev", sub: "VS Code in the browser" },
              { href: `https://githubbox.com/${repoPath}`, label: "Open in CodeSandbox", sub: "Run it in a sandbox" },
              { href: `https://gitingest.com/${repoPath}`, label: "Digest with GitIngest", sub: "One text file for an LLM" },
              { href: `https://gitmcp.io/${repoPath}`, label: "Browse on GitMCP", sub: "Repo as an MCP server" },
            ].map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="card-link panel spot flex items-center gap-3 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{l.label}</span>
                  <span className="block text-xs text-ink-3">{l.sub}</span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0 text-ink-3" />
              </a>
            ))}
          </div>
          <CopyField label="MCP server URL (paste into Claude, Cursor or any MCP client)" value={`https://gitmcp.io/${repoPath}`} />
          <CopyField label="Clone" value={`git clone ${githubUrl.replace(/\/$/, "")}.git`} />
        </div>
      ) : (
        <p className="rounded-[var(--radius-sm)] border border-dashed border-line p-6 text-center text-sm text-ink-3">
          Add a GitHub URL to this project to unlock the editor, sandbox and MCP links.
        </p>
      )}
    </Dialog>
  );
};
