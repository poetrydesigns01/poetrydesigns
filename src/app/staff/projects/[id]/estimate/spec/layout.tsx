/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE, SITE_NAME } from "@/app/shared-metadata";

// "Project · Spec sheet", like the project's tabs; the frame puts the project's name in place of
// "Project" once the tab's records are read. The estimate tab's plain title ends the project's
// template, so this one is written out in full.

export const metadata: Metadata = { title: { absolute: `Project · Spec sheet · ${SITE_NAME}` }, robots: PRIVATE };

export default function StaffProjectsIdEstimateSpecLayout({ children }: { children: ReactNode }) {
  return children;
}
