/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { FirmEvent } from "./firm-data";

// The order things were recorded in, for the chat. Stamps are to the minute (clock.ts stampNow),
// so a message and its reply, or a message and the read after it, can share a stamp: these keys
// keep them in the order the record holds them. Pure.

/**
 * A sort key for chat posts and reads: stamps are to the minute, so two things in the same minute
 * keep the order they were recorded in ("2026-12-14T09:00#0000042"). A post or read from the
 * sample, before the record began, comes first in its minute. Pass the post's id (a thread.read
 * is `p-<event id>`, as threadPosts names the posts it makes from events).
 */
export function recordOrder(events: FirmEvent[]): (id: string, at: string) => string {
  const index = new Map<string, number>();
  events.forEach((e, i) => index.set(e.kind === "post.added" ? e.post.id : `p-${e.id}`, i + 1));
  return (id, at) => orderKey(at, index.get(id) ?? 0);
}

/** The same key for the event at `index` (counted from 1; 0 for the sample's own, before the record). */
export function orderKey(at: string, index: number): string {
  return `${at}#${String(index).padStart(7, "0")}`;
}
