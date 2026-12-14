/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE, titled } from "@/app/shared-metadata";

// An estimate on paper. The server cannot know this tab's projects, so the title is the place
// alone; the page names the tab after the project once it is read ("Kumar home · Estimate").

export const metadata: Metadata = { title: titled("Estimate"), robots: PRIVATE };

export default function EstimateLayout({ children }: { children: ReactNode }) {
  return children;
}
