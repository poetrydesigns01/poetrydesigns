/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { dated, Empty, IconArrow, Panel, rowBtn, StepDots } from "@/components/architect/glass-ui";
import { Icon } from "@/components/admin/glass-kit";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { WaitChip } from "@/components/shared/wait-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { AttentionItem, WaitTier } from "@/lib/desk";
import type { DraftView, Firm } from "@/lib/firm";
import type { DraftId, PersonId, ProjectId } from "@/lib/firm-data";
import { datePart, daysBetween, inr, inrDelta } from "@/lib/format";
import { postFirst } from "@/lib/posts";
import { PRICING_HREF } from "@/lib/pricing";
import { projectTitle } from "@/lib/project-label";
import type { Tone } from "@/lib/portal";
import type { RateApprovalView } from "@/lib/rate-approval";
import { approvalsFoldLine } from "@/lib/words";
import { draftNextWords, draftTitle as draftName } from "./draft-steps";
import { useActor } from "./prospect-bits";
import { today } from "@/lib/clock";

// Approvals on BD Today (Poetry, 3 Dec). The Business Head sees every rate below its sheet and
// every revised pricing an executive sent him, and answers each in the row: Approve, or Decline
// with a note. A business executive sees what she asked him and what came back, and her
// drafts being set up. Each answer waits in the pause first. Approve and Decline show only to
// whoever signed in holding the Business Head post, and are recorded as them; anyone else (the
// admin too) sees who the row waits for.

type Scope = ProjectId | "all";

/** How many days back an approval stays on the executive's Today. */
const RECENT_DAYS = 7;

const daysSince = (at: string) => Math.max(0, daysBetween(datePart(at), today()));

/** A draft as its board heads it ("Bhandari home"), so a row and the page it opens agree. */
function draftTitle(firm: Firm, id: DraftId, otherwise: string): string {
  const d = firm.drafts.find((x) => x.id === id);
  return d ? draftName(d) : otherwise;
}

/** A project as business development reads it: its code ("NDN_31A_RS"), as its card and its Today are headed. */
function codeTitle(firm: Firm, id: ProjectId, otherwise: string): string {
  const p = firm.project(id);
  return p ? projectTitle(p, "bd") : otherwise;
}

/** One thing waiting on the Business Head's yes or no. `id` is its Today row's id. */
type HeadRow = {
  id: string;
  kind: "rate" | "pricing";
  title: string;
  kindWords: string;
  /** The executive who asked. */
  who: string;
  /** "₹2,450 on the ₹2,600 sheet", "Net cost ₹63,06,000, was ₹57,20,000" (before GST). */
  compare: string;
  /** "−₹150/sq ft", "+₹4,10,000". */
  change: string;
  /** The executive's reason, or the line for the client. */
  note?: string;
  href: string;
  waitedDays: number;
  tier: WaitTier;
  draftId?: DraftId;
  projectId?: ProjectId;
  /** Who it goes to on approval (revised pricing). */
  clientFirst?: string;
};

