/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE, titled } from "@/app/shared-metadata";

// Names the screen in the browser tab and in history, like the other site screens; the page draws the rest.

export const metadata: Metadata = { title: titled("Drawings · Site"), robots: PRIVATE };

export default function StaffSiteDrawingsLayout({ children }: { children: ReactNode }) {
  return children;
}
