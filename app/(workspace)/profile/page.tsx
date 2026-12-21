"use client";

import ProfileScreen from "@/app/components/screens/ProfileScreen";
import { useScreenNavigate } from "@/hooks/useScreenNavigate";

// Route: /profile — the shell (sidebar, command bar) lives in (workspace)/layout.tsx
export default function ProfilePage() {
  const navigate = useScreenNavigate();
  return <ProfileScreen onNavigate={navigate} />;
}
