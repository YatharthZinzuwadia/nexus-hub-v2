"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { startGuestSession } from "@/lib/guest";

/**
 * "Explore as guest": anonymous Supabase session + a seeded sample workspace,
 * so portfolio visitors can try everything without making an account.
 */
export default function GuestButton({
  className = "btn btn-secondary btn-lg w-full",
  label = "Explore as guest",
}: {
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const go = async () => {
    setBusy(true);
    try {
      await startGuestSession();
      toast.success("Guest workspace ready. It's private to this browser.");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start a guest session.");
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={go} disabled={busy} className={className}>
      {busy ? <Loader2 className="animate-spin" /> : <UserRound />}
      {busy ? "Setting up your sandbox…" : label}
    </button>
  );
}
