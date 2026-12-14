/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ArchitectScorePage } from "@/components/score/architect-score-page";
import type { PersonId } from "@/lib/firm-data";
import { seedFor } from "@/lib/seed";

// One architect's drawing score, its parts and the drawings behind it. The page itself checks
// who may see it: the Head Architect every architect, anyone else their own. Any id opens: an
// architect added in this tab has an id the server has never seen, and the page says plainly
// when no architect has it.

/** The sample's architects, for prerendering only (never to gate the page). */
export function generateStaticParams() {
  return seedFor("sample")
    .people.filter((p) => p.role === "architect")
    .map((p) => ({ person: p.id }));
}

export default function ArchitectScoreRoute({ params }: { params: Promise<{ person: string }> }) {
  return (
    <Suspense>
      <ScoreFromParams params={params} />
    </Suspense>
  );
}

async function ScoreFromParams({ params }: { params: Promise<{ person: string }> }) {
  let id: PersonId = (await params).person;
  try {
    id = decodeURIComponent(id);
  } catch {
    // Kept as typed: the page shows its "not found" card.
  }
  return <ArchitectScorePage person={id} />;
}
