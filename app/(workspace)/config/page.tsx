"use client";

import SystemConfig from "@/app/components/screens/SystemConfig";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /config — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function ConfigPage() {
  const navigate = useScreenNavigate();
  return <SystemConfig onNavigate={navigate} />;
}
