import DashboardShell from "@/app/components/layout/DashboardShell";

/**
 * Every signed-in screen shares this shell. Because it's a layout (not
 * wrapped per page), the sidebar, tab bar and command bar persist across
 * navigations instead of re-mounting.
 */
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
