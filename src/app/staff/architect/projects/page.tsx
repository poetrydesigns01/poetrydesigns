/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { ProjectsHome } from "@/components/projects-home/projects-home";

// The first page after signing in: the projects this person holds, as pictures. Picking one opens Today for it.
export default function ArchitectProjectsPage() {
  return <ProjectsHome role="architect" />;
}
