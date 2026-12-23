import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta = {
  title: "Responsive Design/Page Frame",
  parameters: {
    layout: "fullscreen",
    code: '<div className="page">…</div>',
    docs: {
      description: { component: "Every screen shares the same left and right edge. The gutter grows with the window, from 16 to 40px." },
    },
  },
};
export default meta;

export const Gutters: StoryObj = {
  render: () => (
    // The tinted strips are the gutter; the panel is what a screen gets to use
    <div className="grid min-h-dvh items-center bg-signal-soft">
      <div className="page">
        <div className="grid min-h-64 place-items-center border-x border-signal bg-background p-6 text-center">
          <div>
            <code className="text-[15px] text-ink">.page</code>
            <p className="mt-2 text-[15px] text-ink-2">Content lives here, up to 1560px wide.</p>
          </div>
        </div>
      </div>
    </div>
  ),
};
