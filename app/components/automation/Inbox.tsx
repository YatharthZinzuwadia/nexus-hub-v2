"use client";

/** The bell and what is behind it: everything automations told you. */

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { clearNotifications, markAllRead } from "@/lib/api/automations";
import { useNotifications } from "@/lib/automation/hooks";
import type { Notification } from "@/lib/automation/types";
import { useAuthStore } from "@/lib/store/auth-store";
import { InboxIcon } from "../ui/icons";
import { Dialog, EmptyState, relativeTime } from "../ui/kit";

export function InboxButton({ className, iconClassName, children }: { className: string; iconClassName?: string; children?: ReactNode }) {
  const { unread } = useNotifications();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label={unread ? `Inbox, ${unread} new` : "Inbox"}>
        <span className={iconClassName}>
          <span className="relative">
            <InboxIcon width={21} height={21} />
            {unread > 0 && (
              <span className="absolute -right-2.5 -top-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-signal-fill px-1 text-[11.5px] font-semibold leading-none text-signal-ink" aria-hidden>
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </span>
        </span>
        {children}
      </button>
      <InboxDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function InboxDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const uid = useAuthStore((s) => s.user?.id);
  const { notes, unread } = useNotifications();
  const qc = useQueryClient();
  const router = useRouter();

  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  /** Closing counts as having read it, so new ones stay marked while you look. */
  const close = () => {
    onClose();
    if (uid && unread) void markAllRead(uid).then(refresh, () => undefined);
  };
  const clear = async () => {
    if (!uid) return;
    try {
      await clearNotifications(uid);
      await refresh();
    } catch {
      toast.error("Couldn't clear the inbox. Try again.");
    }
  };
  const follow = (note: Notification) => {
    close();
    if (note.href) router.push(note.href);
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Inbox"
      footer={
        notes.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => void clear()}>
            Clear all
          </button>
        )
      }
    >
      {notes.length === 0 ? (
        <EmptyState icon={InboxIcon} title="Nothing new" body="When an automation has a message for you, or needs your OK, it shows up here." />
      ) : (
        <ul className="-my-2">
          {notes.map((n) => (
            <li key={n.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => follow(n)} className="flex w-full items-start gap-3.5 py-3 text-left -outline-offset-2">
                <span className="pad mt-1" data-filled={!n.read_at} data-tone={n.kind === "problem" ? "signal" : n.read_at ? "dim" : undefined} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold text-ink">
                    {n.title}
                    {!n.read_at && <span className="sr-only"> (new)</span>}
                  </span>
                  <span className="block break-words text-ink-2">{n.body}</span>
                </span>
                <span className="shrink-0 text-[15px] text-ink-3">{relativeTime(n.created_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
