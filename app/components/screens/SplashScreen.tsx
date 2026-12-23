"use client";

/**
 * SPLASH: the board powers up. Current leaves the chip through every pin and
 * runs to the edges of the screen while the boot log says what it's up to.
 * About two seconds. Any key or tap skips it; reduced motion hardly sees it.
 */

import { useEffect, useRef, useState } from "react";
import BoardField from "../board/BoardField";
import { TraceText } from "../ui/TraceText";

const BOOT = ["Loading creativity.dll", "Compiling future", "“I've seen things you people wouldn't believe”", "Ready"];
const LINE_MS = 520;

/** Six traces out of one side of the chip, fanning wider as they leave. */
const FAN = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((n) => {
  const side = Math.sign(n);
  const spread = 34 + Math.abs(n) * 34;
  const run = 128 - Math.abs(n) * 32;
  return `M92 ${n * 24}H${92 + run}l${spread} ${side * spread}H1300`;
});

export default function SplashScreen({ onComplete }: { onComplete: () => void }) {
  const [line, setLine] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    const finish = () => {
      if (done.current) return;
      done.current = true;
      onComplete();
    };
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ticker = window.setInterval(() => setLine((l) => Math.min(BOOT.length - 1, l + 1)), LINE_MS);
    const end = window.setTimeout(finish, quick ? 500 : BOOT.length * LINE_MS + 260);
    window.addEventListener("keydown", finish);
    window.addEventListener("pointerdown", finish);
    return () => {
      window.clearInterval(ticker);
      window.clearTimeout(end);
      window.removeEventListener("keydown", finish);
      window.removeEventListener("pointerdown", finish);
    };
  }, [onComplete]);

  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-background">
      <BoardField />
      <svg className="boot-traces absolute left-1/2 top-1/2 z-10 overflow-visible" width="1" height="1" fill="none" aria-hidden>
        {[0, 90, 180, 270].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            {FAN.map((d, i) => (
              <path key={i} d={d} pathLength={1} style={{ animationDelay: `${180 + ((i * 3 + angle / 90) % 6) * 70}ms` }} />
            ))}
          </g>
        ))}
        {[0, 90, 180, 270].map((angle) => (
          <path key={angle} transform={`rotate(${angle})`} d="M80 -60h14M80 -36h14M80 -12h14M80 12h14M80 36h14M80 60h14" className="boot-pins" />
        ))}
      </svg>
      <div className="relative z-20 grid h-[168px] w-[168px] place-items-center">
        <span className="cut absolute inset-0 bg-signal-fill [--cut:16px]" aria-hidden />
        <svg viewBox="0 0 40 24" width="92" className="relative" fill="none" stroke="var(--signal-ink)" strokeWidth="2.4" strokeLinecap="butt" strokeLinejoin="miter" aria-hidden>
          <path d="m9 5 7 7-7 7M20 19h11" />
        </svg>
      </div>
      <div className="cut absolute inset-x-0 bottom-[max(9dvh,40px)] z-20 mx-auto w-fit max-w-[calc(100%-32px)] border border-line-strong bg-surface-0 px-8 py-5 text-center">
        <h1 className="text-[clamp(1.625rem,1.2rem+1.6vw,2.25rem)] leading-tight text-ink">
          <TraceText draw signalFrom={5} spread={700}>
            NEXUSHUB
          </TraceText>
        </h1>
        <p className="mt-1.5 min-h-[1.6em] text-ink-2" aria-live="polite">
          {BOOT[line]}
        </p>
      </div>
      <p className="absolute right-5 top-5 z-20 text-[15px] text-ink-2">Press any key to skip</p>
    </div>
  );
}
