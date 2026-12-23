import type { StorybookConfig } from "@storybook/nextjs-vite";

/** Storybook reads the same story files as the site's /design tab. */
const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: ["../stories/**/*.stories.tsx"],
  // The Design System tab's original order
  storySorts: [
    {
      order: [
        "Design Foundations",
        "Component Library",
        "Animation States",
        "3D Isometric Views",
        "User Flow Diagrams",
        "Micro-Interactions",
        "Responsive Design",
        "Notification System",
      ],
    },
  ],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  staticDirs: ["../public"],
  core: { disableTelemetry: true },
};

export default config;
