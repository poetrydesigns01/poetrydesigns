/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/admin/glass-kit";
import { NotOnYourScreens } from "@/components/site-changes/change-bits";
import { Chat } from "@/components/thread/chat";
import { SiteFeed } from "@/components/thread/site-feed";
import { useFirm } from "@/lib/demo-store";
import type { ProjectId } from "@/lib/firm-data";
import { projectTitle } from "@/lib/project-label";
import { backFromChat, FeedSwitch, useProjectFeeds } from "./chat-panel";

// The project's updates as their own screen (the button below 1280 px opens it; from 1280 px
// they also sit beside every tab), full height, with a way back to the tab it was opened from:
// the client chat for the people in it (the viewer's own messages on the right), the site
// updates feed for the site (photos and videos, no text box), a switch for those who read both,
// and for finance a plain card: neither is theirs (Poetry, 12 Dec).

export function ProjectUpdates({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const feeds = useProjectFeeds(projectId);
  const [mode, setMode] = useState<"chat" | "site">("chat");
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const back = { href: backFromChat(projectId), label: "Back to the project" };

  if (!feeds.chat && !feeds.site) {
    return (
      <div className="pt-3 lg:pt-4">
        <Link href={back.href} className="link inline-flex min-h-11 items-center gap-1.5 text-15 text-ink-soft">
          <Icon name="arrow" className="size-4 rotate-180" />
          {back.label}
        </Link>
        <NotOnYourScreens words="The client chat is for the client, the architects, business development and the office. Site photos are for the site team." />
      </div>
    );
  }

  const both = feeds.chat && feeds.site;
  const showing = both ? mode : feeds.chat ? "chat" : "site";
  const aside = both ? <FeedSwitch value={showing} onChange={setMode} /> : undefined;
  const title = projectTitle(p, feeds.role);

  return (
    // Padding, not margin, above: a margin would pass through the main column's top edge.
    <div className="chat-screen pt-3 lg:pt-4">
      {showing === "chat" ? (
        <Chat projectId={projectId} viewer={feeds.viewer} title={title} heading="h1" fill="screen" back={back} role={feeds.role} aside={aside} />
      ) : (
        <SiteFeed projectId={projectId} role={feeds.role} title={`${title} · Site updates`} heading="h1" fill="screen" back={back} aside={aside} />
      )}
    </div>
  );
}
