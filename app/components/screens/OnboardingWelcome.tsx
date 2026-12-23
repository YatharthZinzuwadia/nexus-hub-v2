"use client";

/** ONBOARDING 1 of 3: what NexusHub is. The board beside it is the layout's. */

import Link from "next/link";
import GuestButton from "../ui/GuestButton";
import { Magnetic } from "../ui/Magnetic";
import { Headline } from "../ui/Headline";

export default function OnboardingWelcome({ onNext }: { onNext: () => void }) {
  return (
    <>
      <h1 className="text-[clamp(2.25rem,1.2rem+3.6vw,4rem)] font-medium leading-[1.04] tracking-[-0.032em] text-ink">
        <Headline draw>Your work, on one board</Headline>
      </h1>
      <p className="mt-5 max-w-[42ch] text-[19px] leading-relaxed text-pretty text-ink-2">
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
