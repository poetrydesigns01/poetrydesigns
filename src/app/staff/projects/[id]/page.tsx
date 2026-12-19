/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { ProjectPage } from "@/components/role-project/project-page";
import { projectIdOf } from "./project-id";

// The project's first tab, the same for every role (Poetry, 19 Dec): the house's stages top to
// bottom, from the design to the handover, each opening in place, with what is the viewer's own
// inside it. The site sees its materials, stages and team (no money); the architect sees his
// start panels above the stages; business development, finance and the admin their own panels,
// with the project's facts folded below.
export default function Page({ params }: PageProps<"/staff/projects/[id]">) {
  return (
    <Suspense>
      <FromParams params={params} />
    </Suspense>
  );
}

async function FromParams({ params }: { params: Promise<{ id: string }> }) {
  const projectId = projectIdOf((await params).id);
  return <ProjectPage projectId={projectId} />;
}
