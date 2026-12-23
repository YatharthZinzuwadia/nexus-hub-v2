import { useEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Preview } from "@storybook/nextjs-vite";
import { fontVariables } from "../app/fonts";
import "../app/globals.css";
import { ThemedToaster } from "../app/components/ui/ThemedToaster";
import { useSpotlight } from "../hooks/useSpotlight";
import { codeFor, type ArgType, type StoryParameters } from "../lib/design/csf";
import theme from "./theme";

/** What app/layout.tsx and the shell give every screen: fonts, theme and the edge glow. */
function SiteFrame({ mode, children }: { mode: string; children: ReactNode }) {
  useSpotlight();
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", mode);
    root.classList.add(...fontVariables.split(" "));
  }, [mode]);
  return <>{children}</>;
}

// One toaster for the whole preview: a docs page shows many stories at once,
// and a toaster in each would repeat every toast.
const toasterHost = document.body.appendChild(document.createElement("div"));
createRoot(toasterHost).render(<ThemedToaster />);

/** The parts of Storybook's story context that the code snippet needs. */
interface SourceContext {
  id: string;
  parameters: StoryParameters;
  /** Args before `mapping`, so an icon is still its name */
  unmappedArgs: Record<string, unknown>;
}

// Storybook leaves argTypes out of the context it passes to source.transform,
// so each story's are kept here as it is prepared.
const declaredArgTypes = new Map<string, Record<string, ArgType>>();

const preview: Preview = {
  tags: ["autodocs"],
  argTypesEnhancers: [
    ({ id, argTypes }) => {
      declaredArgTypes.set(id, argTypes as Record<string, ArgType>);
      return argTypes;
    },
  ],
  globalTypes: {
    theme: {
      description: "Solder mask",
      toolbar: {
        icon: "mirror",
        items: [
          { value: "dark", title: "Black mask" },
          { value: "red", title: "Red mask" },
          { value: "light", title: "White mask" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "dark" },
  parameters: {
    backgrounds: { disable: true },
    controls: { expanded: true },
    nextjs: { appDirectory: true },
    docs: {
      theme,
      // Show the same snippet as the site instead of the story's wrapper markup
      source: {
        transform: (_code: string, ctx: SourceContext) =>
          codeFor({ parameters: ctx.parameters, argTypes: declaredArgTypes.get(ctx.id) ?? {} }, ctx.unmappedArgs),
      },
    },
  },
  decorators: [
    (Story, { globals }) => (
      <SiteFrame mode={String(globals.theme)}>
        <Story />
      </SiteFrame>
    ),
  ],
};

export default preview;
