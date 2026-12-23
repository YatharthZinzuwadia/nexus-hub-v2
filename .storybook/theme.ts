import { create } from "storybook/theming/create";

/** Storybook's own chrome in NexusHub's black and red. Hex, because it can't read the site's CSS. */
export default create({
  base: "dark",
  brandTitle: "NEXUSHUB design system",
  brandUrl: "https://nexus-hub-rho.vercel.app",
  brandTarget: "_blank",
  fontBase: '"Atkinson Hyperlegible Next", ui-sans-serif, system-ui, sans-serif',
  fontCode: '"Atkinson Hyperlegible Mono", ui-monospace, monospace',
  colorPrimary: "#ef4136",
  colorSecondary: "#d92d27",
  appBg: "#0a0808",
  appContentBg: "#0a0808",
  appPreviewBg: "#0a0808",
  appBorderColor: "#262121",
  appBorderRadius: 3,
  barBg: "#110e0e",
  barTextColor: "#aba5a4",
  barSelectedColor: "#ff5a4d",
  barHoverColor: "#f1eeee",
  inputBg: "#191616",
  inputBorder: "#2f2929",
  inputTextColor: "#f1eeee",
  inputBorderRadius: 3,
  textColor: "#f1eeee",
  textMutedColor: "#aba5a4",
});
