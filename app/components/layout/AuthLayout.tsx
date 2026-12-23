"use client";

/**
 * Frame for sign in and sign up. The form is all a phone shows; on a wider
 * screen a picture of what you're signing in to sits beside it.
 */

import PublicFrame from "./PublicFrame";
import GuestButton from "../ui/GuestButton";
import { TraceText } from "../ui/TraceText";

export default function AuthLayout({ title, picture, children }: { title: string; picture: React.ReactNode; children: React.ReactNode }) {
  return (
    <PublicFrame>
      <div className="mx-auto grid max-w-[1160px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-20">
        <div className="hidden lg:block">{picture}</div>
        <div className="mx-auto w-full max-w-[440px]">
          <h1 className="display text-ink">
            <TraceText draw>{title}</TraceText>
          </h1>
          <div className="mt-6">{children}</div>
          <div className="mt-7 border-t border-line-strong pt-6">
            <p className="mb-3 text-ink-2">Just looking? A guest workspace comes with sample projects.</p>
            <GuestButton />
          </div>
        </div>
      </div>
    </PublicFrame>
  );
}
