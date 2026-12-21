"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import PublicFrame from "../components/layout/PublicFrame";

const STEPS = [
  { href: "/onboarding/welcome", label: "Welcome" },
  { href: "/onboarding/features", label: "What's inside" },
  { href: "/onboarding/cta", label: "Get in" },
];

/**
 * Shared frame for the three onboarding steps. Living in a layout means the
 * particle background and header don't re-mount between steps.
 * ← / → move between steps.
 */
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const index = Math.max(0, STEPS.findIndex((s) => pathname.startsWith(s.href)));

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

  return (
    <PublicFrame
      topRight={
        <div className="flex items-center gap-4">
          <nav aria-label="Onboarding steps" className="hidden items-center gap-1.5 sm:flex">
            {STEPS.map((s, i) => (
              <Link
                key={s.href}
                href={s.href}
                aria-label={`Step ${i + 1}: ${s.label}`}
                aria-current={i === index ? "step" : undefined}
                className="group flex h-8 items-center"
              >
                <span
                  className={`block h-1 rounded-full transition-[width,background-color] duration-300 ${
                    i === index ? "w-10 bg-signal" : i < index ? "w-6 bg-ink-3" : "w-6 bg-line-strong group-hover:bg-ink-3"
                  }`}
                />
              </Link>
            ))}
          </nav>
          <span className="font-mono text-xs text-ink-3 sm:hidden">
            {index + 1}/{STEPS.length}
          </span>
          {index < STEPS.length - 1 && (
            <Link href="/login" className="btn btn-ghost btn-sm">
              Skip
            </Link>
          )}
        </div>
      }
    >
      {children}
    </PublicFrame>
  );
}