/** The Business Head's approvals, in the scope: rates asked (drafts only, so all projects) and revised pricing sent to him. */
export function headApprovalRows(firm: Firm, items: AttentionItem[], scope: Scope): HeadRow[] {
  const first = (id: PersonId) => firm.person(id)?.first ?? id;
  const wait = (id: string, at: string) => {
    const item = items.find((x) => x.id === id);
    return { waitedDays: item?.waitedDays ?? daysSince(at), tier: item?.tier ?? "normal" };
  };
  const rates: HeadRow[] =
    scope !== "all"
      ? []
      : firm.rateApprovals.flatMap((v) => {
          if (v.state !== "requested" || !v.draftId || !v.request || v.sheetRate === null) return [];
          const id = `rate:${v.draftId}`;
          return [
            {
              id,
              kind: "rate" as const,
              title: draftTitle(firm, v.draftId, v.name),
              kindWords: "Rate",
              who: first(v.request.by),
              compare: `${inr(v.rate)} on the ${inr(v.sheetRate)} sheet`,
              change: `−${inr(v.below)}/sq ft`,
              note: v.request.reason,
              href: `/staff/bd/onboard/${v.draftId}`,
              draftId: v.draftId,
              ...wait(id, v.request.at),
            },
          ];
        });
  const pricing: HeadRow[] = firm.pricingForHead
    .filter((r) => scope === "all" || r.projectId === scope)
    .map((r) => {
      const id = `pricing:${r.id}`;
      return {
        id,
        kind: "pricing" as const,
        title: codeTitle(firm, r.projectId, r.projectName),
        kindWords: "Revised pricing",
        who: first(r.submittedBy ?? r.preparedBy),
        compare: `Net cost ${inr(r.netCost.amount)}, was ${inr(r.previous.amount)}, before GST`,
        change: `${inrDelta(r.difference.amount)} before GST`,
        // What the client will read with it: an answer sent with it, else the line saved with it.
        note: r.submitNote ?? r.note,
        href: PRICING_HREF.staff(r.projectId),
        projectId: r.projectId,
        clientFirst: firm.project(r.projectId)?.clients[0]?.split(" ")[0],
        ...wait(id, r.submittedAt ?? r.savedAt),
      };
    });
  const rank: Record<WaitTier, number> = { urgent: 0, waiting: 1, normal: 2 };
  return [...rates, ...pricing].sort((a, b) => rank[a.tier] - rank[b.tier] || b.waitedDays - a.waitedDays);
}

