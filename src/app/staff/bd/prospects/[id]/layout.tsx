/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { ReactNode } from "react";

// A lead keeps Under discussion's title on the server, which cannot know this tab's enquiries;
// the page names the tab after the owner once the lead is read ("Ashwin Prabhu · Under discussion").

export default function ProspectLayout({ children }: { children: ReactNode }) {
  return children;
}
