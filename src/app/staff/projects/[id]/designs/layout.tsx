/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// The tab's name, after the project's (see the project layout); the page draws the rest. The
// old Designs address shows the Drawings tab, so it carries that name.

export const metadata: Metadata = { title: "Drawings", robots: PRIVATE };

export default function StaffProjectsIdDesignsLayout({ children }: { children: ReactNode }) {
  return children;
}
