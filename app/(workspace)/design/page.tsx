"use client";

import DesignSystemHub from "@/app/components/screens/DesignSystemHub";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /design — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function DesignSystemPage() {
  const navigate = useScreenNavigate();
  return <DesignSystemHub onNavigate={navigate} />;
}
