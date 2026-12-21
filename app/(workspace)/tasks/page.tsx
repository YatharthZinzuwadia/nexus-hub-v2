"use client";

import TaskManager from "@/app/components/screens/TaskManager";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /tasks — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function TasksPage() {
  const navigate = useScreenNavigate();
  return <TaskManager onNavigate={navigate} />;
}
