"use client";

/**
 * SIGN IN — Supabase email + password. Errors sit under the field they belong
 * to; the session lands in cookies and middleware lets /dashboard through.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import AuthLayout from "../components/layout/AuthLayout";

type Errors = Partial<Record<"email" | "password" | "form", string>>;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  const validate = (): Errors => {
    const e: Errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = "Enter the email you signed up with.";
    if (!password) e.password = "Enter your password.";
    return e;
  };

  const handleLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Welcome back.");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed.";
      setErrors(/invalid/i.test(msg) ? { password: "That email and password don't match." } : { form: msg });
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setErrors({ email: "Type your email first, then ask for a reset link." });
      return;
    }
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) toast.error(error.message);
    else toast.success(`Reset link sent to ${email}.`);
  };

  return (
    <AuthLayout
      eyebrow="Sign in"
      title={
        <>
          Back to your <span className="text-signal">workspace</span>.
        </>
      }
      lede="Your board, projects and agent runs are where you left them."
      points={[
        "Agents that triage, plan and audit on your own data",
        "A 3D system map of every module",
        "⌘K to add a task from anywhere",
      ]}
    >
      <h2 className="text-xl font-semibold text-ink">Sign in</h2>
      <p className="mt-1 text-sm text-ink-2">
        New here?{" "}
        <Link href="/signup" className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-signal">
          Create an account
        </Link>
      </p>

      <form onSubmit={handleLogin} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="field-label">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@studio.dev"
            disabled={loading}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-err" : undefined}
            className="field"
          />
          {errors.email && (
            <p id="email-err" className="mt-1.5 text-xs text-signal">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <button type="button" onClick={handleReset} className="mb-1.5 text-xs text-ink-3 hover:text-ink">
              Forgot it?
            </button>
          </div>
          <div className="relative">
            <input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-err" : undefined}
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
          {errors.password && (
            <p id="password-err" className="mt-1.5 text-xs text-signal">
              {errors.password}
            </p>
          )}
        </div>

        {errors.form && <p className="rounded-[var(--radius-sm)] border border-signal/30 bg-signal-soft p-3 text-sm text-ink">{errors.form}</p>}

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg group w-full">
          {loading ? <Loader2 className="animate-spin" /> : null}
          {loading ? "Signing in…" : "Sign in"}
          {!loading && <ArrowRight className="transition-transform group-hover:translate-x-0.5" />}
        </button>
      </form>
    </AuthLayout>
  );
}
