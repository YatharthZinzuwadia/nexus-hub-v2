"use client";

/** ONBOARDING 1 of 3: what NexusHub is. The board beside it is the layout's. */

import Link from "next/link";
import GuestButton from "../ui/GuestButton";
import { Magnetic } from "../ui/Magnetic";
import { TraceText } from "../ui/TraceText";

export default function OnboardingWelcome({ onNext }: { onNext: () => void }) {
  return (
    <>
      <h1 className="font-trace text-[clamp(2.125rem,1.1rem+4vw,4.25rem)] leading-[1.08] text-ink">
        <TraceText draw spread={520} signalFrom={11}>
          Your work, on one board
        </TraceText>
      </h1>
      <p className="mt-5 max-w-[42ch] text-[19px] leading-relaxed text-ink-2">
        Projects, tasks and files, wired together. You always see what needs you next, and four agents help keep it tidy.
      </p>
      <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Magnetic>
          <button type="button" onClick={onNext} className="btn btn-primary btn-lg w-full font-mono sm:w-auto">
            Begin_Tour()
          </button>
        </Magnetic>
        <GuestButton className="btn btn-secondary btn-lg" />
      </div>
      <p className="mt-7 text-ink-2">
        Have an account?{" "}
        <Link href="/login" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold">
          Sign in
        </Link>
      </p>
    </>
  );
}
