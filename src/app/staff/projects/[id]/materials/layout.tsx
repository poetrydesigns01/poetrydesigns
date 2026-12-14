/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

// The tab's name, after the project's (see the project layout); the page draws the rest. The
// address keeps /materials; the tab is the house's Specification sheet (Poetry, 12 Dec).

export const metadata: Metadata = { title: "Specification sheet" };

export default function StaffProjectsIdMaterialsLayout({ children }: { children: ReactNode }) {
  return children;
}
