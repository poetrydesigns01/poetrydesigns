/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type MouseEvent } from "react";
import { dated, rowBtn, rowPrimary } from "@/components/architect/glass-ui";
import { Icon } from "@/components/admin/glass-kit";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { DraftView } from "@/lib/firm";
import { inr } from "@/lib/format";
import type { RateApprovalStep, RateApprovalView } from "@/lib/rate-approval";
import type { SpecId } from "@/lib/spec-sheets";
import { draftName } from "./bd-words";
import { useActor } from "./prospect-bits";
import { postFirst } from "@/lib/posts";

// A rate below the spec sheet in onboarding step 2 (Poetry, 3 Dec): it needs the Business
// Head's yes before the agreement is saved or the workspace opened. A business executive asks
// with a short reason; the Business Head approves or declines (with a note) here, or saves a
// rate of his own, which counts as approved by him. An approval holds for that rate only.
// Approve and Decline show only to whoever signed in holding the Business Head post, and are
// recorded as them; anyone else (the admin too) sees who it waits for.

type LiveState = "needed" | "requested" | "approved" | "declined";

/** The draft's rate record, or the project's once the workspace is open. */
function useRateView(draft: DraftView): RateApprovalView | null {
  const firm = useFirm();
  return draft.rateApproval ?? (draft.projectId ? firm.rateApprovalFor(draft.projectId) : null);
}

/** The words a held step shows: one line. */
function heldWords(v: RateApprovalView, head: string): string {
  return v.state === "declined" ? `Held: ${head} declined the ${inr(v.rate)} rate.` : `Held until ${head} approves the ${inr(v.rate)} rate.`;
}

/** One line on a step that waits for the rate: the agreement. "Rate" opens step 2. */
export function RateHeld({ draft, onOpen }: { draft: DraftView; onOpen?: () => void }) {
  const firm = useFirm();
  const v = draft.rateApproval;
  if (draft.opened || !v?.blocked) return null;
  const head = postFirst(firm, "businessHead");
  return (
    <div role="status" className="glass-inner flex min-h-12 items-center gap-2 py-1.5 pr-1.5 pl-3">
      <Icon name="lock" className="size-4 shrink-0 text-ink-soft" />
      <p className="min-w-0 flex-1 text-15 text-ink">{heldWords(v, head)}</p>
      {onOpen && (
        <button
          type="button"
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full px-3 text-15 text-ink-soft hover:bg-white/60 hover:text-ink"
          onClick={onOpen}
        >
          Rate
        </button>
      )}
    </div>
  );
}

