"use client";

/**
 * PROFILE: your board card, and the details behind it. While you edit, the
 * card stays on screen and shows every change as you type it.
 */

import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Github, Linkedin, Loader2, Mail, Pencil, Plus, Twitter, X } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { getProfile, updateProfile, uploadAvatar } from "@/lib/api/profile";
import { getProfileStats, getRecentActivity } from "@/lib/api/profile-stats";
import type { Profile } from "@/lib/types/database";
import { BoardCard } from "../ui/BoardCard";
import { ProfileIcon } from "../ui/icons";
import { EmptyState, PageHeader } from "../ui/kit";

interface ProfileScreenProps {
  onNavigate: (screen: string) => void;
}

/** The editable part of a profile, every field a plain string for inputs. */
interface Draft {
  name: string;
  handle: string;
  role: string;
  location: string;
  email: string;
  bio: string;
  github_url: string;
  linkedin_url: string;
  twitter_url: string;
  skills: string[];
}

const toDraft = (p: Profile | undefined): Draft => ({
  name: p?.name ?? "",
  handle: p?.handle ?? "",
  role: p?.role ?? "",
  location: p?.location ?? "",
  email: p?.email ?? "",
  bio: p?.bio ?? "",
  github_url: p?.github_url ?? "",
  linkedin_url: p?.linkedin_url ?? "",
  twitter_url: p?.twitter_url ?? "",
  skills: Array.isArray(p?.skills) ? (p?.skills as string[]) : [],
});

/** Accept "github.com/me", "@me" or a full URL; store a full URL. */
function normaliseUrl(value: string, host: string) {
  const v = value.trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("@")) return `https://${host}/${v.slice(1)}`;
  if (v.includes(".")) return `https://${v}`;
  return `https://${host}/${v}`;
}

/** Show a link without its scheme so it fits on one line. */
const prettyUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

