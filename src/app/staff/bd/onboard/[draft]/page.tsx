/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { DraftPage } from "@/components/bd/draft";
import { DRAFT_IDS } from "@/lib/firm";

/** A few drafts are built ahead; any other id opens too, and an unknown one shows a "not found" card. */
export function generateStaticParams() {
  return DRAFT_IDS.map((draft) => ({ draft }));
}

// Business development, one client's workspace being set up in four steps.
export default function BdDraftPage({ params }: PageProps<"/staff/bd/onboard/[draft]">) {
  return (
    <Suspense>
      <DraftFromParams params={params} />
    </Suspense>
  );
}

async function DraftFromParams({ params }: { params: Promise<{ draft: string }> }) {
  const { draft } = await params;
  return <DraftPage id={draft} />;
}
