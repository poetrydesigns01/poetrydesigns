/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { DraftSpecPage } from "@/components/bd/draft-spec";
import { DRAFT_IDS } from "@/lib/firm";

/** A few drafts are built ahead; any other id opens too, and an unknown one shows a "not found" card. */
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
  return <DraftSpecPage id={draft} />;
}
