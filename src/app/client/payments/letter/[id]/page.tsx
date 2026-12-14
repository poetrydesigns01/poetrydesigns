/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { DemandLetter } from "./demand-letter";

// Instalments 1 to 10 can each have a letter, including one raised in this tab, so each has its
// page; so has the sign-up (0), whose letter is raised only for the rest of it after a part came
// in at booking. A letter not raised yet says so; any other address says the letter is not found.
const INSTALMENTS = Array.from({ length: 11 }, (_, i) => i);

export function generateStaticParams() {
  return INSTALMENTS.map((n) => ({ id: String(n) }));
}

export default function DemandLetterPage({ params }: PageProps<"/client/payments/letter/[id]">) {
  return (
    <Suspense>
      <LetterFromParams params={params} />
    </Suspense>
  );
}

async function LetterFromParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = /^\d+$/.test(id) ? Number(id) : -1;
  return <DemandLetter n={INSTALMENTS.includes(n) ? n : -1} />;
}
