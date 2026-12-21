"use client";

/**
 * Create / edit a task. Bottom sheet on phones, centred dialog elsewhere
 * (via the shared Dialog). Adds a due date, which the agents rely on.
 */

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types/database";
import { Dialog } from "./kit";

export interface TaskFormData {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[];
  due_date: string | null;
}

interface TaskModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (taskData: TaskFormData) => Promise<void>;
  mode: "create" | "edit";
  /** Column the "+" was pressed in */
  defaultStatus?: TaskStatus;
}

const STATUSES: { v: TaskStatus; l: string }[] = [
  { v: "todo", l: "To do" },
  { v: "in-progress", l: "In progress" },
  { v: "review", l: "Review" },
  { v: "done", l: "Done" },
];
const PRIORITIES: TaskPriority[] = ["low", "medium", "high", "urgent"];

export const TaskModal = ({ task, isOpen, onClose, onSave, mode, defaultStatus = "todo" }: TaskModalProps) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [tags, setTags] = useState("");
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setTitleError("");
    if (task && mode === "edit") {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setStatus(task.status);
      setPriority(task.priority);
      setTags(task.tags.join(", "));
      setDue(task.due_date?.slice(0, 10) ?? "");
    } else {
      setTitle("");
      setDescription("");
      setStatus(defaultStatus);
      setPriority("medium");
      setTags("");
      setDue("");
    }
  }, [task, mode, isOpen, defaultStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError("Give the task a title.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        tags: tags
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean),
        due_date: due || null,
      });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title={mode === "create" ? "New task" : "Edit task"}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : mode === "create" ? "Create task" : "Save changes"}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="t-title" className="field-label">
            Title
          </label>
          <input
            id="t-title"
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="field"
            placeholder="Ship the demo video"
            aria-invalid={!!titleError}
            aria-describedby={titleError ? "t-title-err" : undefined}
          />
          {titleError && (
            <p id="t-title-err" className="mt-1.5 text-xs text-signal">
              {titleError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="t-desc" className="field-label">
            Notes
          </label>
          <textarea
            id="t-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="field min-h-[96px]"
            placeholder="Context, links, acceptance criteria…"
            rows={3}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="t-status" className="field-label">
              Status
            </label>
            <select id="t-status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} className="field">
              {STATUSES.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="t-due" className="field-label">
              Due date
            </label>
            <input id="t-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="field" />
          </div>
        </div>

        <fieldset>
          <legend className="field-label">Priority</legend>
          <div className="segmented w-full">
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={priority === p}
                onClick={() => setPriority(p)}
                className="flex-1 capitalize"
              >
                {p}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="t-tags" className="field-label">
            Tags <span className="text-ink-3">(comma separated)</span>
          </label>
          <input id="t-tags" value={tags} onChange={(e) => setTags(e.target.value)} className="field" placeholder="frontend, bug" />
        </div>
      </form>
    </Dialog>
  );
};
