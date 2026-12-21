"use client";

/**
 * ONBOARDING 1/3 — what NexusHub is, shown with the product itself
 * (a live agent run preview), not a mood picture.
 */

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import AgentDemo from "../agent/AgentDemo";
import GuestButton from "../ui/GuestButton";
import { EASE_OUT } from "../ui/kit";

interface OnboardingWelcomeProps {
  onNext: () => void;
  onSkip: () => void;
}

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: EASE_OUT, delay },
});

export default function OnboardingWelcome({ onNext }: OnboardingWelcomeProps) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
      <div className="max-w-xl">
        <motion.p className="eyebrow mb-5 flex items-center gap-2" {...rise(0)}>
          <span className="relative flex h-2 w-2">
            <span className="ping-soft absolute inset-0 rounded-full bg-signal" />
            <span className="relative h-2 w-2 rounded-full bg-signal" />
          </span>
          Developer workspace · v2
        </motion.p>

        <motion.h1 className="display text-ink" {...rise(0.06)}>
          Projects, tasks and files in one place.{" "}
          <span className="text-signal">With agents that do the busywork.</span>
        </motion.h1>

        <motion.p className="mt-5 max-w-[54ch] text-base leading-relaxed text-ink-2 sm:text-[17px]" {...rise(0.12)}>
          NexusHub keeps your portfolio projects, task board and uploads together. Four built-in agents triage the
          board, audit your repos and plan your week, and none of them change a thing until you say yes.
        </motion.p>

        <motion.dl className="mt-7 flex flex-wrap gap-x-8 gap-y-3 font-mono text-sm" {...rise(0.18)}>
          {[
            ["4", "agents"],
            ["7", "modules on a 3D board"],
            ["⌘K", "to do anything"],
          ].map(([v, l]) => (
            <div key={l} className="flex items-baseline gap-2">
              <dt className="text-xl text-ink">{v}</dt>
              <dd className="text-ink-3">{l}</dd>
            </div>
          ))}
        </motion.dl>

        <motion.div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center" {...rise(0.24)}>
          <button type="button" onClick={onNext} className="btn btn-primary btn-lg group">
            Take the tour <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
          </button>
          <GuestButton className="btn btn-secondary btn-lg" />
        </motion.div>
        <motion.p className="mt-5 text-sm text-ink-3" {...rise(0.3)}>
          Have an account?{" "}
          <Link href="/login" className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-signal">
            Sign in
          </Link>
        </motion.p>
      </div>

      <motion.div
        className="mx-auto w-full max-w-[520px] lg:mx-0 lg:justify-self-end"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.2 }}
      >
        <AgentDemo />
      </motion.div>
    </div>
  );
}
