/**
 * CSF ADAPTER — reads Storybook story files without Storybook.
 * ----------------------------------------------------------------------------
 * The files in /stories are standard Component Story Format. Storybook reads
 * them directly; this module turns the same files into plain data for the
 * in-site library at /design, so both always show the same components.
 *
 * Supported: title, component, args, argTypes, parameters, render, name and
 * __namedExportsOrder. Decorators, loaders and play functions are not, so
 * keep stories free of them.
 */

import { createElement, type ComponentType, type ReactNode } from "react";

export type ArgValue = unknown;
export type Args = Record<string, ArgValue>;

/** The control kinds the /design inspector can draw. */
export type ControlType = "boolean" | "text" | "number" | "range" | "select" | "inline-radio";

export interface ControlConfig {
  type: ControlType;
  min?: number;
  max?: number;
  step?: number;
}

export interface ArgType {
  description?: string;
  control?: ControlType | ControlConfig | false;
  options?: readonly string[];
  /** Option label → real value, for args that can't be typed (icons, nodes) */
  mapping?: Record<string, unknown>;
  /** Marks a callback prop; calls are logged under this name */
  action?: string;
  table?: { type?: { summary: string }; defaultValue?: { summary: string } };
}

export interface StoryParameters {
  layout?: "centered" | "padded" | "fullscreen";
  /** Where the component lives and what it's called, for the import line */
  source?: { name: string; from: string };
  /** Snippet for stories whose code can't be derived from their args */
  code?: string | ((args: Args) => string);
  docs?: { description?: { component?: string; story?: string } };
}

/** The part of a CSF default export (or story export) that this site reads. */
interface Annotations {
  title?: string;
  name?: string;
  component?: ComponentType<never>;
  args?: Args;
  argTypes?: Record<string, ArgType>;
  parameters?: StoryParameters;
  render?: (args: never) => ReactNode;
}

/** A story file as `import * as X` gives it. */
export type StoryModule = { default: object; __namedExportsOrder?: readonly string[] } & Record<string, unknown>;

export interface Story {
  /** Same id Storybook gives it, e.g. "component-library-button--primary" */
  id: string;
  name: string;
  description?: string;
  args: Args;
  argTypes: Record<string, ArgType>;
  parameters: StoryParameters;
  render: (args: Args) => ReactNode;
}

export interface ComponentEntry {
  id: string;
  /** Last part of the title, e.g. "Button" */
  name: string;
  /** First part of the title, e.g. "Component Library" */
  section: string;
  description: string;
  stories: Story[];
}

/** Storybook's own id rule: lower case, runs of anything else become one dash. */
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** "LowAngle" → "Low Angle", as Storybook names a story from its export. */
const startCase = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2");

/** Turn one story file into a component entry with its stories in order. */
export function readModule(mod: StoryModule): ComponentEntry {
  const meta = mod.default as Annotations;
  const [section, name] = (meta.title ?? "").split("/");
  const id = slug(meta.title ?? "");
  // Module namespaces list exports alphabetically, so files with several
  // stories state their order (Storybook honours the same export).
  const keys = mod.__namedExportsOrder ?? Object.keys(mod).filter((k) => k !== "default" && !k.startsWith("__"));

  const stories = keys.map((key): Story => {
    const story = mod[key] as Annotations;
    // Per-prop merge: a story can switch off a control and keep its description
    const argTypes: Record<string, ArgType> = { ...meta.argTypes };
    for (const [k, t] of Object.entries(story.argTypes ?? {})) argTypes[k] = { ...argTypes[k], ...t };
    const render = story.render ?? meta.render;
    const component = meta.component;
    return {
      id: `${id}--${slug(startCase(key))}`,
      name: story.name ?? startCase(key),
      description: story.parameters?.docs?.description?.story,
      args: { ...meta.args, ...story.args },
      argTypes,
      parameters: { ...meta.parameters, ...story.parameters },
      render: (args) =>
        render ? render(args as never) : component ? createElement(component as ComponentType<Args>, args) : null,
    };
  });

  return { id, name, section, description: meta.parameters?.docs?.description?.component ?? "", stories };
}

/** Swap mapped labels for their real values and wire callbacks to `onEvent`. */
export function resolveArgs(story: Story, args: Args, onEvent: (name: string, values: unknown[]) => void): Args {
  const out: Args = { ...args };
  for (const [key, type] of Object.entries(story.argTypes)) {
    const value = out[key];
    if (type.mapping && typeof value === "string" && value in type.mapping) out[key] = type.mapping[value];
    if (type.action && out[key] === undefined) out[key] = (...values: unknown[]) => onEvent(type.action!, values);
  }
  return out;
}

/** Normalised control for an arg, or null when it isn't editable. */
export function controlFor(type: ArgType | undefined): ControlConfig | null {
  if (!type?.control) return null;
  return typeof type.control === "string" ? { type: type.control } : type.control;
}

/** One JSX attribute per arg: strings quoted, `true` bare, mapped args by name. */
function attribute(key: string, value: unknown, type?: ArgType) {
  if (value === undefined || value === false || value === "") return null;
  if (value === true) return key;
  if (typeof value === "function") return `${key}={${key}}`;
  if (type?.mapping) return value === "none" ? null : `${key}={${String(value)}}`;
  if (typeof value === "string") return value.includes('"') ? `${key}={${JSON.stringify(value)}}` : `${key}="${value}"`;
  return `${key}={${JSON.stringify(value)}}`;
}

/** The snippet for a story with the args it is currently showing. */
export function codeFor(story: Pick<Story, "parameters" | "argTypes">, args: Args): string {
  const { code, source } = story.parameters;
  const body =
    typeof code === "function"
      ? code(args)
      : (code ??
        (() => {
          const attrs = Object.entries(args)
            .map(([k, v]) => attribute(k, v, story.argTypes[k]))
            .filter((a): a is string => a !== null);
          for (const [k, t] of Object.entries(story.argTypes)) if (t.action && !(k in args)) attrs.push(`${k}={${k}}`);
          const tag = source?.name ?? "Component";
          const line = `<${[tag, ...attrs].join(" ")} />`;
          return line.length <= 72 ? line : `<${tag}\n${attrs.map((a) => `  ${a}`).join("\n")}\n/>`;
        })());
  return source ? `import { ${source.name} } from "${source.from}";\n\n${body}` : body;
}
