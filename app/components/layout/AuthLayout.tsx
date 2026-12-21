"use client";

/**
 * Two-column frame for sign in / sign up. The left column says what you get
 * (desktop only); the form card is the only thing on a phone.
 */

import { motion } from "motion/react";
import { Check } from "lucide-react";
import PublicFrame from "./PublicFrame";
import GuestButton from "../ui/GuestButton";
import { EASE_OUT } from "../ui/kit";

export default function AuthLayout({
  eyebrow,
  title,
  lede,
  points,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lede: string;
  points: string[];
  children: React.ReactNode;
}) {
  return (
    <PublicFrame>
      <div className="mx-auto grid max-w-[1080px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-20">
        <motion.div
          className="hidden lg:block"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
        >
          <p className="eyebrow mb-5">{eyebrow}</p>
          <h1 className="display text-ink">{title}</h1>
          <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-ink-2">{lede}</p>
          <ul className="mt-8 space-y-3">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[15px] text-ink-2">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-signal-soft text-signal">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div
          className="mx-auto w-full max-w-[440px]"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EASE_OUT, delay: 0.05 }}
        >
          <div className="panel-raised p-6 sm:p-8">{children}</div>
          <div className="mt-4">
            <div className="mb-4 flex items-center gap-3 font-mono text-[11px] text-ink-3">
              <span className="h-px flex-1 bg-line" /> OR <span className="h-px flex-1 bg-line" />
            </div>
            <GuestButton />
          </div>
        </motion.div>
      </div>
    </PublicFrame>
  );
}
