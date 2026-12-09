/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { ProfitTable } from "@/components/admin/profit-table";
import { ProjectsHome } from "@/components/projects-home/projects-home";

// The first page after signing in: every project as a picture to pick, then the profit view
// (margin so far and cash, before GST) under its own heading, once a project has opened.
export default function AdminProjectsPage() {
  return <ProjectsHome role="admin" below={<ProfitTable />} />;
}
