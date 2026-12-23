"use client";

/**
 * SIGN UP: name, email, password (with a strength meter). On success the
 * form is replaced by a "check your inbox" state instead of a timed redirect.
 * Beside the form your profile card fills in as you type.
 */

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BoardCard } from "../components/ui/BoardCard";
import { ProfileIcon } from "../components/ui/icons";
import AuthLayout from "../components/layout/AuthLayout";

type Errors = Partial<Record<"name" | "email" | "password" | "form", string>>;

const strength = (p: string) => {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^a-zA-Z\d]/.test(p)) s++;
  return s; // 0..4
};
const STRENGTH_LABEL = ["Too short", "Weak", "Okay", "Good", "Strong"];

export default function SignupPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const score = strength(form.password);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSignup = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Errors = {};
    if (!form.name.trim()) e.name = "What should we call you?";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = "Enter a valid email.";
    if (form.password.length < 8) e.password = "Use at least 8 characters.";
    setErrors(e);
    if (Object.keys(e).length) return;

    setLoading(true);
    try {
      const { error } = await createClient().auth.signUp({
        email: form.email,
        password: form.password,
        options: { data: { name: form.name.trim() }, emailRedirectTo: `${window.location.origin}/login` },
      });
      if (error) throw error;
      setSentTo(form.email);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign up failed.";
      setErrors(/registered|exists/i.test(msg) ? { email: "That email already has an account. Sign in instead." } : { form: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Get your own board"
      picture={
        <BoardCard
          name={form.name.trim() || "Your name"}
          handle={form.name.trim().toLowerCase().replace(/\s+/g, "") || "you"}
          skills={["Projects", "Tasks", "Files", "Calendar"]}
          photo={
            <span className="grid h-full w-full place-items-center">
              {form.name.trim() ? form.name.trim()[0].toUpperCase() : <ProfileIcon width="55%" height="55%" />}
            </span>
          }
        />
      }
    >
      {sentTo ? (
        <div className="plate p-6" role="status">
          <h2 className="font-trace text-[23px] leading-tight">Check your inbox</h2>
          <p className="mt-2 break-words text-plate-ink-2">
            We sent a link to <span className="font-semibold text-plate-ink">{sentTo}</span>. Open it, then sign in.
          </p>
          <Link href="/login" className="btn btn-primary btn-lg mt-6 w-full">
            Go to sign in
          </Link>
        </div>
      ) : (
        <>
          <p className="text-ink-2">
            Already have one?{" "}
            <Link href="/login" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold">
              Sign in
            </Link>
          </p>

          <form onSubmit={handleSignup} className="mt-6 space-y-4" noValidate>
            {(["name", "email"] as const).map((k) => (
              <div key={k}>
                <label htmlFor={k} className="field-label">
                  {k === "name" ? "Name" : "Email"}
                </label>
                <input
                  id={k}
                  type={k === "email" ? "email" : "text"}
                  autoComplete={k === "email" ? "email" : "name"}
                  value={form[k]}
                  onChange={set(k)}
                  placeholder={k === "email" ? "you@studio.dev" : "Ada Lovelace"}
                  disabled={loading}
                  aria-invalid={!!errors[k]}
                  aria-describedby={errors[k] ? `${k}-err` : undefined}
                  className="field"
                />
                {errors[k] && (
                  <p id={`${k}-err`} className="mt-1.5 text-[15px] text-signal">
                    {errors[k]}
                  </p>
                )}
              </div>
            ))}

            <div>
              <label htmlFor="password" className="field-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={set("password")}
                  disabled={loading}
                  aria-invalid={!!errors.password}
                  aria-describedby="password-hint"
                  className="field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="btn btn-ghost btn-icon btn-sm absolute right-1 top-1/2 -translate-y-1/2"
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-3" id="password-hint">
                <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 transition-colors ${
                        i < score ? (score <= 1 ? "bg-signal" : "bg-gold") : "bg-surface-3"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-right text-[15px] text-ink-2">
                  {form.password ? STRENGTH_LABEL[score] : "8 characters or more"}
                </span>
              </div>
              {errors.password && <p className="mt-1.5 text-[15px] text-signal">{errors.password}</p>}
            </div>

            {errors.form && <p className="rounded-[var(--radius-sm)] border border-signal/30 bg-signal-soft p-3 text-ink">{errors.form}</p>}

            <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
              {loading && <Loader2 className="animate-spin" />}
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
