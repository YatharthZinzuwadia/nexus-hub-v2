"use client";

import ProjectsScreen from "@/app/components/screens/ProjectsScreen";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /projects — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function ProjectsPage() {
  const navigate = useScreenNavigate();
  return <ProjectsScreen onNavigate={navigate} />;
}
