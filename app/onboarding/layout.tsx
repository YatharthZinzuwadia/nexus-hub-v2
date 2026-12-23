"use client";

/**
 * Frame for the three onboarding steps. The board on the right belongs to the
 * layout, so it stays mounted and opens and closes as the steps change.
 * The left and right arrow keys move between steps.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import LayerStack, { type Layer } from "../components/onboarding/LayerStack";
import { TourContext } from "../components/onboarding/tour";
import PublicFrame from "../components/layout/PublicFrame";

const STEPS = [
  { href: "/onboarding/welcome", label: "Welcome" },
  { href: "/onboarding/features", label: "What's inside" },
  { href: "/onboarding/cta", label: "Get in" },
];

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const index = Math.max(0, STEPS.findIndex((s) => pathname.startsWith(s.href)));
  const [layer, setLayer] = useState<Layer>("map");
  const tour = useMemo(() => ({ layer, pick: setLayer }), [layer]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea")) return;
      if (e.key === "ArrowRight" && index < STEPS.length - 1) router.push(STEPS[index + 1].href);
      if (e.key === "ArrowLeft" && index > 0) router.push(STEPS[index - 1].href);
    };
    window.addEventListener("keydown", onKey);
    STEPS.forEach((s) => router.prefetch(s.href));
    return () => window.removeEventListener("keydown", onKey);
  }, [index, router]);

  const open = index === 1;
  return (
    <PublicFrame
      topRight={
        <>
          <nav aria-label="Steps" className="relative hidden items-center gap-1 sm:flex">
            <span className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" aria-hidden />
            {STEPS.map((s, i) => (
              <Link key={s.href} href={s.href} aria-label={s.label} title={s.label} aria-current={i === index ? "step" : undefined} className="relative grid h-11 w-11 place-items-center">
                <span className="pad" data-filled={i === index} aria-hidden />
              </Link>
            ))}
          </nav>
          <Link href="/login" className="btn btn-ghost font-mono max-sm:!px-2">
            Skip_Intro()
          </Link>
        </>
      }
    >
      <div className="grid items-center gap-x-12 lg:min-h-[620px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <LayerStack open={open} picked={open ? layer : null} onPick={open ? setLayer : undefined} className="mx-auto max-w-[300px] max-lg:-mb-2 max-lg:-mt-6 sm:max-w-[400px] lg:order-2 lg:max-w-[600px]" />
        <TourContext value={tour}>
          <div key={index} className="onboarding-step relative">
            {children}
          </div>
        </TourContext>
      </div>
    </PublicFrame>
  );
}
