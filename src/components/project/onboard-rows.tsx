/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { inviteUrl, reminderMessage, whatsAppLink } from "@/lib/clean-start";
import { stampNow } from "@/lib/clock";
import { MEETING_MODE_WORDS, MEETING_DAYS, meetingSlots } from "@/lib/client-start";
import { MEETING_PROBLEM_WORDS, useDemo, useFirm } from "@/lib/demo-store";
import type { AttentionItem } from "@/lib/desk";
import type { Firm } from "@/lib/firm";
import type { MeetingMode, PersonId, ProjectId } from "@/lib/firm-data";
import { meetingRowId, signInNudgeKey, type SignInNudgeView } from "@/lib/onboard";

// The buttons on the new-client rows of a staff Today, answered in the row:
// - "<First> hasn't signed in": Remind on WhatsApp (opens WhatsApp with a short reminder and her
//   link at once, and records the reminder after the five-second pause; Cancel drops only the
//   record) and Copy link.
// - "Confirm <First>'s design meeting": Confirm, or Pick another time (which counts as confirmed).
// The "Confirm the team" row needs no button: it opens the panel on the project page.
// The buttons sit on their own line under the row's words, so a phone keeps the words whole.

const noSubscribe = () => () => {};

/** The site's address once the page is in the browser ("" on the server, so nothing mismatches). */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );
}

/** A phone WhatsApp can take: ten digits or more. */
function hasPhone(phone: string): boolean {
  return phone.replace(/\D/g, "").length >= 10;
}

/** Remind on WhatsApp and Copy link, for a client who has not signed in. */
export function SignInNudgeActions({ nudge, me, className = "" }: { nudge: SignInNudgeView; me: PersonId; className?: string }) {
  const demo = useDemo();
  const pause = usePause();
  const origin = useOrigin();
  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  const url = inviteUrl(nudge, origin);
  const mayRemind = demo.mayRemind(nudge.personId, me);
  const what = `Reminder to ${nudge.first}`;

  const remind = (event: MouseEvent<HTMLAnchorElement>) => {
    // The link opens WhatsApp at once (the anchor's own job); the record waits for the pause.
    // A second press while this reminder is still pausing opens WhatsApp again but records once.
    if (pause.pending?.what === what) return;
    const { remindInvite } = demo;
    pause.start({ verb: "Recording", what, origin: event.currentTarget, commit: () => remindInvite(nudge.personId, me) });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className={`col-span-2 flex flex-wrap items-center gap-2 px-3 pb-2.5 ${className}`}>
      {mayRemind && hasPhone(nudge.phone) && (
        <a
          className="btn btn-glass btn-sm"
          href={whatsAppLink(nudge.phone, reminderMessage(nudge, url))}
          target="_blank"
          rel="noopener noreferrer"
          onClick={remind}
        >
          Remind on WhatsApp
        </a>
      )}
      <button type="button" className="btn btn-glass btn-sm" onClick={copy}>
        {copied === "done" ? "Copied" : "Copy link"}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied === "done" ? "Link copied." : copied === "failed" ? "Could not copy the link." : ""}
      </span>
      {copied === "failed" && <span className="text-13 text-ink-soft">Could not copy</span>}
    </div>
  );
}

/**
 * Confirm and Pick another time for a house's first design meeting. With `confirm` false only
 * Pick another time shows (a meeting already confirmed may still move). Renders nothing for
 * someone who may not answer.
 */
