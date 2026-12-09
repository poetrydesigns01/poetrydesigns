/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { homeHref } from "@/lib/staff-routes";

// The way back from a page outside the portal's own areas (a missing page, an error, the
// privacy policy): the signed-in person's first screen, or the sign-in screen when nobody
// has signed in in this tab. It reads the session without loading the demo store, so the
// pages that carry it stay light. The first screen is the staff's Projects page or the
// client's house (lib/staff-routes.ts, which is plain constants).

/** The same key as DEMO_STORAGE_KEY in lib/demo-store.tsx. */
const STATE_KEY = "poetry-demo-state";

function readHome(): string {
  try {
    const raw = window.sessionStorage.getItem(STATE_KEY);
    if (!raw) return "/";
    const state = JSON.parse(raw) as { session?: { role?: unknown } | null };
    return homeHref(state.session?.role);
  } catch {
    // Storage can be closed to the page, or hold something else: the sign-in screen is safe.
    return "/";
  }
}

const noSubscribe = () => () => {};

/** A link to the viewer's home: "/" on the server and until the tab's session is read. */
export function HomeLink({ className, children }: { className?: string; children: ReactNode }) {
  const href = useSyncExternalStore(noSubscribe, readHome, () => "/");
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
