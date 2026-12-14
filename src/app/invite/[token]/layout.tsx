/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";

// An invite keeps the title the invite layout gives it, "Your invitation". The server cannot
// know which links this tab made, so the page itself says when a link is not known.

export default function InviteTokenLayout({ children }: { children: ReactNode }) {
  return children;
}
