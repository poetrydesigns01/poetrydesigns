/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { viewerIdOf } from "@/components/register/project-switch";
import { useStaffRole } from "@/components/register/staff-shell";
import { Chat } from "@/components/thread/chat";
import { CameraIcon, ChatIcon } from "@/components/thread/icons";
import { SiteFeed } from "@/components/thread/site-feed";
import { useDemo, useFirm, useSeesClientChat, useSeesSiteFeed } from "@/lib/demo-store";
import type { PersonId, ProjectId, StaffRole } from "@/lib/firm-data";
import { PROJECT_HREF } from "@/lib/project-routes";

// Beside every tab of a staff project page: the client chat for the people in it (the admin,
// business development, the house's architects), the site updates feed for the site (the
// Project Manager and the project engineers: the photos and videos the site team posted, no
// text box), and both behind a two-way switch for those who read both (the house's architects,
// the admin). Finance gets neither (Poetry, 12 Dec). From 1280 px it is a panel on the right,
// always in view; below that a button opens it as its own screen (/staff/projects/<id>/updates),
// with a way back to the tab it was opened from.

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
function useWideScreen(): boolean {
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

/** Which of the two this viewer reads on a house: the client chat, the site updates, both or neither. */
export type ProjectFeeds = { chat: boolean; site: boolean; viewer: PersonId; role: StaffRole };

/** The client chat (useSeesClientChat) and the site updates (useSeesSiteFeed) for this tab's viewer on a house. */
export function useProjectFeeds(projectId: ProjectId): ProjectFeeds {
  const demo = useDemo();
  const role = useStaffRole();
  const chat = useSeesClientChat(projectId);
  const site = useSeesSiteFeed();
  const viewer = viewerIdOf(role, demo.session);
  return { chat, site, viewer, role };
}

/** The two-way switch for those who read both: the client chat, or the site updates. */
export function FeedSwitch({ value, onChange }: { value: "chat" | "site"; onChange: (value: "chat" | "site") => void }) {
  const options: { value: "chat" | "site"; label: string }[] = [
    { value: "chat", label: "Client chat" },
    { value: "site", label: "Site updates" },
  ];
  return (
    <div className="grid grid-cols-2 gap-1 rounded-full bg-white/40 p-1" role="group" aria-label="Show">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 cursor-pointer rounded-full px-3 text-15 ${value === o.value ? "bg-rosewood font-semibold text-lime" : "text-ink hover:bg-white/60"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The panel on the right of the project page, from 1280 px; nothing below that, and nothing for finance. */
export function ProjectChatPanel({ projectId }: { projectId: ProjectId }) {
  const feeds = useProjectFeeds(projectId);
  const wide = useWideScreen();
  const [mode, setMode] = useState<"chat" | "site">("chat");
  if (!feeds.chat && !feeds.site) return null;
  const both = feeds.chat && feeds.site;
  const showing = both ? mode : feeds.chat ? "chat" : "site";
  const aside = both ? <FeedSwitch value={showing} onChange={setMode} /> : undefined;
  return (
    // As tall as the screen less the 16 px either side the rail keeps, and held in view while
    // the tab scrolls; the messages scroll inside it. The panel sticks inside a column that
    // reaches down through the staff column's 64 px foot (.staff-main), so at the end of the
    // page it still has the screen's height to stand in and its head never slides off the top.
    <div className="hidden xl:-mb-16 xl:block xl:self-stretch">
      <div className="xl:sticky xl:top-4 xl:mt-4 xl:flex xl:h-[calc(100svh-2rem)] xl:min-h-[28rem] xl:flex-col">
        {wide ? (
          showing === "chat" ? (
            <Chat projectId={projectId} viewer={feeds.viewer} title="Team and client" fill="panel" role={feeds.role} aside={aside} />
          ) : (
            <SiteFeed projectId={projectId} role={feeds.role} fill="panel" aside={aside} />
          )
        ) : (
          <div className="glass h-full" />
        )}
      </div>
    </div>
  );
}

/**
 * Below 1280 px: opens the screen. "Chat", with the client's messages the team has not read,
 * for those in the client chat; "Site updates" for the site; nothing for finance.
 */
export function ProjectChatButton({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const feeds = useProjectFeeds(projectId);
  if (!feeds.chat && !feeds.site) return null;
  const unread = feeds.chat ? firm.unread(projectId, "team") : 0;
  return (
    // The wrapper hides it from 1280 px: .btn sets its own display, outside the utility layer.
    <span className="flex shrink-0 xl:hidden">
      <Link href={PROJECT_HREF.chat(projectId)} className="btn btn-glass min-h-11 gap-2 px-4 text-15">
        {feeds.chat ? <ChatIcon size={20} /> : <CameraIcon size={20} />}
        {feeds.chat ? "Chat" : "Site updates"}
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
