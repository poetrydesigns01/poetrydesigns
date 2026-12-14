/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type MouseEvent } from "react";
import { usePause } from "@/components/register/recording-pause";
import { MEETING_MODE_WORDS, type MeetingSlot } from "@/lib/client-start";
import { useDemo } from "@/lib/demo-store";
import type { MeetingMode, ProjectId } from "@/lib/firm-data";
import type { MeetingView } from "@/lib/onboard";
import { Choice } from "./start-bits";

// "Book your first design meeting": at the office or on a video call, then one of the next five
// working days at 11:00 or 16:00, a row per day. "Ask for this time" records the request; the
// Project Head (else her point of contact) confirms it or picks another time. Until then she may
// ask for another time; once confirmed it stays.

const MODES: MeetingMode[] = ["office", "video"];

/** The slots by day, in order: one row per day with its two times. */
function byDay(slots: MeetingSlot[]): { day: string; words: string; slots: MeetingSlot[] }[] {
  const days: { day: string; words: string; slots: MeetingSlot[] }[] = [];
  for (const s of slots) {
    const last = days[days.length - 1];
    if (last && last.day === s.day) last.slots.push(s);
    else days.push({ day: s.day, words: s.dayWords, slots: [s] });
  }
  return days;
}

export function StartMeeting({ projectId, meeting, slots }: { projectId: ProjectId; meeting: MeetingView | null; slots: MeetingSlot[] }) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const [changing, setChanging] = useState(false);
  const [mode, setMode] = useState<MeetingMode>(meeting?.mode ?? "office");
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = pause.pending !== null;

  if (meeting && !changing) {
    const confirmed = meeting.state === "confirmed";
    return (
      <div className="grid gap-4">
        <div className={`${confirmed ? "glass-dark" : "glass-inner"} grid gap-1 p-4`}>
          <p className={`lettering ${confirmed ? "text-lime/75" : "text-ink-soft"}`}>
            {confirmed ? "Confirmed" : meeting.lapsed ? "Time passed" : "Requested"}
          </p>
          <p className={`display text-22 ${confirmed ? "" : "text-ink"}`}>{meeting.slotWords}</p>
          <p className={`text-15 ${confirmed ? "text-lime/80" : "text-ink-soft"}`}>
            {meeting.modeWords}
            {!confirmed && !meeting.lapsed && meeting.deciderFirst ? ` · waiting for ${meeting.deciderFirst}` : ""}
          </p>
        </div>
        {!confirmed && (
          <div>
            <button
              type="button"
              className="btn btn-glass"
              onClick={() => {
                setSlot(null);
                setError(null);
                setChanging(true);
              }}
            >
              {meeting.lapsed ? "Pick another time" : "Ask for another time"}
            </button>
          </div>
        )}
      </div>
    );
  }

  const send = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    if (!slot) {
      setError("Pick a time");
      return;
    }
    const chosen = slots.find((s) => s.at === slot);
    const ask = { slot, mode };
    const { requestMeeting } = demo;
    pause.start({
      what: `Design meeting, ${chosen?.words ?? ""}`,
      origin: event.currentTarget,
      commit: () => {
        const result = requestMeeting(projectId, ask.slot, ask.mode);
        if (result.ok) setChanging(false);
        else setError(result.reason === "booked" ? "Your meeting is already confirmed" : "Pick another time");
      },
    });
  };

  return (
    <div className="grid gap-5">
      <div role="group" aria-labelledby={`${id}-mode`} className="grid gap-2">
        <p id={`${id}-mode`} className="text-15 font-semibold text-ink">
          Where
        </p>
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((m) => (
            <Choice key={m} on={mode === m} onClick={() => setMode(m)} className="text-15">
              {MEETING_MODE_WORDS[m]}
            </Choice>
          ))}
        </div>
      </div>

      <div role="group" aria-labelledby={`${id}-when`} className="grid gap-2">
        <p id={`${id}-when`} className="text-15 font-semibold text-ink">
          When
        </p>
        <ul className="grid gap-2">
          {byDay(slots).map((d) => (
            <li key={d.day} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-2">
              <span className="text-17 text-ink">{d.words}</span>
              {d.slots.map((s) => (
                <Choice
                  key={s.at}
                  on={slot === s.at}
                  label={s.words}
                  onClick={() => {
                    setSlot(s.at);
                    setError(null);
                  }}
                >
                  {s.time}
                </Choice>
              ))}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" aria-disabled={busy ? true : undefined} onClick={send}>
            Ask for this time
          </button>
          {meeting && (
            <button type="button" className="btn btn-glass" onClick={() => setChanging(false)}>
              Keep it
            </button>
          )}
        </div>
        <p role="status" aria-live="polite" className="text-15">
          {error && <span className="late-text">{error}</span>}
        </p>
      </div>
    </div>
  );
}
