/**
 * Icons for the places you can go. Drawn on a 24px grid with the same rule as
 * the typeface: lines run at 0, 45 or 90 degrees and nothing else. Small
 * action icons elsewhere come from lucide-react.
 */

import type { SVGProps } from "react";

const icon = (paths: string, name: string) => {
  const Icon = (props: SVGProps<SVGSVGElement>) => (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      {...props}
    >
      <path d={paths} />
    </svg>
  );
  Icon.displayName = name;
  return Icon;
};

export type BoardIcon = ReturnType<typeof icon>;

/** A chip with its leads */
export const DashboardIcon = icon("M9 5h9a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V9ZM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3", "DashboardIcon");
/** A folder with a cut tab */
export const FilesIcon = icon("M3 20V4h6l3 3h9v13ZM3 11h18", "FilesIcon");
/** A speech bubble holding a prompt */
export const CoPilotIcon = icon("M3 4h18v13h-9l-4 4v-4H3ZM8 8l2.500 2.500L8 13M13 13h3", "CoPilotIcon");
/** A boxed product */
export const ProjectsIcon = icon("M3 8l5-5h13v13l-5 5H3ZM3 8h13v13M16 8l5-5", "ProjectsIcon");
export const TasksIcon = icon("M3 6l2.500 2.500L10 4M14 6h7M3 17l2.500 2.500L10 15M14 17h7", "TasksIcon");
/** A loop that feeds itself */
export const AutomationIcon = icon("M4 11V8l4-4h11M16 1l3 3-3 3M20 13v3l-4 4H5M8 17l-3 3 3 3", "AutomationIcon");
export const ProfileIcon = icon("M10 3h4l3 3v3l-3 3h-4L7 9V6ZM4 21v-2l4-4h8l4 4v2", "ProfileIcon");
/** A pencil */
export const DesignIcon = icon("M4 20v-4L16 4l4 4L8 20ZM13 7l4 4", "DesignIcon");
export const SearchIcon = icon("M8 3h5l4 4v5l-4 4H8l-4-4V7ZM15 14l6 6", "SearchIcon");
/** A bell, cut on the grid */
export const InboxIcon = icon("M6 17V9l4-4h4l4 4v8M3 17h18M10 20h4M12 5V2", "InboxIcon");
export const SignOutIcon = icon("M10 4H4v16h6M15 8l4 4-4 4M19 12H9", "SignOutIcon");
export const MoreIcon = icon("M4 5h6v6H4ZM14 5h6v6h-6ZM4 15h6v4H4ZM14 15h6v4h-6Z", "MoreIcon");
export const AnalyticsIcon = icon("M3 20h18M6 20v-6M12 20V5M18 20V10", "AnalyticsIcon");
export const ConfigIcon = icon("M3 7h9M18 7h3M12 4h6v6h-6ZM3 17h3M12 17h9M6 14h6v6H6Z", "ConfigIcon");
export const CalendarIcon = icon("M3 5h18v16H3ZM3 10h18M8 2v5M16 2v5", "CalendarIcon");
