/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// One person's appraisal. The title does not wait on the address, so every report reads
// "Appraisal"; the report itself checks the id and names the person.

export const metadata: Metadata = { title: "Appraisal", robots: PRIVATE };

export default function AdminAppraisalLayout({ children }: { children: ReactNode }) {
  return children;
}