/** One approval in the Business Head's list: what, who asked, the figures, how long; Approve or Decline with a note. */
function HeadApprovalRow({ row }: { row: HeadRow }) {
  const demo = useDemo();
  const firm = useFirm();
  // The person signed in: only the Business Head answers, and the answer is recorded as them.
  const me = useActor();
  const mayAnswer = firm.isBusinessHead(me);
  const pause = usePause();
  const ids = useId();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const declineRef = useRef<HTMLButtonElement>(null);
  const busy = pause.pending !== null;

  const approve = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy || !mayAnswer) return;
    const { approveRate, headApproveRevisedPricing } = demo;
    const { kind, draftId, projectId } = row;
    pause.start({
      verb: kind === "pricing" ? "Sending" : "Recording",
      what:
        kind === "rate"
          ? `${row.title}, rate approved`
          : `${row.title}, revised pricing approved and sent to ${row.clientFirst ?? "the client"}`,
      origin: event.currentTarget,
      commit: () => {
        if (kind === "rate" && draftId) approveRate(draftId, me);
        else if (kind === "pricing" && projectId) headApproveRevisedPricing(projectId, me);
      },
    });
  };

  const decline = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const words = note.trim();
    setError(words ? "" : "Add a note");
    if (!words || !mayAnswer) return;
    const { declineRate, headDeclineRevisedPricing } = demo;
    const { kind, draftId, projectId } = row;
    pause.start({
      what: `${row.title}, ${kind === "rate" ? "rate" : "revised pricing"} declined, back to ${row.who}`,
      origin: event.currentTarget,
      commit: () => {
        const done =
          kind === "rate" && draftId
            ? declineRate(draftId, me, words)
            : kind === "pricing" && projectId
              ? headDeclineRevisedPricing(projectId, me, words)
              : false;
        if (done) {
          setDeclining(false);
          setNote("");
        }
      },
    });
  };

  return (
    <li className="glass-row grid gap-x-3 gap-y-2 p-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <Link
        href={row.href}
        className="grid min-w-0 gap-0.5 rounded-xl px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
      >
        {/* The amount and the chip go to a second line before they crush the project's name. */}
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-[10ch] flex-[1_1_9rem] truncate text-15 font-semibold text-ink">{row.title}</span>

          <span className="figure shrink-0 text-15 text-ink">{row.change}</span>
          <WaitChip waitedDays={row.waitedDays} tier={row.tier} />
        </span>
        <span className="text-13 text-ink-soft">
          {row.kindWords} · {row.who} · <span className="figure">{row.compare}</span>
        </span>
        {row.note && <span className="truncate text-13 text-ink-soft">“{row.note}”</span>}
      </Link>
      {!mayAnswer && (
        <div className="px-1.5 pb-1 sm:px-0 sm:pb-0">
          <StatusChip tone="waiting">Waiting for {postFirst(firm, "businessHead")}</StatusChip>
        </div>
      )}
      {/* While the note is open, its own Decline and Cancel stand in for the row's buttons. */}
      {mayAnswer && !declining && (
        <div className="grid grid-cols-2 gap-2 px-1.5 pb-1 sm:flex sm:px-0 sm:pb-0">
          <button type="button" className={rowBtn} aria-disabled={busy || undefined} onClick={approve}>
            <Icon name="check" /> Approve
          </button>
          <button
            ref={declineRef}
            type="button"
            className={rowBtn}
            onClick={() => {
              setDeclining(true);
              setError("");
            }}
          >
            Decline
          </button>
        </div>
      )}
      {mayAnswer && declining && (
        <div role="group" aria-label={`Decline, ${row.title}`} className="grid gap-2 px-1.5 pb-1.5 sm:col-span-2">
          <label htmlFor={`${ids}-why`} className="text-15 font-semibold">
            Note to {row.who}
          </label>
          <input
            id={`${ids}-why`}
            type="text"
            className={`${field} -mt-0.5`}
            autoComplete="off"
            maxLength={160}
            autoFocus
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setError("");
            }}
          />
          {error && (
            <p className="text-15 font-semibold text-brick" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button type="button" className={rowBtn} aria-disabled={busy || undefined} onClick={decline}>
              Decline
            </button>
            <button
              type="button"
              className={rowBtn}
              onClick={() => {
                flushSync(() => {
                  setDeclining(false);
                  setError("");
                });
                declineRef.current?.focus();
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * The Business Head's Approvals block: everything waiting on his yes or no. Inside "Waiting on
 * you" on Today (`group`) it is a card with its own small heading, since its rows are part of
 * that list's count; with nothing to approve it then shows nothing. Each row answers as whoever
 * signed in (`me` is kept for older callers and not used).
 */
export function HeadApprovals({ rows, group = false }: { rows: HeadRow[]; me?: PersonId; group?: boolean }) {
  if (group) {
    if (rows.length === 0) return null;
    return (
      <section aria-label="Approvals" className="glass-strong grid gap-1 p-2 sm:p-3">
        <h3 className="lettering flex items-baseline gap-2 px-2 pt-1 text-ink-soft">
          Approvals
          <span className="figure text-15 text-ink">{rows.length}</span>
        </h3>
        <ul className="grid gap-1">
          {rows.map((row) => (
            <HeadApprovalRow key={row.id} row={row} />
          ))}
        </ul>
      </section>
    );
  }
  return (
    <Panel
      title="Approvals"
      strong
      aside={rows.length > 0 ? <span className="glass-chip chip-waiting figure">{rows.length}</span> : undefined}
    >
      {rows.length === 0 ? (
        <Empty>Nothing to approve</Empty>
      ) : (
        <ul className="grid gap-1">
          {rows.map((row) => (
            <HeadApprovalRow key={row.id} row={row} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---- The business executive's side ----

/** Something she asked the Business Head, or his answer. `attentionId` is the Today row it stands for, if any. */
type AskRow = {
  id: string;
  attentionId?: string;
  title: string;
  kindWords: string;
  compare: string;
  /** Words after the figures: where it is now ("With Meera"). */
  tail?: string;
  state: "waiting" | "approved" | "declined" | "returned";
  /** Its Today row is on her own Today (she holds the house): the row stands for it there. */
  onToday?: boolean;
  chip: string;
  tone: Tone;
  note?: string;
  href: string;
  waitedDays: number;
  tier: WaitTier;
  since: string;
};

/** Her rates and revised pricing with the Business Head, and his answers of the last week (declines until reworked). */
export function askRows(firm: Firm, me: PersonId, items: AttentionItem[], scope: Scope): AskRow[] {
  const head = postFirst(firm, "businessHead");
  const tierOf = (id: string): WaitTier => items.find((x) => x.id === id)?.tier ?? "normal";
  const onToday = (id: string) => items.some((x) => x.id === id);
  const rows: AskRow[] = [];

  if (scope === "all")
    for (const d of firm.drafts) {
      const v = d.rateApproval;
      if (d.by !== me || d.opened || !v || v.below <= 0 || v.sheetRate === null) continue;
      const base = {
        id: `rate:${d.id}`,
        title: draftName(d),
        kindWords: "Rate",
        compare: `${inr(v.rate)} on the ${inr(v.sheetRate)} sheet`,
        href: `/staff/bd/onboard/${d.id}`,
      };
      if (v.state === "requested" && v.request)
        rows.push({ ...base, state: "waiting", chip: `With ${head}`, tone: "waiting", since: v.request.at, waitedDays: v.waitedDays, tier: "normal" });
      else if (v.state === "declined" && v.decision)
        rows.push({
          ...base,
          attentionId: base.id,
          onToday: onToday(base.id),
          state: "declined",
          chip: "Declined",
          tone: "late",
          note: v.decision.note,
          since: v.decision.at,
          waitedDays: daysSince(v.decision.at),
          tier: tierOf(base.id),
        });
      else if (v.state === "approved" && v.decision && !v.decision.own && daysSince(v.decision.at) <= RECENT_DAYS)
        rows.push({ ...base, state: "approved", chip: `Approved ${dated(v.decision.at)}`, tone: "done", note: v.decision.note, since: v.decision.at, waitedDays: 0, tier: "normal" });
    }

  for (const r of firm.revisedPricing) {
    if (scope !== "all" && r.projectId !== scope) continue;
    const base = {
      id: `pricing:${r.id}`,
      title: codeTitle(firm, r.projectId, r.projectName),
      kindWords: "Revised pricing",
      compare: `Net cost ${inr(r.netCost.amount)}, was ${inr(r.previous.amount)}, before GST`,
      href: PRICING_HREF.staff(r.projectId),
    };
    if (r.state === "submitted" && r.submittedBy === me && r.submittedAt)
      rows.push({ ...base, state: "waiting", chip: `With ${head}`, tone: "waiting", since: r.submittedAt, waitedDays: daysSince(r.submittedAt), tier: "normal" });
    else if (r.state === "draft" && r.declined && r.preparedBy === me)
      rows.push({
        ...base,
        attentionId: base.id,
        onToday: onToday(base.id),
        state: "declined",
        chip: "Declined",
        tone: "late",
        note: r.declined.note,
        since: r.declined.at,
        waitedDays: daysSince(r.declined.at),
        tier: tierOf(base.id),
      });
    // Sent back by the client (a question, or a change she wants): hers to see with the note,
    // whoever holds the house.
    else if (r.state === "returned" && r.returned && (r.preparedBy === me || r.sentBy === me))
      rows.push({
        ...base,
        attentionId: base.id,
        onToday: onToday(base.id),
        tail: r.stateWords,
        state: "returned",
        chip: "Returned",
        tone: "late",
        note: r.returned.note,
        since: r.returned.at,
        waitedDays: daysSince(r.returned.at),
        tier: tierOf(base.id),
      });
    // Reworked by someone who does not hold the house: theirs to send still, so it stays here
    // until it is sent (the house's contact has the counted row).
    else if (r.state === "draft" && r.preparedBy === me && firm.project(r.projectId)?.team.poc !== me)
      rows.push({ ...base, state: "returned", chip: "Draft to send", tone: "waiting", since: r.savedAt, waitedDays: daysSince(r.savedAt), tier: "normal" });
    else if (r.forClient && r.headApproval && !r.headApproval.own && r.sentBy === me && daysSince(r.headApproval.at) <= RECENT_DAYS)
      rows.push({
        ...base,
        tail: r.stateWords,
        state: "approved",
        chip: `Approved ${dated(r.headApproval.at)}`,
        tone: "done",
        since: r.headApproval.at,
        waitedDays: 0,
        tier: "normal",
      });
  }

  // Declined and returned first (hers to rework), then what waits on him, then his approvals, newest first.
  const rank = { declined: 0, returned: 0, waiting: 1, approved: 2 } as const;
  return rows.sort((a, b) => rank[a.state] - rank[b.state] || b.since.localeCompare(a.since));
}

/** Her rows as a list, each opening the draft or the pricing page. */
function AskList({ rows }: { rows: AskRow[] }) {
  return (
      <ul className="grid gap-1">
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              href={row.href}
              className="glass-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
            >
              <span className="min-w-0 truncate text-15 font-semibold text-ink">{row.title}</span>
              <span className="flex items-center gap-2">
                <StatusChip tone={row.tone}>{row.chip}</StatusChip>
                {row.state !== "approved" && <WaitChip waitedDays={row.waitedDays} tier={row.tier} className="max-sm:hidden" />}
              </span>
              <span className="col-span-2 text-13 text-ink-soft">
                {row.kindWords} · <span className="figure">{row.compare}</span>
                {row.tail ? ` · ${row.tail}` : ""}
              </span>
              {row.note && (
                <span className={`col-span-2 text-13 ${row.state === "declined" || row.state === "returned" ? "text-brick" : "text-ink-soft"}`}>“{row.note}”</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
  );
}

/**
 * A business executive's approvals on Today, folded to one line (step 1): "2 with Rohan · 1
 * approved", the Business Head named from data. A declined or returned one that is a row in her
 * "Waiting on you" (a draft of hers, a house she holds) is left out of the line. One on a house
 * she does not hold has no row on her Today (it is with the house's contact), so it stays here:
 * "1 declined", "1 returned", with the note. Tapping the line opens the rest.
 */
export function AskFold({ rows, headFirst }: { rows: AskRow[]; headFirst: string }) {
  const folded = rows.filter((r) => (r.state !== "declined" && r.state !== "returned") || !r.onToday);
  const line = approvalsFoldLine(
    {
      waiting: folded.filter((r) => r.state === "waiting").length,
      approved: folded.filter((r) => r.state === "approved").length,
      declined: folded.filter((r) => r.state === "declined").length,
      returned: folded.filter((r) => r.state === "returned").length,
    },
    headFirst,
  );
  if (folded.length === 0 || !line) return null;
  return (
    <details className="glass group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-laterite [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0 gap-0.5">
          <span className="text-15 font-semibold text-ink">Approvals</span>
          <span className="truncate text-13 text-ink-soft">{line}</span>
        </span>
        <IconArrow className="rotate-90 text-ink-soft group-open:-rotate-90" />
      </summary>
      <div className="px-2 pb-2 sm:px-3 sm:pb-3">
        <AskList rows={folded} />
      </div>
    </details>
  );
}


/**
 * Drafts being set up: name, the next step or the rate's state, and the four steps as dots.
 * `owners` adds whose draft it is (the Business Head's view of the executives' drafts); `link`
 * puts "Onboarding" at the panel's right (on Today).
 */
export function DraftsPanel({
  drafts,
  title = "Drafts",
  owners = false,
  link = true,
}: {
  drafts: DraftView[];
  title?: string;
  owners?: boolean;
  link?: boolean;
}) {
  const firm = useFirm();
  const me = useActor();
  if (drafts.length === 0) return null;
  // The Business Head reads a rate waiting on him as his to answer, not as "With Rohan".
  const isHead = firm.isBusinessHead(me);
  const rateWords = (v: RateApprovalView) =>
    isHead && v.state === "requested" ? "Waiting for you" : isHead && v.state === "declined" ? "You declined" : v.stateWords;
  return (
    <Panel
      title={title}
      aside={
        link ? (
          <Link href="/staff/bd/onboard" className={rowBtn}>
            Onboarding <IconArrow />
          </Link>
        ) : undefined
      }
    >
      <ul className="grid grid-cols-1 gap-1">
        {drafts.map((d) => {
          const v = d.rateApproval;
          const rate = v && v.below > 0 && v.state !== "approved" ? v : null;
          return (
            <li key={d.id}>
              <Link
                href={`/staff/bd/onboard/${d.id}`}
                className="glass-row flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-laterite"
              >
                <span className="min-w-0 flex-[1_1_9rem]">
                  <span className="block truncate text-15 font-semibold text-ink">{draftName(d)}</span>
                  <span className="block text-13 text-ink-soft">
                    {owners ? `${firm.person(d.by)?.first ?? d.by} · ` : ""}
                    {draftNextWords(d, firm)}
                  </span>
                </span>
                {rate && <StatusChip tone={rate.tone}>Rate · {rateWords(rate)}</StatusChip>}
                <StepDots done={d.stepsDone} label={`${d.stepsDone} of 4 steps`} />
                <IconArrow className="text-ink-soft" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
