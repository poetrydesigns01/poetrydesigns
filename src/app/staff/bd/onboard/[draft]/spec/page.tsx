/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DraftSpecSheet } from "@/components/specs/spec-sheet";
import { DRAFT_IDS } from "@/lib/firm";
import type { DraftId } from "@/lib/firm-data";

export function generateStaticParams() {
  return DRAFT_IDS.map((draft) => ({ draft }));
}

// Business development, the spec a workspace being set up is priced on.
export default function BdDraftSpecPage({ params }: PageProps<"/staff/bd/onboard/[draft]/spec">) {
  return (
    <Suspense>
      <DraftFromParams params={params} />
    </Suspense>
  );
}

async function DraftFromParams({ params }: { params: Promise<{ draft: string }> }) {
  const { draft } = await params;
  if (!DRAFT_IDS.includes(draft as DraftId)) notFound();
  return <DraftSpecSheet draftId={draft as DraftId} />;
}
