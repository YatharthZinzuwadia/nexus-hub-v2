"use client";

import FilesManager from "@/app/components/screens/FilesManager";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /files — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function FilesPage() {
  const navigate = useScreenNavigate();
  return <FilesManager onNavigate={navigate} />;
}
