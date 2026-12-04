/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// The tab's name, after the project's (see the project layout); the page draws the rest. The
// revised pricing tab joined this one (/pricing redirects here, next.config.ts).

export const metadata: Metadata = { title: "Estimate", robots: PRIVATE };

export default function StaffProjectsIdEstimateLayout({ children }: { children: ReactNode }) {
  return children;
}
