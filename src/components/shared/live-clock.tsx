/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useSyncExternalStore } from "react";
import { nowTime, today } from "@/lib/clock";
import { getDemoSnapshot } from "@/lib/demo-store";
import { weekdayDate } from "@/lib/format";

// The time of day in Bengaluru, where a screen shows today: "2:35 pm", or with the day
// "Saturday 12 December · 2:35 pm". It is drawn only once the page is live: the server and the
// first client pass draw nothing, so a page never wakes to a time it did not send. It reads
// again every 30 seconds, and each read takes the tab's state first, so at midnight the day
// moves on, here and on every screen (lib/demo-core.tsx read).

const TICK_MS = 30_000;

function subscribe(onTick: () => void): () => void {
  const id = window.setInterval(() => {
    getDemoSnapshot();
    onTick();
  }, TICK_MS);
  return () => window.clearInterval(id);
}

/** The clock's words now. The same text until the minute (or the day) turns, so a tick that changes nothing draws nothing. */
function wordsNow(withDay: boolean): string {
  getDemoSnapshot();
  return withDay ? `${weekdayDate(today())} · ${nowTime()}` : nowTime();
}

const noWords = () => null;

/**
 * The live clock. `withDay` puts today's date before the time; `before` is drawn ahead of it
 * only once there is a time to show (" · " after a place name), so nothing dangles before then.
 */
export function LiveClock({ withDay = false, before = "" }: { withDay?: boolean; before?: string }) {
  const words = useSyncExternalStore(subscribe, () => wordsNow(withDay), noWords);
  if (words === null) return null;
  // A plain span: the clock takes the type of the line it sits in.
  return (
    <span>
      {before}
      {words}
    </span>
  );
}
