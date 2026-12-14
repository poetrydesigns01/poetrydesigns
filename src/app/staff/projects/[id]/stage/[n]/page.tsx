/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { RoleStageScreen } from "@/components/role-project/stage-screen";
import { projectIdOf } from "../../project-id";

// One construction stage's own screen: its photos, its drawings, ordering its materials and its
// work (tasks, instructions, client changes, completing it). The project's layout above draws
// the frame; the house's ids come from there, the stage numbers 1 to 10 from here.

/** The construction stages. */
const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function generateStaticParams() {
  return STAGES.map((n) => ({ n: String(n) }));
}

export default function StagePage({ params }: { params: Promise<{ id: string; n: string }> }) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  return <RoleStageScreen projectId={projectIdOf(id)} n={/^\d+$/.test(n) ? Number(n) : Number.NaN} />;
}
