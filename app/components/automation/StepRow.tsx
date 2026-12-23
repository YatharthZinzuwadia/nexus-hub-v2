import { Check, X } from "lucide-react";
import type { RunStep } from "@/lib/automation/types";

/** One step of a run: a contact on the trace, filled once it's done. */
export function StepRow({ step, last }: { step: RunStep; last: boolean }) {
  const status = step.status ?? "done";
  const ring = {
    done: "border-gold bg-gold text-gold-ink",
    failed: "border-transparent bg-signal text-signal-ink",
    running: "border-signal bg-surface-1",
    pending: "border-line-strong bg-surface-1",
  }[status];
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && (
        <span className="absolute bottom-0 left-[9px] top-6 w-px overflow-hidden bg-line-strong" aria-hidden>
          {status === "running" && <span className="absolute inset-x-0 top-0 h-1/3 bg-signal [animation:travel_1.2s_var(--ease-in-out)_infinite]" />}
        </span>
      )}
      <span className={`mt-0.5 grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full border ${ring}`}>
        {status === "done" && <Check className="h-3 w-3" strokeWidth={3} />}
        {status === "failed" && <X className="h-3 w-3" strokeWidth={3} />}
        {status === "running" && <span className="h-1.5 w-1.5 rounded-full bg-signal" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={status === "pending" ? "text-ink-3" : "text-ink"}>{step.label}</p>
        {step.detail && status !== "pending" && <p className="mt-0.5 text-[15px] text-ink-2">{step.detail}</p>}
      </div>
    </li>
  );
}
