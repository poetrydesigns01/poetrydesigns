/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useFinishPause } from "@/components/register/recording-pause";
import { useDemo } from "@/lib/demo-core";

// The way out of the portal: the session ends and the first screen opens. Everything done
// in the tab is kept, so the next person to sign in sees the same record. A decision still in its
// five-second pause is recorded first, as the person who made it.

/** Ends the session and opens the sign-in screen. `before` closes the menu it sits in. */
function useSignOut(before?: () => void): () => void {
  const { signOut } = useDemo();
  const finishPause = useFinishPause();
  const router = useRouter();
  return () => {
    before?.();
    finishPause();
    signOut();
    router.push("/");
  };
}

/** A "Sign out" button, styled by the menu it sits in. */
export function SignOutButton({ className, onDone, children }: { className?: string; onDone?: () => void; children?: ReactNode }) {
  const signOut = useSignOut(onDone);
  return (
    <button type="button" className={`cursor-pointer ${className ?? ""}`} onClick={signOut}>
      {children ?? "Sign out"}
    </button>
  );
}

/** "Sign out" while someone is signed in, else a link to the sign-in screen. For public pages. */
export function SignInOrOut({ className }: { className?: string }) {
  const { session } = useDemo();
  if (session) return <SignOutButton className={className} />;
  return (
    <Link href="/" className={className}>
      Sign in
    </Link>
  );
}
