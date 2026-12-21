"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import SplashScreen from "./components/screens/SplashScreen";

export default function Home() {
  const router = useRouter();
  // Signed-in visitors are bounced from /onboarding to /dashboard by middleware
  const handleSplashComplete = useCallback(() => router.replace("/onboarding/welcome"), [router]);
  return <SplashScreen onComplete={handleSplashComplete} />;
}
