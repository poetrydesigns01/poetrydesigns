/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectDrawings } from "@/components/drawings/project-drawings";
import { projectIdOf } from "../project-id";

// The house's drawings: the client's design sheets, then the construction drawings stage by
// stage, with accept, flag back, questions and the way to each stage screen.
export default function Page({ params }: PageProps<"/staff/projects/[id]/drawings">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectDrawings projectId={projectId} />;
}
