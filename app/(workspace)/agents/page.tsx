"use client";

import AgentsScreen from "@/app/components/screens/AgentsScreen";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /agents — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function AgentsPage() {
  const navigate = useScreenNavigate();
  return <AgentsScreen onNavigate={navigate} />;
}
