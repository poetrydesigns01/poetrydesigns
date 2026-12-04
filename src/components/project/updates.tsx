/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { viewerIdOf } from "@/components/register/project-switch";
import { useStaffRole } from "@/components/register/staff-shell";
import { Chat } from "@/components/thread/chat";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { projectTitle } from "@/lib/project-label";
import { backFromChat } from "./chat-panel";

// The project's chat as its own screen: the same chat the client sees, full height, with the
// staff viewer's own messages on the right and a way back to the tab it was opened from. The
// Chat button opens it below 1280 px; from 1280 px the chat also sits beside every tab.

export function ProjectUpdates({ projectId }: { projectId: ProjectId }) {
  const demo = useDemo();
  const firm = useFirm();
  const role = useStaffRole();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;

  return (
    // Padding, not margin, above: a margin would pass through the main column's top edge.
    <div className="chat-screen pt-3 lg:pt-4">
      <Chat
        projectId={projectId}
        viewer={viewerIdOf(role, demo.viewers, demo.session)}
        title={projectTitle(p, role)}
        heading="h1"
        fill="screen"
        back={{ href: backFromChat(projectId), label: "Back to the project" }}
        role={role}
      />
    </div>
  );
}
