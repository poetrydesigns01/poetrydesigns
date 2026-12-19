/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectMoney } from "@/components/project/money";
import { MoneyOnly } from "@/components/project/project-frame";
import { projectIdOf } from "../project-id";

// Money in and money out, the margin so far and the cash position, the instalments read only
// (each opens its stage's Money tab, where the money is worked, Poetry 19 Dec), and what belongs
// to no stage: the sign-up, the architect fees and the hours bought. Finance and admin only.
export default function Page({ params }: PageProps<"/staff/projects/[id]/money">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return (
    <MoneyOnly>
      <ProjectMoney projectId={projectId} />
    </MoneyOnly>
  );
}
