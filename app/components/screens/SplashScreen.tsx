"use client";

/**
 * SPLASH — a short boot sequence (≈2.4s) that sets the terminal tone.
 * Any key, click or tap skips it; reduced motion skips straight through.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Terminal } from "lucide-react";
import ParticleField from "../effects/ParticleField";
import { EASE_OUT } from "../ui/kit";

interface SplashScreenProps {
  onComplete: () => void;
}

const BOOT = [
  "mount /workspace ............ ok",
  "link supabase://auth ........ ok",
  "load modules [7/7] .......... ok",
  "wire system map ............. ok",
  "start agents [4] ............ ok",
  "ready.",
];

const DURATION = 2400;

export default function SplashScreen({ onComplete }: SplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    const finish = () => {
      if (done.current) return;
      done.current = true;
      onComplete();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const r = requestAnimationFrame(() => setProgress(1));
      const t = window.setTimeout(finish, 500);
      return () => {
        cancelAnimationFrame(r);
        window.clearTimeout(t);
      };
    }

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      // Ease-out progress: quick start, settles into 100%
      const x = Math.min(1, (now - t0) / DURATION);
      setProgress(1 - Math.pow(1 - x, 2.2));
      if (x < 1) raf = requestAnimationFrame(tick);
      else window.setTimeout(finish, 280);
    };
    raf = requestAnimationFrame(tick);

    window.addEventListener("keydown", finish);
    window.addEventListener("pointerdown", finish);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", finish);
      window.removeEventListener("pointerdown", finish);
    };
  }, [onComplete]);

  const lines = Math.min(BOOT.length, Math.floor(progress * (BOOT.length + 0.6)));

  return (
    <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div className="absolute inset-0 -z-10" aria-hidden>
        <ParticleField />
        <div className="dot-field absolute inset-0 opacity-40" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,var(--background)_75%)]" />
      </div>

      <div className="w-full max-w-[560px]">
        <motion.div
          className="mb-8 flex items-center gap-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
        >
          <span className="grid h-12 w-12 place-items-center rounded-[var(--radius-md)] bg-signal text-signal-ink shadow-[var(--glow-red-strong)] sm:h-14 sm:w-14">
            <Terminal className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.25} />
          </span>
          <div>
            <h1 className="font-mono text-2xl font-semibold tracking-[0.22em] text-ink sm:text-3xl">
              NEXUS<span className="text-signal">HUB</span>
            </h1>
            <p className="mt-1 font-mono text-[11px] tracking-[0.14em] text-ink-3">DEVELOPER WORKSPACE · V2</p>
          </div>
        </motion.div>

        <motion.div
          className="panel overflow-hidden"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.1 }}
        >
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-signal" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="ml-2 font-mono text-[11px] text-ink-3">boot.log</span>
          </div>
          <ol className="min-h-[188px] space-y-1.5 p-4 font-mono text-[12.5px] sm:text-[13px]" aria-live="polite">
            {BOOT.slice(0, lines).map((l, i) => (
              <li key={l} className={`flex gap-2 ${i === BOOT.length - 1 ? "text-signal" : "text-ink-2"}`}>
                <span className="text-ink-3">›</span>
                <span className="truncate">{l}</span>
              </li>
            ))}
            {lines < BOOT.length && (
              <li className="flex gap-2 text-ink-2">
                <span className="text-ink-3">›</span>
                <span className="cursor-blink inline-block h-4 w-2 bg-ink-2" />
              </li>
            )}
          </ol>
        </motion.div>

        <div className="mt-5" aria-hidden>
          <div className="flex justify-between font-mono text-[11px] text-ink-3">
            <span>initializing</span>
            <span className="tnum">{Math.round(progress * 100)}%</span>
          </div>
          <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-surface-3">
            <div className="h-full origin-left rounded-full bg-signal" style={{ transform: `scaleX(${progress})` }} />
          </div>
        </div>

        <p className="mt-8 text-center font-mono text-[11px] text-ink-3">press any key to skip</p>
      </div>
    </div>
  );
}