export default function ProfileScreen({ onNavigate }: ProfileScreenProps) {
  const { user } = useAuthStore();
  const uid = user?.id;
  const isGuest = Boolean(user?.is_anonymous);
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ["profile", uid],
    queryFn: () => getProfile(uid!),
    enabled: !!uid,
  });
  const statsQuery = useQuery({
    queryKey: ["profile-stats", uid],
    queryFn: () => getProfileStats(uid!),
    enabled: !!uid,
  });
  const activityQuery = useQuery({
    queryKey: ["profile-activity", uid],
    queryFn: () => getRecentActivity(uid!, 6),
    enabled: !!uid,
  });

  const profile = profileQuery.data;
  const stats = statsQuery.data;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(undefined));
  const [newSkill, setNewSkill] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Keep the draft in step with the server copy whenever we are not editing.
  useEffect(() => {
    if (!editing) setDraft(toDraft(profile));
  }, [profile, editing]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const addSkill = () => {
    const s = newSkill.trim();
    if (!s) return;
    if (!draft.skills.some((x) => x.toLowerCase() === s.toLowerCase())) {
      set("skills", [...draft.skills, s]);
    }
    setNewSkill("");
  };

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!uid) return;
    if (!draft.name.trim()) {
      toast.error("Add a display name first");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateProfile(uid, {
        name: draft.name.trim(),
        handle: draft.handle.trim().replace(/^@/, "") || null,
        role: draft.role.trim(),
        location: draft.location.trim(),
        email: draft.email.trim() || null,
        bio: draft.bio.trim(),
        github_url: normaliseUrl(draft.github_url, "github.com") || null,
        linkedin_url: normaliseUrl(draft.linkedin_url, "linkedin.com/in") || null,
        twitter_url: normaliseUrl(draft.twitter_url, "x.com") || null,
        skills: draft.skills,
      });
      queryClient.setQueryData(["profile", uid], updated);
      setEditing(false);
      toast.success("Profile saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save your profile");
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    setDraft(toDraft(profile));
    setEditing(false);
  };

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !uid) return;
    setUploading(true);
    try {
      const updated = await uploadAvatar(uid, file);
      queryClient.setQueryData(["profile", uid], updated);
      toast.success("Photo updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const loading = profileQuery.isPending;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const summary = editing
    ? "The card shows your changes as you type. They are kept when you save."
    : stats
      ? `${plural(stats.totalProjects, "project")}, ${stats.activeProjects} live. ${stats.completedTasks} of ${plural(stats.totalTasks, "task")} done.`
      : "What people see when you share your work.";

  const socials = [
    { key: "github_url" as const, label: "GitHub", icon: Github, host: "github.com", placeholder: "github.com/you" },
    { key: "linkedin_url" as const, label: "LinkedIn", icon: Linkedin, host: "linkedin.com/in", placeholder: "linkedin.com/in/you" },
    { key: "twitter_url" as const, label: "X", icon: Twitter, host: "x.com", placeholder: "@you" },
  ];

  const headerActions = editing ? (
    <>
      <button type="button" className="btn btn-secondary" onClick={cancel} disabled={saving}>
        Cancel
      </button>
      <button type="submit" form="profile-form" className="btn btn-primary" disabled={saving}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {saving ? "Saving" : "Save profile"}
      </button>
    </>
  ) : (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={() => setEditing(true)}
      disabled={loading || !!profileQuery.error}
    >
      <Pencil className="h-4 w-4" aria-hidden />
      Edit profile
    </button>
  );

  if (profileQuery.error) {
    return (
      <div className="page">
        <PageHeader title="USER_PROFILE" />
        <EmptyState
          icon={ProfileIcon}
          title="Couldn't load your profile"
          body={profileQuery.error instanceof Error ? profileQuery.error.message : undefined}
          action={
            <button className="btn btn-secondary" onClick={() => profileQuery.refetch()}>
              Try again
            </button>
          }
        />
      </div>
    );
  }

  const links = socials.filter((s) => profile?.[s.key]);
  const text = (key: "name" | "handle" | "role" | "location" | "email", label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} id={`pf-${key}`}>
      <input id={`pf-${key}`} className="field" value={draft[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </Field>
  );

  return (
    <div className="page">
      <PageHeader title="USER_PROFILE" path={summary} actions={headerActions} />

      {isGuest && (
        <div data-build className="panel mb-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[60ch] text-ink-2">
            <span className="font-semibold text-ink">You&apos;re looking around as a guest.</span> This sample workspace
            is temporary. Create an account to keep one of your own.
          </p>
          <Link href="/signup" className="btn btn-primary shrink-0 self-start sm:self-auto">
            Create account
          </Link>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start xl:gap-10">
        {/* The card */}
        <section aria-label="Your card" data-build className="lg:sticky lg:top-10">
          {loading ? (
            <div className="skeleton aspect-[640/396] w-full" />
          ) : (
            <BoardCard
              name={draft.name || "Unnamed"}
              handle={draft.handle.replace(/^@/, "")}
              role={draft.role}
              location={draft.location}
              skills={draft.skills}
              photo={
                <div className="grid h-full w-full place-items-center">
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin" aria-label="Uploading photo" />
                  ) : profile?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.avatar_url} alt={`Photo of ${draft.name}`} className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden>{initials(draft.name)}</span>
                  )}
                </div>
              }
            />
          )}
          {!isGuest && (
            <>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onAvatar} className="sr-only" tabIndex={-1} aria-hidden />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading || loading} className="btn btn-ghost mt-4">
                <Camera aria-hidden />
                {profile?.avatar_url ? "Change photo" : "Add a photo"}
              </button>
            </>
          )}
        </section>

        {/* The details, or the form that changes them */}
        {editing ? (
          <form id="profile-form" onSubmit={save} className="panel space-y-5 p-5 sm:p-7">
            <div className="grid gap-5 sm:grid-cols-2">
              {text("name", "Name", { autoComplete: "name", required: true, autoFocus: true })}
              {text("handle", "Handle", { autoComplete: "username", spellCheck: false })}
              {text("role", "Role", { autoComplete: "organization-title", placeholder: "Full-stack developer" })}
              {text("location", "Location", { autoComplete: "address-level2", placeholder: "City, country" })}
            </div>

            <Field label="About you" id="pf-bio">
              <textarea
                id="pf-bio"
                className="field min-h-[132px]"
                value={draft.bio}
                onChange={(e) => set("bio", e.target.value.slice(0, 280))}
                placeholder="What you build, what you're learning, what you'd like to be asked about."
                aria-describedby="pf-bio-left"
              />
              <p id="pf-bio-left" className="mt-1.5 text-right text-[15px] tabular-nums text-ink-3">
                {280 - draft.bio.length} left
              </p>
            </Field>

            <div>
              <label htmlFor="pf-skill" className="field-label">
                What you work with
              </label>
              <div className="flex gap-2.5">
                <input
                  id="pf-skill"
                  className="field"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter adds the skill; it must not submit the whole form
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="TypeScript"
                />
                <button type="button" className="btn btn-secondary shrink-0" onClick={addSkill}>
                  <Plus aria-hidden /> Add
                </button>
              </div>
              {draft.skills.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {draft.skills.map((skill) => (
                    <li key={skill} className="flex items-center border border-line-strong pl-3 text-ink">
                      {skill}
                      <button
                        type="button"
                        onClick={() => set("skills", draft.skills.filter((s) => s !== skill))}
                        className="grid h-11 w-10 place-items-center text-ink-3 hover:text-ink"
                        aria-label={`Remove ${skill}`}
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {text("email", "Public email", { type: "email", autoComplete: "email" })}
            {socials.map((s) => (
              <Field key={s.key} label={s.label} id={`pf-${s.key}`}>
                <input
                  id={`pf-${s.key}`}
                  className="field"
                  value={draft[s.key]}
                  onChange={(e) => set(s.key, e.target.value)}
                  placeholder={s.placeholder}
                  inputMode="url"
                  spellCheck={false}
                  autoCapitalize="off"
                />
              </Field>
            ))}
          </form>
        ) : (
          <div className="panel space-y-9 p-5 sm:p-7">
            <Part title="About" id="pf-about">
              {loading ? (
                <div className="space-y-2.5">
                  <div className="skeleton h-5 w-full" />
                  <div className="skeleton h-5 w-4/5" />
                </div>
              ) : profile?.bio ? (
                <p className="max-w-[58ch] text-[19px] leading-relaxed text-ink [text-wrap:pretty]">{profile.bio}</p>
              ) : (
                <p className="text-ink-2">Nothing here yet. A line or two on what you build is enough.</p>
              )}
            </Part>

            {(profile?.email || links.length > 0) && (
              <Part title="Find me" id="pf-links">
                <ul>
                  {profile?.email && <LinkRow icon={Mail} href={`mailto:${profile.email}`} text={profile.email} />}
                  {links.map((s) => (
                    <LinkRow key={s.key} icon={s.icon} href={profile![s.key]!} text={prettyUrl(profile![s.key]!)} external />
                  ))}
                </ul>
              </Part>
            )}

            {draft.skills.length > 0 && (
              <Part title="Works with" id="pf-skills">
                <ul className="flex flex-wrap gap-x-6 gap-y-2.5">
                  {draft.skills.map((skill) => (
                    <li key={skill} className="flex items-center gap-2.5 text-ink">
                      <span className="h-3 w-2 [background:var(--metal)]" aria-hidden />
                      {skill}
                    </li>
                  ))}
                </ul>
              </Part>
            )}

            <Part title="Lately" id="pf-activity">
              {activityQuery.isPending ? (
                <div className="space-y-3">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="skeleton h-6 w-full" />
                  ))}
                </div>
              ) : activityQuery.data?.length ? (
                <ol className="border-l-2 border-line-strong">
                  {activityQuery.data.map((a, i) => (
                    <li key={i} className="relative flex items-baseline justify-between gap-4 py-2 pl-6">
                      <span className="absolute -left-[7px] top-[15px] h-3 w-3 rounded-full border-[1.75px] border-gold bg-surface-0" aria-hidden />
                      <p className="min-w-0 truncate text-ink">
                        {a.action} <span className="text-ink-2">{a.repo}</span>
                      </p>
                      <time className="shrink-0 text-[15px] text-ink-2">{a.time}</time>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-ink-2">
                  Nothing yet. Finish a task and it shows up here.{" "}
                  <button type="button" className="text-signal underline underline-offset-4" onClick={() => onNavigate("tasks")}>
                    Go to tasks
                  </button>
                </p>
              )}
            </Part>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
    </div>
  );
}

/** A titled part of the page. No box: the title and the space do the work. */
function Part({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-build>
      <h2 id={id} className="mb-3 head text-[19px] leading-tight text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

function LinkRow({ icon: Icon, href, text, external }: { icon: typeof Mail; href: string; text: string; external?: boolean }) {
  return (
    <li>
      <a href={href} {...(external && { target: "_blank", rel: "noreferrer" })} className="flex min-h-11 w-fit max-w-full items-center gap-3 text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-signal">
        <Icon className="h-[19px] w-[19px] shrink-0 text-ink-3" aria-hidden />
        <span className="truncate">{text}</span>
      </a>
    </li>
  );
}
