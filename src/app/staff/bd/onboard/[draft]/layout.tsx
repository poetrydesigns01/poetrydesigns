/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";

// A client being set up keeps Onboarding's title on the server, which cannot know this tab's
// drafts; the page names the tab after the client once the draft is read ("Kumar home ·
// Onboarding").

export default function DraftLayout({ children }: { children: ReactNode }) {
  return children;
}
