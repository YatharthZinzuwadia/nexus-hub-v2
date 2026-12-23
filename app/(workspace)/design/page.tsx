import { Suspense } from "react";
import type { Metadata } from "next";
import DesignSystemHub from "@/app/components/screens/DesignSystemHub";

export const metadata: Metadata = { title: "Design system" };

// Route: /design, or /design?story=<id> for one component.
// The shell (rail, command bar) lives in (workspace)/layout.tsx.
export default function DesignSystemPage() {
  return (
    // The story comes from the address, which is only known in the browser
    <Suspense>
      <DesignSystemHub />
    </Suspense>
  );
}
