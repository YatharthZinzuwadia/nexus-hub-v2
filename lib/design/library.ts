/**
 * THE LIBRARY: every story file, grouped into the eight sections the Design
 * System tab has had from the start, in the same order.
 *
 * To add a component: write stories/<group>/<Name>.stories.tsx with a title of
 * "<Section>/<Name>", then list it here. Storybook finds the file by itself.
 */

import { readModule, type ComponentEntry, type Story, type StoryModule } from "./csf";

import * as Color from "@/stories/foundations/Color.stories";
import * as Typography from "@/stories/foundations/Typography.stories";
import * as Shape from "@/stories/foundations/Shape.stories";

import * as Button from "@/stories/components/Button.stories";
import * as TextField from "@/stories/components/TextField.stories";
import * as SegmentedControl from "@/stories/components/SegmentedControl.stories";
import * as Chip from "@/stories/components/Chip.stories";
import * as Menu from "@/stories/components/Menu.stories";
import * as Dialog from "@/stories/components/Dialog.stories";
import * as PageHeader from "@/stories/components/PageHeader.stories";
import * as StatTile from "@/stories/components/StatTile.stories";
import * as EmptyState from "@/stories/components/EmptyState.stories";
import * as BoardCard from "@/stories/components/BoardCard.stories";
import * as MemoryDie from "@/stories/components/MemoryDie.stories";
import * as ProjectChip from "@/stories/components/ProjectChip.stories";
import * as ProjectDetails from "@/stories/components/ProjectDetails.stories";
import * as TaskCard from "@/stories/components/TaskCard.stories";
import * as TaskEditor from "@/stories/components/TaskEditor.stories";
import * as Circuit from "@/stories/components/Circuit.stories";
import * as FileTile from "@/stories/components/FileTile.stories";

import * as AgentBuild from "@/stories/animation/AgentBuild.stories";
import * as Easing from "@/stories/animation/Easing.stories";
import * as ScreenEntrance from "@/stories/animation/ScreenEntrance.stories";
import * as TerminalTitle from "@/stories/animation/TerminalTitle.stories";
import * as Loading from "@/stories/animation/Loading.stories";
import * as Timeline from "@/stories/animation/Timeline.stories";
import * as ParticleField from "@/stories/animation/ParticleField.stories";

import * as LayerStack from "@/stories/3d/LayerStack.stories";
import * as SystemMap from "@/stories/3d/SystemMap.stories";
import * as Navigation from "@/stories/flows/Navigation.stories";

import * as Hover from "@/stories/micro/Hover.stories";
import * as PressAndFocus from "@/stories/micro/PressAndFocus.stories";

import * as Breakpoints from "@/stories/responsive/Breakpoints.stories";
import * as PageFrame from "@/stories/responsive/PageFrame.stories";

import * as Toast from "@/stories/notifications/Toast.stories";
import * as ConfirmDialog from "@/stories/notifications/ConfirmDialog.stories";

/** Section names and one-line summaries, in the original order. */
const SECTIONS = [
  { id: "foundations", title: "Design Foundations", summary: "Color, type, corners and depth." },
  { id: "components", title: "Component Library", summary: "The pieces every screen is built from." },
  { id: "animation", title: "Animation States", summary: "How things arrive, load and settle." },
  { id: "3d", title: "3D Isometric Views", summary: "The motherboard, from every angle." },
  { id: "flows", title: "User Flow Diagrams", summary: "Which screen leads where." },
  { id: "micro", title: "Micro-Interactions", summary: "Small answers to a hover, press or key." },
  { id: "responsive", title: "Responsive Design", summary: "What changes, and at which width." },
  { id: "notifications", title: "Notification System", summary: "Telling people what just happened." },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export interface Section {
  id: SectionId;
  title: string;
  summary: string;
  components: ComponentEntry[];
}

const entries = (
  [
    Color, Typography, Shape,
    Button, TextField, SegmentedControl, Chip, Menu, Dialog, PageHeader, StatTile,
    EmptyState, ProjectChip, ProjectDetails, TaskCard, TaskEditor, FileTile,
    BoardCard, MemoryDie, Circuit,
    AgentBuild, Easing, ScreenEntrance, TerminalTitle, Loading, Timeline, ParticleField,
    SystemMap, LayerStack, Navigation, Hover, PressAndFocus, Breakpoints, PageFrame, Toast, ConfirmDialog,
  ] as unknown as StoryModule[]
).map(readModule);

export const LIBRARY: Section[] = SECTIONS.map((s) => ({
  ...s,
  components: entries.filter((e) => e.section === s.title),
}));

const byStory = new Map<string, { story: Story; component: ComponentEntry; section: Section }>();
for (const section of LIBRARY)
  for (const component of section.components)
    for (const story of component.stories) byStory.set(story.id, { story, component, section });

/** Look a story up by its id; undefined for ids that don't exist. */
export const findStory = (id: string | null | undefined) => (id ? byStory.get(id) : undefined);

/** Address of a story in the site. */
export const storyHref = (id: string) => `/design?story=${id}`;
