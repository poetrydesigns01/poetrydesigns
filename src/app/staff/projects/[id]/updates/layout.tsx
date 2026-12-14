/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// The updates screen's name, after the project's (see the project layout); the page draws the rest.

export const metadata: Metadata = { title: "Updates", robots: PRIVATE };

export default function StaffProjectsIdUpdatesLayout({ children }: { children: ReactNode }) {
  return children;
}
