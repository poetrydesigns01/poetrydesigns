/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { titled } from "@/app/shared-metadata";

// Names the screen in the browser tab and in history, as the menu does ("Today"); the page
// draws the rest.

export const metadata: Metadata = { title: titled("Today") };

export default function StaffArchitectLayout({ children }: { children: ReactNode }) {
  return children;
}
