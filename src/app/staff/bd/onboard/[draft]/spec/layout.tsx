/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// A draft's spec sheet. The server cannot know this tab's drafts, so the title is the sheet's
// alone; the page heads it with the client's name.

export const metadata: Metadata = { title: "Spec sheet", robots: PRIVATE };

export default function DraftSpecLayout({ children }: { children: ReactNode }) {
  return children;
}
