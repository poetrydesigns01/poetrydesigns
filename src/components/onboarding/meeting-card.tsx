/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId } from "react";
import { ArrowIcon } from "@/components/client-home/icons";
import { CLIENT_START_HREF } from "@/lib/client-start";
import type { MeetingView } from "@/lib/onboard";

// "Your first meeting" on the client's home: the day and time, where (the office or a video
// call) and where it stands (Requested, Confirmed), with "Moved by Vikram" when the Project
// Head picked another time. It stays until the meeting day has gone by, so the meeting is never
// lost once her getting-started list is done. A time she asked for that went by unconfirmed
// leads back to the list to pick another. A client with no such meeting (the sample's) sees
// nothing.

export function FirstMeetingCard({ meeting }: { meeting: MeetingView | null }) {
  const id = useId();
  if (!meeting) return null;
  const confirmed = meeting.state === "confirmed";
  if (confirmed && meeting.past) return null;
  // Asked for and never answered, on a house past design: there is no first meeting to pick now.
  if (!confirmed && meeting.closed) return null;
  const soft = confirmed ? "text-lime/75" : "text-ink-soft";
  return (
    <section aria-labelledby={`${id}-title`} className={`${confirmed ? "glass-dark" : "glass"} grid gap-2 p-5 sm:p-6`}>
      <h2 id={`${id}-title`} className={`lettering ${soft}`}>
        Your first meeting
      </h2>
      <p className={`display text-32 leading-tight ${confirmed ? "" : "text-ink"}`}>{meeting.slotWords}</p>
      <p className="flex flex-wrap items-center gap-1.5">
        <span className="glass-chip">{meeting.modeWords}</span>
        <span className={`glass-chip ${confirmed ? "chip-done" : meeting.lapsed ? "chip-late" : "chip-waiting"}`}>
          {confirmed ? "Confirmed" : meeting.lapsed ? "Time passed" : "Requested"}
        </span>
        {confirmed && meeting.moved && meeting.movedByFirst && <span className="glass-chip chip-progress">Moved by {meeting.movedByFirst}</span>}
      </p>
      {meeting.lapsed && (
        <Link href={CLIENT_START_HREF} className="btn btn-glass mt-1 gap-2 justify-self-start">
          Pick another time
          <ArrowIcon />
        </Link>
      )}
    </section>
  );
}
