"use client";

/**
 * PROFILE — one identity card and the numbers behind it. Viewing and editing
 * share one layout: "Edit profile" swaps the text for fields in place, so
 * nothing jumps and the person never loses where they were.
 */

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Camera,
  CheckSquare,
  FolderKanban,
  Github,
  HardDrive,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Twitter,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/lib/store/auth-store";
import { getProfile, updateProfile, uploadAvatar } from "@/lib/api/profile";
import { getProfileStats, getRecentActivity } from "@/lib/api/profile-stats";
import type { Profile } from "@/lib/types/database";
import { EmptyState, PageHeader, StatTile, enter } from "../ui/kit";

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

  const loading = profileQuery.isLoading;
  const completion =
    stats && stats.totalTasks > 0 ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0;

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
        <PageHeader eyebrow="07 · Profile" title="Profile" />
        <EmptyState
          icon={Activity}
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

  return (
    <div className="page">
      <PageHeader
        eyebrow="07 · Profile"
        title={editing ? "Edit profile" : "Profile"}
        description={
          editing
            ? "Changes show on your workspace as soon as you save."
            : "How you appear across the workspace, and what you've shipped."
        }
        actions={headerActions}
      />

      {isGuest && (
        <motion.div
          {...enter(0.04)}
          className="panel mb-6 flex flex-col gap-3 border-signal/30 bg-signal-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
            <p className="text-sm text-ink-2">
              <span className="font-medium text-ink">You&apos;re exploring as a guest.</span> This sample
              workspace is temporary. Create an account to keep a workspace of your own.
            </p>
          </div>
          <Link href="/signup" className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
            Create account
          </Link>
        </motion.div>
      )}

      <form
        id="profile-form"
        onSubmit={save}
        className="grid gap-5 lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] lg:items-start xl:gap-6"
      >
        {/* ------------------------------------------------------------ */}
        {/* Identity card                                                 */}
        {/* ------------------------------------------------------------ */}
        <motion.section
          {...enter(0.06)}
          aria-label="Identity"
          className="panel overflow-hidden lg:sticky lg:top-6"
        >
          <div className="dot-field h-20 border-b border-line" aria-hidden />
          <div className="-mt-12 px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="relative h-24 w-24">
              <div className="grid h-full w-full place-items-center overflow-hidden rounded-[var(--radius-lg)] border border-line-strong bg-surface-2 font-mono text-2xl text-ink shadow-[0_0_0_4px_var(--color-surface)]">
                {loading ? (
                  <div className="skeleton h-full w-full" />
                ) : profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span aria-hidden>{initials(draft.name || profile?.name || "")}</span>
                )}
                {uploading && (
                  <div className="absolute inset-0 grid place-items-center rounded-[var(--radius-lg)] bg-black/55">
                    <Loader2 className="h-5 w-5 animate-spin text-white" aria-hidden />
                  </div>
                )}
              </div>
              {!isGuest && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={onAvatar}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading || loading}
                    className="btn btn-secondary btn-icon btn-sm absolute -bottom-2 -right-2 rounded-full"
                    aria-label="Change profile photo"
                  >
                    <Camera className="h-4 w-4" aria-hidden />
                  </button>
                </>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {loading ? (
                <>
                  <div className="skeleton h-6 w-40" />
                  <div className="skeleton h-4 w-28" />
                </>
              ) : editing ? (
                <>
                  <Field label="Display name" id="pf-name">
                    <input
                      id="pf-name"
                      className="field"
                      value={draft.name}
                      onChange={(e) => set("name", e.target.value)}
                      autoComplete="name"
                      data-autofocus
                      required
                    />
                  </Field>
                  <Field label="Handle" id="pf-handle">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-ink-3">
                        @
                      </span>
                      <input
                        id="pf-handle"
                        className="field pl-7"
                        value={draft.handle.replace(/^@/, "")}
                        onChange={(e) => set("handle", e.target.value.replace(/\s/g, ""))}
                        autoComplete="username"
                        spellCheck={false}
                      />
                    </div>
                  </Field>
                  <Field label="Role" id="pf-role">
                    <input
                      id="pf-role"
                      className="field"
                      value={draft.role}
                      onChange={(e) => set("role", e.target.value)}
                      placeholder="Full-stack developer"
                      autoComplete="organization-title"
                    />
                  </Field>
                </>
              ) : (
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-ink [text-wrap:balance]">
                    {profile?.name || "Unnamed developer"}
                  </h2>
                  <p className="mt-1 font-mono text-sm text-ink-3">
                    {profile?.handle ? `@${profile.handle.replace(/^@/, "")}` : "no handle yet"}
                  </p>
                  {profile?.role && <p className="mt-3 text-sm text-ink-2">{profile.role}</p>}
                </div>
              )}
            </div>

            <div className="mt-5 space-y-2 border-t border-line pt-5">
              {editing ? (
                <>
                  <Field label="Location" id="pf-location">
                    <input
                      id="pf-location"
                      className="field"
                      value={draft.location}
                      onChange={(e) => set("location", e.target.value)}
                      placeholder="City, country"
                      autoComplete="address-level2"
                    />
                  </Field>
                  <Field label="Public email" id="pf-email">
                    <input
                      id="pf-email"
                      type="email"
                      className="field"
                      value={draft.email}
                      onChange={(e) => set("email", e.target.value)}
                      autoComplete="email"
                      inputMode="email"
                    />
                  </Field>
                </>
              ) : (
                <>
                  <MetaRow icon={MapPin} value={profile?.location} empty="Location not set" />
                  <MetaRow
                    icon={Mail}
                    value={profile?.email}
                    empty="Email not shown"
                    href={profile?.email ? `mailto:${profile.email}` : undefined}
                  />
                </>
              )}
            </div>

            <div className="mt-5 border-t border-line pt-5">
              <p className="eyebrow mb-3">Links</p>
              {editing ? (
                <div className="space-y-3">
                  {socials.map((s) => (
                    <Field key={s.key} label={s.label} id={`pf-${s.key}`}>
                      <div className="relative">
                        <s.icon
                          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3"
                          aria-hidden
                        />
                        <input
                          id={`pf-${s.key}`}
                          className="field pl-9"
                          value={draft[s.key]}
                          onChange={(e) => set(s.key, e.target.value)}
                          placeholder={s.placeholder}
                          inputMode="url"
                          spellCheck={false}
                          autoCapitalize="off"
                        />
                      </div>
                    </Field>
                  ))}
                </div>
              ) : (
                <ul className="space-y-1">
                  {socials.map((s) => {
                    const url = profile?.[s.key];
                    return (
                      <li key={s.key}>
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="-mx-2 flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)] px-2 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                          >
                            <s.icon className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
                            <span className="truncate">{prettyUrl(url)}</span>
                          </a>
                        ) : (
                          <div className="flex min-h-11 items-center gap-3 text-sm text-ink-3">
                            <s.icon className="h-4 w-4 shrink-0" aria-hidden />
                            <span>{s.label} not linked</span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </motion.section>

        {/* ------------------------------------------------------------ */}
        {/* Right column                                                  */}
        {/* ------------------------------------------------------------ */}
        <div className="min-w-0 space-y-5 xl:space-y-6">
          <motion.div {...enter(0.1)} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Projects"
              icon={FolderKanban}
              value={stats?.totalProjects ?? 0}
              hint={stats ? `${stats.activeProjects} live` : undefined}
              loading={statsQuery.isLoading}
            />
            <StatTile
              label="Tasks done"
              icon={CheckSquare}
              value={stats?.completedTasks ?? 0}
              hint={stats ? `of ${stats.totalTasks}` : undefined}
              loading={statsQuery.isLoading}
            />
            <StatTile
              label="Completion"
              icon={Activity}
              value={`${completion}%`}
              accent
              loading={statsQuery.isLoading}
            />
            <StatTile
              label="Files"
              icon={HardDrive}
              value={stats?.totalFiles ?? 0}
              loading={statsQuery.isLoading}
            />
          </motion.div>

          <motion.section {...enter(0.14)} className="panel p-5 sm:p-6" aria-labelledby="pf-about">
            <h2 id="pf-about" className="eyebrow mb-3">
              About
            </h2>
            {loading ? (
              <div className="space-y-2">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-4/5" />
              </div>
            ) : editing ? (
              <>
                <label htmlFor="pf-bio" className="sr-only">
                  Bio
                </label>
                <textarea
                  id="pf-bio"
                  className="field min-h-[120px]"
                  value={draft.bio}
                  onChange={(e) => set("bio", e.target.value.slice(0, 280))}
                  placeholder="What you build, what you're learning, what you'd like to be asked about."
                />
                <p className="mt-1.5 text-right font-mono text-xs text-ink-3">{draft.bio.length}/280</p>
              </>
            ) : profile?.bio ? (
              <p className="max-w-[68ch] text-[15px] leading-relaxed text-ink-2 [text-wrap:pretty]">
                {profile.bio}
              </p>
            ) : (
              <p className="text-sm text-ink-3">
                No bio yet.{" "}
                <button type="button" className="text-signal underline-offset-4 hover:underline" onClick={() => setEditing(true)}>
                  Write one
                </button>
              </p>
            )}
          </motion.section>

          <motion.section {...enter(0.18)} className="panel p-5 sm:p-6" aria-labelledby="pf-skills">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="pf-skills" className="eyebrow">
                Stack
              </h2>
              <span className="font-mono text-xs text-ink-3">{draft.skills.length}</span>
            </div>
            {loading ? (
              <div className="flex flex-wrap gap-2">
                {[64, 88, 52, 72].map((w) => (
                  <div key={w} className="skeleton h-7" style={{ width: w }} />
                ))}
              </div>
            ) : (
              <>
                {draft.skills.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {draft.skills.map((skill) => (
                      <li key={skill} className="chip gap-1.5 pr-1.5">
                        <span>{skill}</span>
                        {editing && (
                          <button
                            type="button"
                            onClick={() => set("skills", draft.skills.filter((s) => s !== skill))}
                            className="-my-1 grid h-6 w-6 place-items-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
                            aria-label={`Remove ${skill}`}
                          >
                            <X className="h-3 w-3" aria-hidden />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  !editing && <p className="text-sm text-ink-3">Add the languages and tools you work with.</p>
                )}
                {editing && (
                  <div className="mt-3 flex gap-2">
                    <label htmlFor="pf-skill" className="sr-only">
                      Add a skill
                    </label>
                    <input
                      id="pf-skill"
                      className="field"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          addSkill();
                        }
                      }}
                      placeholder="TypeScript, Postgres, Three.js…"
                    />
                    <button type="button" className="btn btn-secondary shrink-0" onClick={addSkill}>
                      <Plus className="h-4 w-4" aria-hidden />
                      Add
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.section>

          <motion.section {...enter(0.22)} className="panel p-5 sm:p-6" aria-labelledby="pf-activity">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="pf-activity" className="eyebrow">
                Recent activity
              </h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("dashboard")}>
                Dashboard
              </button>
            </div>
            {activityQuery.isLoading ? (
              <div className="space-y-3 pt-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skeleton h-10 w-full" />
                ))}
              </div>
            ) : activityQuery.data && activityQuery.data.length > 0 ? (
              <ol className="divide-y divide-line">
                {activityQuery.data.map((a, i) => (
                  <li key={i} className="flex items-center gap-3 py-3">
                    <span className="status-dot shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink">
                        {a.action} <span className="text-ink-2">· {a.repo}</span>
                      </p>
                    </div>
                    <time className="shrink-0 font-mono text-xs text-ink-3">{a.time}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-3 text-sm text-ink-3">
                Nothing logged yet. Create a project or finish a task and it shows up here.
              </p>
            )}
          </motion.section>
        </div>
      </form>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
    </div>
  );
}

function MetaRow({
  icon: Icon,
  value,
  empty,
  href,
}: {
  icon: typeof MapPin;
  value: string | null | undefined;
  empty: string;
  href?: string;
}) {
  const content = (
    <>
      <Icon className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
      <span className={`truncate ${value ? "text-ink-2" : "text-ink-3"}`}>{value || empty}</span>
    </>
  );
  return href ? (
    <a
      href={href}
      className="-mx-2 flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)] px-2 text-sm transition-colors hover:bg-surface-2"
    >
      {content}
    </a>
  ) : (
    <div className="flex min-h-11 items-center gap-3 text-sm">{content}</div>
  );
}
