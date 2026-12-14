/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { Suspense } from "react";
import { AdminProjects } from "@/components/admin/admin-projects";

// The first page after signing in: every project as a picture to pick, then the profit view
// (margin so far and cash, before GST) under its own heading, once a project has opened. While
// nothing runs yet, the "Get Poetry ready" checklist; `?add=running` adds a running project.
export default function AdminProjectsPage() {
  return (
    <Suspense>
      <AdminProjects />
    </Suspense>
  );
}
