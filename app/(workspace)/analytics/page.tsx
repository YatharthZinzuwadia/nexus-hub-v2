"use client";

import Analytics from "@/app/components/screens/Analytics";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /analytics — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function AnalyticsPage() {
  const navigate = useScreenNavigate();
  return <Analytics onNavigate={navigate} />;
}
