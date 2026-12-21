"use client";

import CoPilot from "@/app/components/screens/CoPilot";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /copilot — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function CoPilotPage() {
  const navigate = useScreenNavigate();
  return <CoPilot onNavigate={navigate} />;
}
