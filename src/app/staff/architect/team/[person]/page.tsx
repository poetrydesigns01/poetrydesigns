/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchitectScorePage } from "@/components/score/architect-score-page";
import { people, type PersonId } from "@/lib/firm-data";

// One architect's drawing score, its parts and the drawings behind it. The page itself checks
// who may see it: the Head Architect every architect, anyone else their own.
const PERSON_ID = /^[a-z][a-z0-9-]{0,80}$/;

export function generateStaticParams() {
  return people.filter((p) => p.role === "architect").map((p) => ({ person: p.id }));
}

export default function ArchitectScoreRoute({ params }: { params: Promise<{ person: string }> }) {
  return (
    <Suspense>
      <ScoreFromParams params={params} />
    </Suspense>
  );
}

async function ScoreFromParams({ params }: { params: Promise<{ person: string }> }) {
  const id = (await params).person;
  if (!PERSON_ID.test(id)) notFound();
  return <ArchitectScorePage person={id as PersonId} />;
}
