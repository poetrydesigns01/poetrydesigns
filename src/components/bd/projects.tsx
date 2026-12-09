/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { ProjectsHome } from "@/components/projects-home/projects-home";
import { BdLeadStrip } from "./lead-strip";

// Business development's first page. The board's top line counts only what the person has to
// chase: new leads (each with where it came from) and follow-ups due, listed right under it.
// Then the projects they hold, as pictures, each with the figure of what waits on them there.
// The Business Head sees every project and hands one to an executive from its card.

export function BdProjects() {
  return <ProjectsHome role="bd" lead={<BdLeadStrip />} />;
}
