/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { Icon, PanelHead, type IconName } from "@/components/site/site-kit";
import { whenWords } from "@/components/role-project/role-kit";
import type { NotificationView } from "@/lib/inboxes";

// What happened on the person's houses and what waits, newest first, one line each opening where
// it is (firm.notificationsFor). Poetry, 19 Dec: it moved from the project screen to Today for
// the site and the architects, across every house the person holds. No money in it.

export const TOPIC_ICON: Record<NotificationView["topic"], IconName> = {
  drawing: "sheet",
  change: "pencil",
  instruction: "send",
  material: "truck",
  photos: "camera",
  stage: "hammer",
  task: "calendar",
};

/** The latest few, newest first: one line each, opening where it is. */
export function Notifications({ items, title = "Notifications" }: { items: NotificationView[]; title?: string }) {
  const id = useId();
  return (
    <section className="glass grid content-start gap-1 p-2 sm:p-3" aria-labelledby={id}>
      <PanelHead id={id} title={title} icon="bell" count={items.length > 0 ? items.length : undefined} />
      {items.length === 0 ? (
        <p className="px-2 pb-1 text-15 text-ink-soft">Nothing new</p>
      ) : (
        <ul className="grid gap-0.5">
          {items.map((n) => (
            <li key={n.id}>
              <Link href={n.href} className="flex min-h-12 items-start gap-2.5 rounded-xl px-2 py-2 hover:bg-white/50">
                <span className="role-dot" data-tone={n.tone}>
                  <Icon name={TOPIC_ICON[n.topic]} className="size-4" />
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="line-clamp-2 text-15 text-ink">
                    {n.words}
                    {n.projectName ? <span className="text-ink-soft"> · {n.projectName}</span> : null}
                  </span>
                  {n.detail && <span className="truncate text-13 text-ink-soft">{n.detail}</span>}
                </span>
                <span className="shrink-0 pt-0.5 text-13 text-ink-soft">{whenWords(n.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
