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
import { useBoardMotion } from "@/hooks/useBoardMotion";
import { MASKS, useThemeStore, type BoardSwitch } from "@/lib/store/theme-store";

const SWITCHES: { id: BoardSwitch; label: string; body: string }[] = [
  { id: "lamp", label: "Copper light", body: "The copper under the paint shows around your pointer." },
  { id: "build", label: "Agent build", body: "Agents put each page together the first time you open it." },
  { id: "drift", label: "Moving board", body: "The 3D board on the dashboard sways slowly." },
];

export default function SystemConfig() {
  const user = useAuthStore((s) => s.user);
  const theme = useThemeStore();
  const board = useBoardMotion();

  return (
    <div className="page">
      <PageHeader title="SYSTEM_CONFIG" path="Changes apply straight away and are kept in this browser." />

      <section aria-labelledby="colour" data-build>
        <h2 id="colour" className="head text-[19px] leading-tight text-ink">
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
                <span className="absolute bottom-4 left-5 flex items-center gap-3 head text-[19px] leading-none">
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
          <h2 id="effects" className="head text-[19px] leading-tight">
            Effects
          </h2>
          <ul className="mt-3">
            {SWITCHES.map((s) => {
              // The board also listens to the computer's motion setting, so show what it really does
              const drift = s.id === "drift";
              const on = drift ? board.moving : theme.switches[s.id];
              return (
                <li key={s.id} className="border-t border-line first:border-t-0">
                  <button type="button" role="switch" aria-checked={on} onClick={() => (drift ? board.toggle() : theme.flip(s.id))} className="flex w-full items-center gap-6 py-4 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{s.label}</span>
                      <span className="block text-plate-ink-2">{drift && board.heldBySystem ? "Still, because your computer asks for less motion. Switch on to move it anyway." : s.body}</span>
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
          <h2 id="account" className="head text-[19px] leading-tight text-ink">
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
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  // Eight leads a side; each trace leaves its lead and drops 45 degrees
  const wires = rows.map((n) => `M196 ${39 + n * 7}H${150 - n * 7}l-24 24H-5M262 ${39 + n * 7}H${280 + n * 5}l24 -24H330`).join("");
  const leads = rows.map((n) => `M190 ${39 + n * 7}h78`).join("");
  return (
    <svg viewBox="0 0 320 190" preserveAspectRatio="xMaxYMin slice" className="absolute inset-0 h-full w-full" fill="none" aria-hidden>
      <path d={wires} stroke="var(--trace-lit)" strokeWidth="1.5" />
      <path d={leads} stroke="var(--gold)" strokeWidth="2.6" />
      <path d="M205 30H261V97H197V38Z" fill="oklch(0.16 0.004 40)" stroke="oklch(1 0 0 / 0.12)" strokeWidth="0.75" />
      <path d="m216 57 6 6-6 6M226 71h8" stroke="oklch(0.62 0.17 27)" strokeWidth="1.8" />
    </svg>
  );
}
