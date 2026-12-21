"use client";

/**
 * ONBOARDING 3/3 — three honest ways in: try it as a guest, make an account,
 * or sign in.
 */

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, KeyRound, UserPlus, UserRound } from "lucide-react";
import GuestButton from "../ui/GuestButton";
import { EASE_OUT } from "../ui/kit";

interface OnboardingCTAProps {
  onSignIn: () => void;
  onSignUp?: () => void;
}

export default function OnboardingCTA({ onSignIn, onSignUp }: OnboardingCTAProps) {
  const card = (delay: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, ease: EASE_OUT, delay },
  });

  return (
    <div className="mx-auto max-w-4xl">
      <motion.div
        className="mb-8 text-center sm:mb-12"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        <p className="eyebrow mb-4">03 · Get in</p>
        <h1 className="display text-ink">Pick how you want to look around.</h1>
        <p className="mx-auto mt-4 max-w-[52ch] text-base text-ink-2">
          A guest sandbox comes with sample projects and a few overdue tasks, so the agents have something to find.
        </p>
      </motion.div>

      <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
        <motion.section className="panel-raised relative flex flex-col p-6 md:col-span-1 md:row-span-1" {...card(0.08)} aria-labelledby="guest-t">
          <span className="chip mb-5 self-start border-signal/30 bg-signal-soft text-signal">Fastest</span>
          <UserRound className="mb-3 h-6 w-6 text-signal" strokeWidth={1.5} />
          <h2 id="guest-t" className="text-lg font-semibold text-ink">Explore as guest</h2>
          <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink-2">
            No email. A private sandbox for this browser, ready in a few seconds.
          </p>
          <GuestButton className="btn btn-primary btn-lg mt-6 w-full" label="Start the sandbox" />
        </motion.section>

        <motion.section className="panel flex flex-col p-6" {...card(0.13)} aria-labelledby="new-t">
          <UserPlus className="mb-3 mt-11 h-6 w-6 text-ink-2" strokeWidth={1.5} />
          <h2 id="new-t" className="text-lg font-semibold text-ink">Create an account</h2>
          <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink-2">
            Keep your projects, tasks and files. Email and password, confirmed by email.
          </p>
          <button type="button" onClick={() => (onSignUp ? onSignUp() : onSignIn())} className="btn btn-secondary btn-lg mt-6 w-full">
            Create account <ArrowRight />
          </button>
        </motion.section>

        <motion.section className="panel flex flex-col p-6" {...card(0.17)} aria-labelledby="in-t">
          <KeyRound className="mb-3 mt-11 h-6 w-6 text-ink-2" strokeWidth={1.5} />
          <h2 id="in-t" className="text-lg font-semibold text-ink">Sign in</h2>
          <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink-2">Back again? Your workspace is where you left it.</p>
          <button type="button" onClick={onSignIn} className="btn btn-secondary btn-lg mt-6 w-full">
            Sign in <ArrowRight />
          </button>
        </motion.section>
      </div>

      <div className="mt-8 flex justify-center sm:justify-start">
        <Link href="/onboarding/features" className="btn btn-ghost">
          <ArrowLeft /> Back
        </Link>
      </div>
    </div>
  );
}
