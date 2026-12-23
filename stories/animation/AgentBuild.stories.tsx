import { useEffect, useRef } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { playAgentBuild } from "@/app/components/effects/AgentBuild";
import { PageHeader } from "@/app/components/ui/kit";
import { ProjectChip } from "@/app/components/ui/ProjectChip";
import { sampleProject, sampleTasks } from "../shared";

const meta: Meta = {
  title: "Animation States/Agent Build",
  parameters: {
    layout: "padded",
    code: '// Any element marked data-build is put together by the swarms\n<section data-build className="panel">…</section>\n\nplayAgentBuild(root);',
    docs: {
      description: {
        component: "Swarms of agents carry each page into place, piece by piece, the first time you open it. Replay it with the arrow above.",
      },
      story: { height: "560px" },
    } as object,
  },
  render: () => <Built />,
};
export default meta;

/** A small page of real parts for the swarms to assemble. */
function Built() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // playAgentBuild leaves this choice to whoever calls it
    if (!root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return playAgentBuild(root.current);
  }, []);
  return (
    <div ref={root}>
      <PageHeader title="PROJECT_REPOSITORY" path="Built while you watch." />
      <div className="grid gap-6 sm:grid-cols-[1.4fr_1fr]">
        <section data-build className="plate min-h-52 p-6">
          <h2 className="head text-[20px] leading-tight">Next up</h2>
          {sampleTasks.slice(0, 3).map((t) => (
            <p key={t.id} className="mt-4 flex items-center gap-3">
              <span className="pad" />
              {t.title}
            </p>
          ))}
        </section>
        <div data-build>
          <ProjectChip project={sampleProject} tasks={sampleTasks} />
        </div>
      </div>
    </div>
  );
}

export const Default: StoryObj = {};
