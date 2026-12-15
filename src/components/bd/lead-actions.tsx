/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState } from "react";
import { IconArrow, IconCheck, rowBtn } from "@/components/architect/glass-ui";
import { useOnHidden, usePause } from "@/components/register/recording-pause";
import type { LeadContactHow } from "@/lib/bd-data";
import { useDemo, useFirm } from "@/lib/demo-store";
import { LEAD_CONTACT_WORDS } from "@/lib/prospects";
import { useMe } from "./prospect-bits";

// What is done to a lead from its row or its page: the Business Head gives a new lead to an
// executive, and whoever holds it (or the Business Head) logs a contact, which ends "new" and
// restarts the follow-up clock. Each waits in the pause first; the store refuses anyone else.

/**
 * The small action on a lead's row in the strip: 44 px tall, 15 px words, so two of them leave
 * the row its name and time. Drawn with utilities alone (the .btn rules would set its size).
 * A lead's own page uses the usual row button.
 */
const PILL =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/70 bg-white/55 px-3 text-15 font-semibold text-ink hover:bg-white/85 aria-disabled:cursor-default aria-disabled:opacity-60";

/** Who a lead can be given to, as this tab may do it: nobody unless the Business Head is looking at a new lead. */
export function useAssignOptions(prospectId: string) {
  const firm = useFirm();
  const demo = useDemo();
  const me = useMe();
  return firm.people.filter((p) => p.role === "bd" && p.active && demo.mayAssignLead(prospectId, p.id, me));
}

/**
 * Give a new lead to someone else in business development. One person to give it to: one
 * button ("Kavya", or "Take" for the Business Head himself). Several: "Assign" opens their
 * names under the row (the names span the parent grid, so render this straight into a grid).
 * Nothing for anyone who may not assign. `compact` is the strip's small pill, which says only
 * the name; on the lead's own page the button says "Give to Kavya".
 */
export function AssignLead({
  prospectId,
  owner,
  compact = false,
  className = "",
}: {
  prospectId: string;
  owner: string;
  compact?: boolean;
  className?: string;
}) {
  const demo = useDemo();
  const me = useMe();
  const pause = usePause();
  const id = useId();
  const [open, setOpen] = useState(false);
  useOnHidden(() => setOpen(false));

  const options = useAssignOptions(prospectId);
  if (options.length === 0) return null;
  const busy = pause.pending !== null;
  const look = compact ? PILL : rowBtn;

  const give = (to: (typeof options)[number], origin: HTMLElement) => {
    if (busy) return;
    const { assignLead } = demo;
    pause.start({
      what: `${owner} to ${to.first}`,
      origin,
      commit: () => {
        assignLead(prospectId, to.id, me);
        setOpen(false);
      },
    });
  };

  if (options.length === 1) {
    const to = options[0];
    const mine = to.id === me;
    return (
      <button
        type="button"
        className={`${look} ${className}`}
        aria-label={mine ? `Take ${owner} yourself` : `Give ${owner} to ${to.name}`}
        aria-disabled={busy || undefined}
        onClick={(event) => give(to, event.currentTarget)}
      >
        <IconArrow />
        {mine ? (compact ? "Take" : "Take this lead") : compact ? to.first : `Give to ${to.first}`}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`${look} ${className}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Assign ${owner}`}
        onClick={() => setOpen(!open)}
      >
        <IconArrow />
        {compact ? "Assign" : "Give to"}
      </button>
      {open && (
        <div id={id} role="group" aria-label={`Give ${owner} to`} className="enter-row col-span-full flex flex-wrap gap-2 px-2 pb-2">
          {options.map((to) => (
            <button key={to.id} type="button" className={look} aria-disabled={busy || undefined} onClick={(event) => give(to, event.currentTarget)}>
              {to.id === me ? "Me" : to.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** The button's words: what pressing it does ("Log call"), not a status ("Called"). */
const LOG_WORDS: Record<LeadContactHow, string> = { call: "Log call", message: "Log message", visit: "Log meeting" };

/**
 * Log a contact with a lead: a call by default, or a message / a meeting. The first one logged
 * ends "new"; any one restarts the follow-up clock. Nothing for anyone who may not log it.
 * `compact` is the strip's small pill. `note`, when given, goes with it (what was said).
 */
export function LogContact({
  prospectId,
  owner,
  how = "call",
  compact = false,
  className = "",
  note,
  onLogged,
}: {
  prospectId: string;
  owner: string;
  how?: LeadContactHow;
  compact?: boolean;
  className?: string;
  note?: string;
  onLogged?: () => void;
}) {
  const firm = useFirm();
  const demo = useDemo();
  const me = useMe();
  const pause = usePause();
  if (!firm.canContactLead(prospectId, me)) return null;
  const busy = pause.pending !== null;
  const words = LOG_WORDS[how];
  return (
    <button
      type="button"
      className={`${compact ? PILL : rowBtn} ${className}`}
      aria-label={`${words}, ${owner}`}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (busy) return;
        const { logLeadContact } = demo;
        pause.start({
          what: `${LEAD_CONTACT_WORDS[how]} ${owner}`,
          origin: event.currentTarget,
          commit: () => {
            if (logLeadContact(prospectId, me, how, note).ok) onLogged?.();
          },
        });
      }}
    >
      <IconCheck />
      {words}
    </button>
  );
}
