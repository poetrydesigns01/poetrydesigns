/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { viewerIdOf } from "@/components/register/project-switch";
import { useStaffRole } from "@/components/register/staff-shell";
import { Chat } from "@/components/thread/chat";
import { ChatIcon } from "@/components/thread/icons";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { PROJECT_HREF } from "@/lib/project-routes";

// The project's shared chat with the client, beside every tab of a staff project page. Poetry
// left its place open (4 Dec), so the page has both answers: from 1280 px the chat is a panel on
// the right, always in view; below that a Chat button opens it as its own screen
// (/staff/projects/<id>/updates), with a way back to the tab it was opened from.

const WIDE = "(min-width: 1280px)";

function onWideChange(notify: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/**
 * Whether the screen has room for the side panel (1280 px). False on the server and below, so
 * the chat is only mounted, and only marks messages read, where it can be seen.
 */
export function useWideScreen(): boolean {
  return useSyncExternalStore(onWideChange, () => window.matchMedia(WIDE).matches, () => false);
}

/** The last tab opened on each project, in this browser tab. Written from effects only. */
const lastTabs = new Map<ProjectId, string>();

/** Notes the tab now open, for the chat screen's way back. Call from an effect. */
export function rememberProjectTab(projectId: ProjectId, href: string) {
  lastTabs.set(projectId, href);
}

/** Where the chat screen goes back to: the tab it was opened from, else the project's overview. */
export function backFromChat(projectId: ProjectId): string {
  return lastTabs.get(projectId) ?? PROJECT_HREF.project(projectId);
}

/** The chat as a panel on the right of the project page, from 1280 px; nothing below that. */
export function ProjectChatPanel({ projectId }: { projectId: ProjectId }) {
  const demo = useDemo();
  const role = useStaffRole();
  const wide = useWideScreen();
  return (
    // As tall as the screen less the 16 px either side the rail keeps, and held in view while
    // the tab scrolls; the messages scroll inside it.
    <div className="hidden xl:sticky xl:top-4 xl:mt-4 xl:flex xl:h-[calc(100svh-2rem)] xl:min-h-[28rem] xl:flex-col">
      {wide ? (
        <Chat
          projectId={projectId}
          viewer={viewerIdOf(role, demo.viewers, demo.session)}
          title="Team and client"
          fill="panel"
          role={role}
        />
      ) : (
        <div className="glass h-full" />
      )}
    </div>
  );
}

/** Below 1280 px: opens the chat screen, with the client's messages the team has not read. */
export function ProjectChatButton({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const unread = firm.unread(projectId, "team");
  return (
    // The wrapper hides it from 1280 px: .btn sets its own display, outside the utility layer.
    <span className="flex shrink-0 xl:hidden">
      <Link href={PROJECT_HREF.chat(projectId)} className="btn btn-glass min-h-11 gap-2 px-4 text-15">
        <ChatIcon size={20} />
        Chat
        {unread > 0 && (
          <span className="figure grid h-6 min-w-6 place-items-center rounded-full bg-rosewood px-1.5 text-13 text-lime">
            {unread}
            <span className="sr-only"> new</span>
          </span>
        )}
      </Link>
    </span>
  );
}
