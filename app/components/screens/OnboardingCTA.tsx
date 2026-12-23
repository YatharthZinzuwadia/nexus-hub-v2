"use client";

/** ONBOARDING 3 of 3: the ways in, the quickest one on the red plate. */

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import GuestButton from "../ui/GuestButton";
import { TraceText } from "../ui/TraceText";

interface OnboardingCTAProps {
  onSignIn: () => void;
  onSignUp: () => void;
}

export default function OnboardingCTA({ onSignIn, onSignUp }: OnboardingCTAProps) {
  return (
    <>
      <h1 className="display text-ink">
        <TraceText draw>Plug yourself in</TraceText>
      </h1>
      <section aria-labelledby="guest" className="plate mt-7 p-6 sm:p-7">
        <h2 id="guest" className="font-trace text-[23px] leading-tight">
          Look around first
        </h2>
        <p className="mb-5 mt-2 max-w-[44ch] text-plate-ink-2">
          A guest workspace with sample projects and a few late tasks. No email, ready in seconds, private to this browser.
        </p>
        <GuestButton className="btn btn-primary btn-lg" />
      </section>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onSignUp} className="btn btn-secondary btn-lg">
          Create an account
        </button>
        <button type="button" onClick={onSignIn} className="btn btn-secondary btn-lg">
          Sign in
        </button>
        <Link href="/onboarding/features" className="btn btn-ghost btn-lg">
          <ArrowLeft aria-hidden /> Back
        </Link>
      </div>
    </>
  );
}
