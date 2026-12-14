/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRIVATE } from "@/app/shared-metadata";

// One architect's drawings page (their score for seniors and the admin; due dates and delays for
// a junior). The title does not wait on the address, so every one reads "Drawings"; the page
// names the architect.

export const metadata: Metadata = { title: "Drawings", robots: PRIVATE };

export default function ArchitectScoreLayout({ children }: { children: ReactNode }) {
  return children;
}
