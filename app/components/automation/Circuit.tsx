/**
 * An automation as the circuit it is: a trigger chip, one pad on the trace
 * for every check, then a chip for every step. While it runs, current
 * crosses it from left to right.
 */

import type { LucideIcon } from "lucide-react";
import { stepInfo, triggerInfo } from "@/lib/automation/catalog";
import type { AutomationDraft } from "@/lib/automation/types";

interface CircuitProps {
  automation: Pick<AutomationDraft, "trigger_type" | "conditions" | "actions">;
  /** Switched off: the trace goes dark */
  live?: boolean;
  running?: boolean;
}

export function Circuit({ automation, live = true, running = false }: CircuitProps) {
  const trigger = triggerInfo(automation.trigger_type);
  return (
    <span className="circuit" data-live={live} data-running={running} aria-hidden>
      <Part icon={trigger.icon} />
      <span className="circuit-wire">
        {automation.conditions.map((_, i) => (
          <span key={i} className="pad !h-2.5 !w-2.5" />
        ))}
      </span>
      {automation.actions.length === 0 && <span className="footprint h-[30px] w-[34px]" />}
      {automation.actions.map((a, i) => (
        <span key={i} className="flex items-center">
          {i > 0 && <span className="circuit-wire !w-3 !min-w-3" />}
          <Part icon={stepInfo(a.type).icon} />
        </span>
      ))}
      <span className="circuit-pulse" />
    </span>
  );
}

/** One black package with its contacts left and right. */
export function Part({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="circuit-part">
      <Icon className="h-4 w-4" />
    </span>
  );
}