/** "Asked ₹2,450 · Kavya · 10 Nov", oldest first, in a fold. */
function RateHistory({ steps }: { steps: RateApprovalStep[] }) {
  const firm = useFirm();
  if (steps.length === 0) return null;
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-15 text-ink-soft">
        History <span className="figure">{steps.length}</span>
      </summary>
      <ol className="grid gap-1 pb-1">
        {steps.map((s, i) => (
          <li key={`${s.at}-${i}`} className="grid gap-0.5 border-t border-ink/10 pt-1.5">
            <span className="text-15 text-ink">
              {s.words} · {firm.person(s.by)?.first ?? s.by} · {dated(s.at)}
            </span>
            {s.note && <span className="text-13 text-ink-soft">“{s.note}”</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * The rate against its sheet, under step 2's rate field: shown only when the rate typed is below
 * the sheet. `check` and `payload` are step 2's: asking saves the step first when the spec or rate
 * has changed since the last save, since an approval is for the rate on record.
 */
export function RateGate({
  draft,
  specId,
  rate,
  sheetRate,
  locked,
  check,
  payload,
}: {
  draft: DraftView;
  specId: SpecId | null;
  /** The rate in the field now, per sq ft before GST. */
  rate: number;
  /** The chosen spec's sheet rate as it stands. */
  sheetRate: number | null;
  locked: boolean;
  check: () => string;
  payload: () => Record<string, unknown>;
}) {
  const firm = useFirm();
  const demo = useDemo();
  // The person signed in: every ask and answer is recorded as them.
  const actor = useActor();
  const pause = usePause();
  const ids = useId();
  const view = useRateView(draft);
  const [form, setForm] = useState<"ask" | "decline" | null>(null);
  const [words, setWords] = useState("");
  const [error, setError] = useState("");

  if (!specId || sheetRate === null || !(rate > 0) || rate >= sheetRate) return null;

  const headId = firm.businessHead;
  const head = firm.person(headId)?.first ?? postFirst(firm, "businessHead");
  const isHead = firm.isBusinessHead(actor);
  // Anyone who can make a draft (BD or an admin) asks the Business Head for a below-sheet rate.
  const actorRole = firm.person(actor)?.role;
  const isExec = (actorRole === "bd" || actorRole === "admin") && !isHead;
  const saved = draft.step2;
  const unsaved = !locked && (saved?.specId !== specId || saved?.rate !== rate);
  // The last request or decision for this very rate on this spec decides where it stands.
  const last = view?.steps.findLast((s) => s.specId === specId && s.rate === rate);
  const state: LiveState = last ? last.kind : "needed";
  const busy = pause.pending !== null;
  // While step 1 is not saved, a converted lead goes by the enquiry's owner.
  const name = draftName({ id: draft.id, step1: draft.step1 ?? draft.prefill?.step1 });

  const close = () => {
    setForm(null);
    setWords("");
    setError("");
  };

  const ask = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const reason = words.trim();
    const problem = !reason ? "Add a reason" : unsaved ? check() : "";
    setError(problem);
    if (problem) return;
    const data = payload();
    const { saveDraftStep, requestRateApproval } = demo;
    pause.start({
      verb: "Sending",
      what: `Rate ${inr(rate)} for ${name}, to ${head} for approval`,
      origin: event.currentTarget,
      commit: () => {
        // The approval is for the rate on record, so a changed spec or rate is saved with the ask.
        if (unsaved && !saveDraftStep(draft.id, 2, data, actor)) return;
        if (requestRateApproval(draft.id, reason, actor)) close();
      },
    });
  };

  const approve = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const { approveRate } = demo;
    pause.start({
      what: `Rate ${inr(rate)} for ${name}, approved`,
      origin: event.currentTarget,
      commit: () => {
        if (approveRate(draft.id, actor)) close();
      },
    });
  };

  const decline = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const note = words.trim();
    setError(note ? "" : "Add a note");
    if (!note) return;
    const owner = firm.person(draft.by)?.first ?? "them";
    const { declineRate } = demo;
    pause.start({
      what: `Rate ${inr(rate)} for ${name}, declined, back to ${owner}`,
      origin: event.currentTarget,
      commit: () => {
        if (declineRate(draft.id, actor, note)) close();
      },
    });
  };

  // What each person may do now. The Business Head's own new rate is approved by saving it.
  const canAsk = !locked && isExec && (state === "needed" || state === "declined");
  const canApprove = !locked && isHead && !unsaved && state !== "approved";
  const canDecline = canApprove && state === "requested";

  const chip =
    unsaved && isHead && state !== "approved" ? (
      <StatusChip tone="progress">Approved when you save</StatusChip>
    ) : state === "requested" || (state === "needed" && !isHead && !isExec && !unsaved) ? (
      // Anyone but an executive and the Business Head (the admin too) sees who it waits for.
      <StatusChip tone="waiting">Waiting for {isHead ? "you" : head}</StatusChip>
    ) : state === "approved" && last ? (
      <StatusChip tone="done">
        Approved by {firm.person(last.by)?.first ?? head} on {dated(last.at)}
      </StatusChip>
    ) : state === "declined" ? (
      <StatusChip tone="late">Declined</StatusChip>
    ) : null;

  // The reason asked with, or the Business Head's note, for this rate.
  const by = last ? (firm.person(last.by)?.first ?? last.by) : "";
  const line =
    !last?.note || (unsaved && isHead && state !== "approved")
      ? ""
      : state === "declined"
        ? `Declined: ${last.note}`
        : `“${last.note}” ${by}, ${dated(last.at)}`;

  return (
    <section id="rate" aria-labelledby={`${ids}-rate`} className="glass-inner grid scroll-mt-24 gap-3 p-3 sm:p-4" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id={`${ids}-rate`} className="text-15 font-semibold text-ink">
          Below the {inr(sheetRate)} sheet
          {state === "needed" && !(unsaved && isHead) ? " · needs Business Head approval" : ""}
        </h3>
        {chip}
      </div>
      {line && <p className={`text-15 ${state === "declined" ? "text-brick" : "text-ink-soft"}`}>{line}</p>}

      {form === null && (canAsk || canApprove) && (
        <div className="flex flex-wrap gap-2">
          {canAsk && (
            <button type="button" className={`${rowBtn} max-sm:flex-1`} onClick={() => setForm("ask")}>
              {state === "declined" ? `Ask ${head} again` : `Ask ${head} to approve`}
            </button>
          )}
          {canApprove && (
            <button type="button" className={`${rowPrimary} whitespace-nowrap max-sm:flex-1`} aria-disabled={busy || undefined} onClick={approve}>
              <Icon name="check" />
              <span>
                Approve<span className="max-sm:hidden"> this rate</span>
              </span>
            </button>
          )}
          {canDecline && (
            <button type="button" className={`${rowBtn} whitespace-nowrap max-sm:flex-1`} onClick={() => setForm("decline")}>
              Decline
            </button>
          )}
        </div>
      )}

      {form !== null && (
        <div role="group" aria-label={form === "ask" ? `Ask ${head}` : "Decline the rate"} className="grid gap-2">
          <label htmlFor={`${ids}-words`} className="text-15 font-semibold">
            {form === "ask" ? "Reason" : `Note to ${firm.person(draft.by)?.first ?? "them"}`}
          </label>
          <input
            id={`${ids}-words`}
            type="text"
            className={`${field} -mt-0.5`}
            autoComplete="off"
            maxLength={160}
            autoFocus
            value={words}
            onChange={(e) => {
              setWords(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
          {error && (
            <p className="text-15 font-semibold text-brick" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`${form === "ask" ? rowPrimary : rowBtn} max-sm:flex-1`}
              aria-disabled={busy || undefined}
              onClick={form === "ask" ? ask : decline}
            >
              {form === "ask" ? "Send" : "Decline"}
            </button>
            <button type="button" className={`${rowBtn} max-sm:flex-1`} onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {view && <RateHistory steps={view.steps} />}
    </section>
  );
}
