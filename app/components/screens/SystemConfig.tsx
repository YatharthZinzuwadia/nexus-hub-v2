"use client";

/**
 * SYSTEM_CONFIG: the settings that exist, and only those. Colours are picked
 * from three small boards; effects are DIP switches, the way a real board is
 * configured. Everything applies at once and stays in this browser.
 */

import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "../ui/kit";
import { forgetBuilds } from "../effects/AgentBuild";
import { useAuthStore } from "@/lib/store/auth-store";
import { MASKS, useThemeStore, type BoardSwitch } from "@/lib/store/theme-store";

const SWITCHES: { id: BoardSwitch; label: string; body: string }[] = [
  { id: "lamp", label: "Copper light", body: "The copper under the paint shows around your pointer." },
  { id: "build", label: "Agent build", body: "Agents put each page together the first time you open it." },
  { id: "drift", label: "Moving board", body: "The 3D board on the dashboard sways slowly." },
];

export default function SystemConfig() {
  const user = useAuthStore((s) => s.user);
  const theme = useThemeStore();

  return (
    <div className="page">
      <PageHeader title="SYSTEM_CONFIG" path="Changes apply straight away and are kept in this browser." />

      <section aria-labelledby="colour" data-build>
        <h2 id="colour" className="font-trace text-[23px] leading-tight text-ink">
          Board colour
        </h2>
        <div role="group" aria-labelledby="colour" className="mt-4 grid gap-4 sm:grid-cols-3">
          {MASKS.map((mask) => {
            const on = theme.resolvedTheme === mask.id;
            return (
              <button
                key={mask.id}
                type="button"
                data-theme={mask.id}
                aria-pressed={on}
                onClick={() => theme.setTheme(mask.id)}
                className={`cut group relative h-[104px] overflow-hidden border bg-surface-0 text-left text-ink transition-colors sm:h-[190px] ${on ? "border-gold" : "border-line-strong hover:border-ink-3"}`}
              >
                <MiniBoard />
                <span className="absolute bottom-4 left-5 flex items-center gap-3 font-trace text-[23px] leading-none">
                  <span className="pad" data-filled={on} aria-hidden />
                  {mask.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="effects" data-build className="plate p-6 sm:p-8">
          <h2 id="effects" className="font-trace text-[23px] leading-tight">
            Effects
          </h2>
          <ul className="mt-3">
            {SWITCHES.map((s) => {
              const on = theme.switches[s.id];
              return (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <button type="button" role="switch" aria-checked={on} onClick={() => theme.flip(s.id)} className="flex w-full items-center gap-6 py-4 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{s.label}</span>
                      <span className="block text-plate-ink-2">{s.body}</span>
                    </span>
                    <span className="dip" data-on={on} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="btn btn-secondary mt-3"
            disabled={!theme.switches.build}
            onClick={() => {
              forgetBuilds();
              toast.success("The agents are ready. Open any page to watch them build it.");
            }}
          >
            Build every page again
          </button>
        </section>

        <section aria-labelledby="account" data-build className="panel p-6 sm:p-8">
          <h2 id="account" className="font-trace text-[23px] leading-tight text-ink">
            Account
          </h2>
          <p className="mt-3 break-words text-ink-2">
            {user?.is_anonymous ? (
              "You're looking around as a guest. Create an account to keep a workspace of your own."
            ) : (
              <>
                Signed in as <span className="font-semibold text-ink">{user?.email ?? "…"}</span>
              </>
            )}
          </p>
          <Link href={user?.is_anonymous ? "/signup" : "/profile"} className="btn btn-secondary mt-5">
            {user?.is_anonymous ? "Create account" : "Edit your profile"}
          </Link>
        </section>
      </div>
    </div>
  );
}

/** A corner of the board, painted in whichever mask surrounds it. */
function MiniBoard() {
  return (
    <svg viewBox="0 0 320 190" preserveAspectRatio="xMaxYMin slice" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
      <g stroke="var(--trace-lit)" strokeWidth="4" strokeLinejoin="round">
        <path d="M-5 24H92L116 48H192M-5 42H84L108 66H192M-5 60H76L100 84H192M325 38H292L282 48H268M325 66H268M325 94H292L282 84H268" />
      </g>
      <path d="M204 34H258V98H192V46Z" fill="var(--signal-fill)" />
      <g fill="var(--gold)">
        {[45, 63, 81].map((y) => (
          <path key={y} d={`M180 ${y}h12v6h-12zM258 ${y}h12v6h-12z`} />
        ))}
      </g>
    </svg>
  );
}
