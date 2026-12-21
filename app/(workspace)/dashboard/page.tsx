"use client";

import MainDashboard from "@/app/components/screens/MainDashboard";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /dashboard — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function DashboardPage() {
  const navigate = useScreenNavigate();
  return <MainDashboard onNavigate={navigate} />;
}
