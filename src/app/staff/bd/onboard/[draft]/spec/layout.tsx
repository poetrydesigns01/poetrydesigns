/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MISSING_TITLE, PRIVATE, SITE_NAME } from "@/app/shared-metadata";
import { DRAFT_IDS } from "@/lib/firm";
import { projects, type DraftId } from "@/lib/firm-data";

// A draft's spec sheet is named after the workspace being set up, as its board heads it.

export async function generateMetadata({ params }: { params: Promise<{ draft: string }> }): Promise<Metadata> {
  const { draft } = await params;
  if (!DRAFT_IDS.includes(draft as DraftId)) return { title: MISSING_TITLE, robots: PRIVATE };
  const name = projects.find((p) => p.id === draft)?.name ?? "New project";
  return { title: { absolute: `${name} · Spec sheet · ${SITE_NAME}` }, robots: PRIVATE };
}

export default function DraftSpecLayout({ children }: { children: ReactNode }) {
  return children;
}
