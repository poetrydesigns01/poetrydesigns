/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MISSING_TITLE } from "@/app/shared-metadata";
import { DRAFT_IDS } from "@/lib/firm";
import { projects, seedDrafts, type DraftId } from "@/lib/firm-data";

// A workspace being set up is named as its board heads it before anything is typed: the
// project's name, or "New project".

export async function generateMetadata({ params }: { params: Promise<{ draft: string }> }): Promise<Metadata> {
  const { draft } = await params;
  if (!DRAFT_IDS.includes(draft as DraftId)) return { title: MISSING_TITLE };
  // A seeded draft with a client is named as the board names it: "Bhandari home".
  const surname = seedDrafts.find((d) => d.id === draft)?.step1?.clients[0]?.split(" ").slice(-1)[0];
  const name = projects.find((p) => p.id === draft)?.name ?? (surname ? `${surname} home` : "New project");
  return { title: `${name} · Onboarding` };
}

export default function DraftLayout({ children }: { children: ReactNode }) {
  return children;
}
