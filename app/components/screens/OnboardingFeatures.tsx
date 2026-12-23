"use client";

/**
 * ONBOARDING 2 of 3: the board pulled apart. Four layers, four parts of the
 * site; opening one lights it up in the picture beside.
 */

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Layer } from "../onboarding/LayerStack";
import { useTour } from "../onboarding/tour";
import { TraceText } from "../ui/TraceText";

/** Top layer first, the order they come off the board. */
const PARTS: { id: Layer; title: string; body: string }[] = [
  { id: "map", title: "The board", body: "Your dashboard is a 3D circuit board. Every chip is a page with its live number on top. Press one and you fly into it." },
  { id: "work", title: "Projects and tasks", body: "Each project is a chip and its tasks are the pins, so one look shows which project needs you. Fill a pad and the task is done." },
  { id: "files", title: "Files", body: "Drop a file anywhere to keep it. A memory chip on top shows what takes up the space." },
  { id: "automation", title: "Automation", body: "Four agents sort your tasks, plan your week and check your projects. They suggest, you decide." },
];

export default function OnboardingFeatures({ onNext }: { onNext: () => void }) {
  const { layer, pick } = useTour();
  return (
    <>
      <h1 className="display text-ink">
        <TraceText draw>Four layers, one board</TraceText>
      </h1>
      <ul className="mt-7 border-l-2 border-line-strong">
        {PARTS.map((part) => {
          const on = part.id === layer;
          return (
            <li key={part.id} className="relative">
              <button
                type="button"
                aria-expanded={on}
                aria-controls={`part-${part.id}`}
                onClick={() => pick(part.id)}
                className={`flex min-h-12 w-full items-center pl-7 text-left font-trace text-[clamp(1.25rem,1.1rem+0.6vw,1.6rem)] leading-tight transition-colors ${on ? "text-ink" : "text-ink-2 hover:text-ink"}`}
              >
                <span className="pad absolute left-[-10px]" data-filled={on} aria-hidden />
                {part.title}
              </button>
              {/* Rows animate from 0fr to 1fr, so the height needs no measuring */}
              <div id={`part-${part.id}`} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!on}>
                <p className="max-w-[46ch] overflow-hidden pl-7 text-[17px] leading-relaxed text-ink-2">
                  {part.body}
                  <span className="block h-4" />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex items-center gap-3">
        <button type="button" onClick={onNext} className="btn btn-primary btn-lg font-mono">
          Get_In()
        </button>
        <Link href="/onboarding/welcome" className="btn btn-ghost btn-lg">
          <ArrowLeft aria-hidden /> Back
        </Link>
      </div>
    </>
  );
}
