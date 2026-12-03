/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MISSING_TITLE, PRIVATE, SITE_NAME } from "@/app/shared-metadata";
import { DRAFT_IDS } from "@/lib/firm";
import { projects, seedDrafts, type DraftId } from "@/lib/firm-data";

// A draft's spec sheet is named after the workspace being set up, as its board heads it.

export async function generateMetadata({ params }: { params: Promise<{ draft: string }> }): Promise<Metadata> {
  const { draft } = await params;
  if (!DRAFT_IDS.includes(draft as DraftId)) return { title: MISSING_TITLE, robots: PRIVATE };
  // A seeded draft with a client is named as the board names it: "Bhandari home".
  const surname = seedDrafts.find((d) => d.id === draft)?.step1?.clients[0]?.split(" ").slice(-1)[0];
  const name = projects.find((p) => p.id === draft)?.name ?? (surname ? `${surname} home` : "New project");
  return { title: { absolute: `${name} · Spec sheet · ${SITE_NAME}` }, robots: PRIVATE };
}

export default function DraftSpecLayout({ children }: { children: ReactNode }) {
  return children;
}