export function MeetingActions({
  projectId,
  me,
  confirm = true,
  className = "",
}: {
  projectId: ProjectId;
  me: PersonId;
  confirm?: boolean;
  className?: string;
}) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const meeting = firm.designMeeting(projectId);
  // Ten working days from the tab's day, as the store offers them; the asked-for slot is left out.
  const slots = meetingSlots(firm.today, MEETING_DAYS * 2).filter((s) => s.at !== meeting?.slot);
  const [slot, setSlot] = useState(slots[0]?.at ?? "");
  const [mode, setMode] = useState<MeetingMode>(meeting?.mode ?? "office");
  const [error, setError] = useState("");
  if (!meeting || !demo.mayDecideMeeting(projectId, me)) return null;
  const busy = pause.pending !== null;
  const chosen = slots.some((s) => s.at === slot) ? slot : (slots[0]?.at ?? "");

  const run = (event: MouseEvent<HTMLButtonElement>, what: string, commit: () => { ok: boolean; reason?: string }) => {
    if (busy) return;
    setError("");
    pause.start({
      what,
      origin: event.currentTarget,
      commit: () => {
        const r = commit();
        if (!r.ok && r.reason) {
          setError(MEETING_PROBLEM_WORDS[r.reason as keyof typeof MEETING_PROBLEM_WORDS] ?? "");
          // The time went by before it was confirmed: the picker opens with the problem in it.
          if (r.reason === "slot") setOpen(true);
        } else setOpen(false);
      },
    });
  };

  return (
    <div className={`col-span-2 grid gap-3 px-3 pb-2.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        {confirm && meeting.state === "requested" && !meeting.lapsed && (
          <button
            ref={confirmRef}
            type="button"
            className="btn btn-glass btn-sm"
            aria-disabled={busy ? true : undefined}
            onClick={(event) => {
              // A time earlier today that has already gone cannot be confirmed (the store refuses
              // it too): open the picker with the reason at once rather than after the pause.
              if (busy) return;
              if (meeting.slot <= stampNow()) {
                setError("That time has passed. Pick another.");
                setOpen(true);
                return;
              }
              const { confirmMeeting } = demo;
              run(event, `${meeting.clientFirst}'s design meeting, ${meeting.slotWords}, confirmed`, () => confirmMeeting(projectId, me));
            }}
          >
            Confirm
          </button>
        )}
        <button
          type="button"
          className="btn btn-glass btn-sm"
          aria-expanded={open}
          aria-controls={`${id}-pick`}
          onClick={() => {
            if (open && busy) pause.cancel();
            setOpen(!open);
          }}
        >
          {open ? "Close" : "Pick another time"}
        </button>
      </div>
      {open && (
        <div id={`${id}-pick`} className="glass-inner grid gap-3 p-3">
          <label className="grid gap-1.5">
            <span className="text-15 font-semibold">New time</span>
            <select className={field} value={chosen} onChange={(e) => setSlot(e.target.value)}>
              {slots.map((s) => (
                <option key={s.at} value={s.at}>
                  {s.words}
                </option>
              ))}
            </select>
          </label>
          <ChipGroup label="Where" columns={2}>
            {(Object.keys(MEETING_MODE_WORDS) as MeetingMode[]).map((m) => (
              <Chip key={m} pressed={mode === m} onClick={() => setMode(m)}>
                {MEETING_MODE_WORDS[m]}
              </Chip>
            ))}
          </ChipGroup>
          {error && (
            <p className="late-text text-15" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm justify-self-start"
            aria-disabled={busy || !chosen ? true : undefined}
            onClick={(event) => {
              if (!chosen) return;
              const { moveMeeting } = demo;
              const words = slots.find((s) => s.at === chosen)?.words ?? chosen;
              run(event, `${meeting.clientFirst}'s design meeting, moved to ${words}`, () => moveMeeting(projectId, chosen, mode, me));
            }}
          >
            Confirm this time
          </button>
        </div>
      )}
      {!open && error && (
        <p className="late-text text-15" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * For an `AttentionList` action: the buttons of a new-client row ("signin:", "meeting:"), or
 * null for any other row (the caller then tries its own).
 */
export function onboardRowAction(firm: Firm, item: Pick<AttentionItem, "id" | "projectId">, me: PersonId): ReactNode | null {
  const key = signInNudgeKey(item);
  if (key) {
    const nudge = firm.signInNudges.find((n) => n.personId === key.personId && n.projectId === key.projectId);
    return nudge ? <SignInNudgeActions nudge={nudge} me={me} /> : null;
  }
  if (meetingRowId(item) && item.projectId) {
    const meeting = firm.designMeeting(item.projectId);
    return meeting?.state === "requested" ? <MeetingActions projectId={item.projectId} me={me} /> : null;
  }
  return null;
}

/** Whether a Today row is one of the new-client rows that carry their own buttons. */
export function isOnboardRow(item: Pick<AttentionItem, "id">): boolean {
  return !!signInNudgeKey(item) || !!meetingRowId(item);
}
