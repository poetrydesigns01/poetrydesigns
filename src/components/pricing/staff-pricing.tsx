/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Empty, Icon, Panel } from "@/components/admin/glass-kit";
import { useProjectViewer } from "@/components/project/viewer";
import { useOnHidden, usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm, useSeesNetCost, useSessionPerson } from "@/lib/demo-store";
import { canSeeNetCost } from "@/lib/visibility";
import {
  addOnAmount,
  addOnFormula,
  contractValue,
  gapNote,
  priced,
  respread,
  WALL_FIXED,
  WALL_RATE,
  type Priced,
  type RespreadRow,
  type SpreadRow,
} from "@/lib/estimate";
import type { DraftView, ProjectView } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import type { PaymentStageView } from "@/lib/portal";
import { formatDate, formatShortDate, formatStampShort, inr, inrDelta } from "@/lib/format";
import {
  presetAddOn,
  type PricingActions,
  type RevisedAddOnView,
  type RevisedPricingStep,
  type RevisedPricingView,
} from "@/lib/pricing";
import { REVISED_PRESETS, type RevisedAddOnInput, type RevisedPreset } from "@/lib/pricing-data";
import { projectTitle } from "@/lib/project-label";
import { areaDelta, ScheduleTable, stateTone, WhatChanged } from "./pricing-kit";

// Revised pricing on a project, the section under the signed estimate on its Estimate tab: the
// final estimate after design. The signed rate is locked; the final built-up area and the
// add-ons are priced on top, and their sum is the Net cost (the contract stays as signed, and
// the agreement above shows it), before and with GST, with the instalments as they will be. A
// business executive prepares it and sends it to the Business Head; he approves it (it goes to
// the client) or declines it with a note. His own goes straight to the client. Either takes it
// back while it waits. The Project Head, finance and the admin read it. Add-on presets fill
// from Poetry's rack rates. Business development reads the project by its code. Two columns
// follow the section's own width (a container), not the window's.

// ---- The form as typed: digits as strings, so a field can be empty while it is edited ----

type Kind = "qty" | "wall" | "sum";

type LineDraft = {
  id: string;
  preset?: RevisedPreset;
  name: string;
  kind: Kind;
  qty: string;
  unit?: string;
  rate: string;
  amount: string;
  /** The compound wall's fixed sum (its rack rate's when added); "" on other lines. */
  fixed: string;
  /** Added while its rack rate was not set: the line asks for the figure until one is typed. */
  ask?: boolean;
};

type Draft = { area: string; lines: LineDraft[]; note: string };

const digits = (s: string, max = 9) => s.replace(/\D/g, "").slice(0, max);
const grouped = (s: string) => (s === "" ? "" : Number(s).toLocaleString("en-IN"));
const num = (s: string) => (s === "" ? 0 : Number(s));
const str = (n: number | undefined) => (n === undefined ? "" : String(Math.round(n)));

function kindOf(a: RevisedAddOnInput): Kind {
  if (a.preset === "compound-wall") return "wall";
  return a.qty !== undefined && a.rate !== undefined ? "qty" : "sum";
}

function lineFrom(a: RevisedAddOnInput): LineDraft {
  const kind = kindOf(a);
  return {
    id: a.id,
    preset: a.preset,
    name: a.name,
    kind,
    qty: str(a.qty),
    unit: a.unit,
    // A wall saved before rack rates carries no rate or fixed sum: the portal's figures stood then.
    rate: kind === "wall" ? str(a.rate ?? WALL_RATE) : str(a.rate),
    // A priced view carries the worked-out amount on every line; only a lump sum keeps it.
    amount: kind === "sum" ? str(a.amount) : "",
    fixed: kind === "wall" ? str(a.fixed ?? WALL_FIXED) : "",
  };
}

function inputOf(line: LineDraft): RevisedAddOnInput {
  const base = { id: line.id, ...(line.preset ? { preset: line.preset } : {}), name: line.name.trim() };
  if (line.kind === "wall") return { ...base, qty: num(line.qty), unit: "ft", rate: num(line.rate), fixed: num(line.fixed) };
  if (line.kind === "qty") return { ...base, qty: num(line.qty), ...(line.unit ? { unit: line.unit } : {}), rate: num(line.rate) };
  return { ...base, amount: num(line.amount) };
}

/**
 * The add-ons the contract was signed with, so a new revised pricing starts from them rather
 * than dropping them: the onboarding add-ons of a project opened in this tab, else whatever
 * the signed value holds over area × rate, as one line.
 */
function signedAddOns(project: ProjectView, drafts: DraftView[]): RevisedAddOnInput[] {
  const fromDraft = (drafts.find((d) => d.projectId === project.id)?.step2?.addOns ?? []).filter((a) => a.amount > 0);
  if (fromDraft.length > 0) return fromDraft.map((a, i) => ({ id: `a${i + 1}`, name: a.name, amount: a.amount }));
  const over = project.originalValue - Math.round(project.builtUpArea * project.ratePerSqFt);
  return over > 0 ? [{ id: "a1", name: "As signed", amount: over }] : [];
}

function draftFrom(view: RevisedPricingView | null, project: ProjectView, signed: RevisedAddOnInput[]): Draft {
  return {
    area: str(view ? view.area.after : project.builtUpArea),
    lines: (view ? view.addOns : signed).map(lineFrom),
    note: view?.note ?? "",
  };
}

const sameDraft = (a: Draft, b: Draft) =>
  num(a.area) === num(b.area) &&
  a.note.trim() === b.note.trim() &&
  JSON.stringify(a.lines.map(inputOf)) === JSON.stringify(b.lines.map(inputOf));

/** The figure a line needs is not typed yet: the lump sum, the rate, or the wall's rate and fixed sum. */
function figureMissing(line: LineDraft): boolean {
  if (line.kind === "sum") return !(num(line.amount) > 0);
  if (line.kind === "qty") return !(num(line.rate) > 0);
  return !(num(line.rate) > 0) || !(num(line.fixed) > 0);
}

/** A per-unit figure as written beside a rate: "₹1,200/sq ft". */
const perUnit = (rate: number, unit?: string) => `${inr(rate)}/${unit ?? "unit"}`;

/**
 * A preset in the Add list: its few words, then the figure this project gets at the rack rate
 * ("₹60,000" for the gate on an eco sheet, "₹150/sq ft"), or that no rack rate is set yet.
 */
function presetHint(hint: string, line: RevisedAddOnInput): string {
  const rate = line.rate ?? 0;
  const figure =
    line.preset === "compound-wall"
      ? rate > 0 && (line.fixed ?? 0) > 0
        ? `${perUnit(rate, "ft")} + ${inr(line.fixed ?? 0)}`
        : null
      : line.qty !== undefined
        ? rate > 0
          ? perUnit(rate, line.unit)
          : null
        : (line.amount ?? 0) > 0
          ? inr(line.amount ?? 0)
          : null;
  return `${hint} · ${figure ?? "No rack rate yet"}`;
}

/**
 * The preset lines not at the rack rate as it stands, for the Business Head to see before he
 * approves: the figure typed against the rack's, or that no rack rate is set yet.
 */
function offRack(
  addOns: RevisedAddOnView[],
  rack: (preset: RevisedPreset, id: string) => RevisedAddOnInput,
): { id: string; name: string; words: string }[] {
  const out: { id: string; name: string; words: string }[] = [];
  for (const a of addOns) {
    if (!a.preset) continue;
    const r = rack(a.preset, a.id);
    if (a.preset === "compound-wall") {
      const rate = a.rate ?? WALL_RATE;
      const fixed = a.fixed ?? WALL_FIXED;
      if (!(r.rate && r.rate > 0)) out.push({ id: a.id, name: a.name, words: "No rack rate yet" });
      else if (rate !== r.rate || fixed !== (r.fixed ?? 0))
        out.push({ id: a.id, name: a.name, words: `${perUnit(rate, "ft")} + ${inr(fixed)} · rack ${perUnit(r.rate, "ft")} + ${inr(r.fixed ?? 0)}` });
    } else if (r.qty !== undefined) {
      if (!(r.rate && r.rate > 0)) out.push({ id: a.id, name: a.name, words: "No rack rate yet" });
      else if ((a.rate ?? 0) !== r.rate)
        out.push({ id: a.id, name: a.name, words: `${perUnit(a.rate ?? 0, a.unit)} · rack ${perUnit(r.rate, r.unit)}` });
    } else if (!(r.amount && r.amount > 0)) out.push({ id: a.id, name: a.name, words: "No rack rate yet" });
    else if (a.amount !== r.amount) out.push({ id: a.id, name: a.name, words: `${inr(a.amount)} · rack ${inr(r.amount)}` });
  }
  return out;
}

/** The client as the team calls them: the first client's first name, read from the project. */
function clientFirst(p: ProjectView): string {
  return (p.clients[0] ?? "the client").split(" ")[0];
}

// ---- Figures, from the form as typed or from the saved view ----

type Figures = {
  area: { before: number; after: number; change: number };
  rate: number;
  areaValue: Priced;
  lines: { id: string; name: string; formula?: string; amount: number }[];
  previous: Priced;
  next: Priced;
  difference: Priced;
  schedule: RespreadRow[];
  gapNote: string | null;
};

/** The payment rows as they stand, for a project with no revised pricing yet. */
function spreadRowsOf(project: ProjectView, stages: PaymentStageView[]): SpreadRow[] {
  return project.milestones.map((m) => {
    const s = stages.find((x) => x.n === m.n);
    const paid = !!s && (s.state === "paid" || s.received > 0);
    const billed = !!s && (!!s.letterNo || !!s.clientPaidAt || s.state === "client-paid");
    return { n: m.n, name: m.name, percent: m.percent, amount: m.amount, fixed: paid || billed, paid };
  });
}

function liveFigures(draft: Draft, view: RevisedPricingView | null, project: ProjectView, rows: SpreadRow[]): Figures {
  const rate = view?.rate ?? project.ratePerSqFt;
  const before = view?.area.before ?? project.builtUpArea;
  const after = num(draft.area);
  const lines = draft.lines.map((l) => {
    const input = inputOf(l);
    return {
      id: l.id,
      name: l.name.trim() || "Item",
      formula: addOnFormula(input, project.plotPerimeter),
      amount: addOnAmount(input, project.plotPerimeter),
    };
  });
  const value = contractValue(after, rate, lines);
  const previous = view?.previous ?? project.contract;
  const next = priced(value.amount);
  const spread = respread(rows, next.amount);
  return {
    area: { before, after, change: after - before },
    rate,
    areaValue: priced(value.base),
    lines,
    previous,
    next,
    difference: { amount: next.amount - previous.amount, gst: next.gst - previous.gst, total: next.total - previous.total },
    schedule: spread.rows,
    gapNote: gapNote(spread, next.amount - previous.amount, { gst: true }),
  };
}

// ---- The screen ----

export function StaffRevisedPricing({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  // Who acts here: whoever signed in, else the person the screen is seen as. An admin on a BD
  // screen is not the Business Head: he sees who it waits on, not Approve and Decline.
  const me = useSessionPerson() ?? viewer.id;
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  const view = firm.revisedPricingFor(projectId);
  const actions = firm.pricingActions(projectId, me);
  // How the pause line names the project: its code for business development.
  const title = projectTitle(p, viewer.role);
  // The Project Head, finance and the admin read it; the business team prepares it.
  const outside = viewer.role !== "bd";
  // Where pressing Send takes it: a first one has no actions yet, so ask who is pricing.
  const forward = actions.forward ?? (actions.save ? (firm.isBusinessHead(me) ? "client" : "head") : null);

  if (!view && !actions.save) {
    const before = p.phase === "invited" || p.phase === "in-design";
    return (
      <Panel title="Revised pricing">
        <Empty>
          {before
            ? "Not started. The business team prepares it."
            : "Set after design, before construction. Changes now go through cost revisions."}
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="@container grid gap-5">
      <Head view={view} outside={outside} />
      {view?.declined && <Declined view={view} />}
      {view?.state === "returned" && view.returned && <Returned view={view} project={p} />}
      {actions.save ? (
        <Editor key={view ? `${view.savedAt}|${view.state}` : "new"} project={p} title={title} view={view} by={me} forward={forward} />
      ) : view ? (
        <ReadOnly project={p} title={title} view={view} by={me} actions={actions} />
      ) : null}
    </div>
  );
}

/** "Prepared by Kavya · Approved by Rohan, 11 Nov": who made it and who let it reach the client. */
function whoLine(view: RevisedPricingView, first: (id: PersonId) => string): string {
  const made = first(view.preparedBy);
  const a = view.forClient ? view.headApproval : undefined;
  if (a?.own) return a.by === view.preparedBy ? `Prepared and sent by ${made}, ${formatShortDate(a.at)}` : `Prepared by ${made} · Sent by ${first(a.by)}, ${formatShortDate(a.at)}`;
  if (a) return `Prepared by ${made} · Approved by ${first(a.by)}, ${formatShortDate(a.at)}`;
  if (view.state === "submitted" && view.submittedAt) return `Prepared by ${made} · Sent for approval ${formatShortDate(view.submittedAt)}`;
  if (view.declined) return `Prepared by ${made} · Declined by ${first(view.declined.by)}, ${formatShortDate(view.declined.at)}`;
  return `Prepared by ${made}`;
}

/** The section's head. The signed rate and the spec are on the agreement and the spec card above. */
function Head({ view, outside }: { view: RevisedPricingView | null; outside: boolean }) {
  const firm = useFirm();
  const first = (id: PersonId) => firm.person(id)?.first ?? id;
  return (
    <section aria-label="Revised pricing" className="glass flex flex-wrap items-center gap-x-3 gap-y-2 p-4 sm:p-5">
      <h2 className="text-17 font-semibold">Revised pricing</h2>
      <StatusChip tone={view ? stateTone(view) : "locked"}>{view ? view.stateWords : "Not started"}</StatusChip>
      {view?.validUntil && view.state === "sent" && <span className="glass-chip sm:ml-auto">Valid to {formatDate(view.validUntil)}</span>}
      {view && <p className="basis-full text-15 text-ink-soft">{whoLine(view, first)}</p>}
      {outside && (
        <p className="flex basis-full items-center gap-1.5 text-13 text-ink-soft">
          <Icon name="lock" className="size-3.5" />
          Read only. The business team prepares it.
        </p>
      )}
    </section>
  );
}

/** The Business Head's note while it is back with the executive. */
function Declined({ view }: { view: RevisedPricingView }) {
  const firm = useFirm();
  const d = view.declined;
  if (!d) return null;
  return (
    <section aria-label="Declined" className="glass-strong grid gap-2 p-4 sm:p-5">
      <p className="flex flex-wrap items-center gap-2">
        <span className="glass-chip">{`${firm.person(d.by)?.first ?? d.by}’s note`}</span>
        <span className="text-13 text-ink-soft">{formatStampShort(d.at)}</span>
      </p>
      <p className="max-w-[60ch] text-17">{d.note}</p>
    </section>
  );
}

function Returned({ view, project }: { view: RevisedPricingView; project: ProjectView }) {
  const r = view.returned;
  if (!r) return null;
  return (
    <section aria-label="From the client" className="glass-strong grid gap-2 p-4 sm:p-5">
      <p className="flex flex-wrap items-center gap-2">
        <span className="glass-chip">{r.type === "question" ? `${clientFirst(project)} asked` : `${clientFirst(project)} sent it back`}</span>
        <span className="text-13 text-ink-soft">{formatStampShort(r.at)}</span>
      </p>
      <p className="max-w-[60ch] text-17">{r.note}</p>
    </section>
  );
}

/**
 * Whether this screen names the Net cost: the admin, business development and finance only
 * (Poetry, 12 Dec). An architect reads the same figures as the proposed total.
 */
function useSeesNet(): boolean {
  const viewer = useProjectViewer();
  return useSeesNetCost() && canSeeNetCost(viewer.role);
}

/**
 * Two columns once the section is 896 px wide: the work on the left, the net cost and the
 * buttons on the right, held in view. Narrower (a phone, or beside the chat panel) they stack.
 */
function Layout({ main, aside, schedule }: { main: ReactNode; aside: ReactNode; schedule: ReactNode }) {
  const net = useSeesNet();
  return (
    <div className="grid items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-5 @4xl:col-start-1">{main}</div>
      <aside aria-label={net ? "Proposed net cost" : "Proposed total"} className="grid min-w-0 gap-4 @4xl:sticky @4xl:top-6 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1">
        {aside}
      </aside>
      <div className="min-w-0 @4xl:col-start-1">{schedule}</div>
    </div>
  );
}

/**
 * The proposed Net cost: before GST (the Net cost's own basis), with GST under it, and how far it
 * moved. The contract value stays as signed and is on the agreement above, so it is not repeated
 * here. Every figure says its basis.
 */
function Totals({ figures }: { figures: Figures }) {
  const net = useSeesNet();
  return (
    <section aria-labelledby="rp-total" className="glass-dark grid gap-1 p-5">
      <h3 id="rp-total" className="lettering text-lime/75">
        {net ? "Proposed net cost" : "Proposed total"}
      </h3>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="figure text-32">{inr(figures.next.amount)}</span>
        <span className="text-15 text-lime/75">before GST</span>
      </p>
      <p className="text-15 text-lime/80">
        <span className="figure">{inr(figures.next.total)}</span> with GST
      </p>
      <p className="mt-2 flex flex-wrap gap-1.5">
        <span className="glass-chip">
          <span className="figure">{inrDelta(figures.difference.amount)}</span> before GST
        </span>
        {figures.area.change !== 0 && <span className="glass-chip">{areaDelta(figures.area.change)}</span>}
      </p>
    </section>
  );
}

function Schedule({ figures }: { figures: Figures }) {
  return (
    <Panel title="Instalments" aside={<span className="text-13 text-ink-soft">With GST</span>} strong>
      <ScheduleTable rows={figures.schedule} showBefore />
      {figures.gapNote && <p className="mt-3 px-1 text-13 text-ink-soft">{figures.gapNote}</p>}
    </Panel>
  );
}

function History({ steps }: { steps: RevisedPricingStep[] }) {
  const firm = useFirm();
  if (steps.length === 0) return null;
  const words: Record<RevisedPricingStep["kind"], string> = {
    saved: "Saved",
    sent: "Sent",
    submitted: "Sent for approval",
    "head-approved": "Approved and sent",
    "head-declined": "Declined",
    withdrawn: "Taken back",
    returned: "Sent back",
    approved: "Approved",
    "schedule-approved": "Schedule approved",
  };
  return (
    <section aria-label="History" className="glass p-4">
      <h3 className="lettering mb-2 text-ink-soft">History</h3>
      <ol className="grid gap-1.5">
        {[...steps].reverse().map((s, i) => (
          <li key={`${s.kind}-${s.at}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-15">
            <span className="min-w-0 truncate">
              <span className="font-semibold">{s.kind === "returned" && s.type === "question" ? "Question" : words[s.kind]}</span>
              {" · "}
              {firm.person(s.by)?.first ?? s.by}
            </span>
            <span className="text-13 text-ink-soft">{formatStampShort(s.at)}</span>
            {s.kind === "head-declined" && s.note && <span className="col-span-2 line-clamp-2 text-13 text-ink-soft">“{s.note}”</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---- Read only: with the Business Head, sent, approved, or someone who may not change it ----

function ReadOnly({
  project,
  title,
  view,
  by,
  actions,
}: {
  project: ProjectView;
  /** The project as the pause line names it (its code for business development). */
  title: string;
  view: RevisedPricingView;
  by: PersonId;
  actions: PricingActions;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const busy = pause.pending !== null;
  const head = firm.person(firm.businessHead)?.first ?? "the Business Head";
  // The Business Head answers a submitted one with Approve or Decline, not by taking it back.
  const withdraw = actions.withdraw && !actions.approve;
  const figures: Figures = {
    area: view.area,
    rate: view.rate,
    areaValue: view.areaValue,
    lines: view.addOns,
    previous: view.previous,
    next: view.next,
    difference: view.difference,
    schedule: view.schedule,
    gapNote: view.gap.noteWithGst,
  };
  const takeBack = () => {
    if (busy) return;
    pause.start({
      what: `Revised pricing for ${title}, taken back`,
      commit: () => {
        demo.withdrawRevisedPricing(project.id, by);
      },
    });
  };

  return (
    <Layout
      main={
        <Panel title="Area and add-ons" strong>
          <WhatChanged view={view} />
          {view.note && <p className="mt-3 px-1 text-15 text-ink-soft">“{view.note}”</p>}
        </Panel>
      }
      aside={
        <>
          {/* Once approved, its net cost is an addendum on the agreement above: shown there, not twice. */}
          {view.state === "approved" ? (
            <p className="glass flex flex-wrap items-center gap-2 p-4">
              <StatusChip tone={view.scheduleState === "approved" ? "done" : "waiting"}>
                {view.scheduleState === "approved" ? "Schedule approved" : `Schedule with ${clientFirst(project)}`}
              </StatusChip>
            </p>
          ) : (
            <Totals figures={figures} />
          )}
          {actions.approve ? (
            <HeadDecision project={project} title={title} view={view} by={by} decline={actions.decline} />
          ) : view.state === "submitted" ? (
            <div className="glass grid gap-3 p-4">
              <p className="flex flex-wrap items-center gap-2">
                <StatusChip tone="waiting">{`With ${head}`}</StatusChip>
                {view.submittedAt && <span className="text-13 text-ink-soft">Sent {formatStampShort(view.submittedAt)}</span>}
              </p>
              <p className="text-15 text-ink-soft">{`${clientFirst(project)} sees it once ${head} approves.`}</p>
              {withdraw && (
                <button type="button" className="btn btn-glass" aria-disabled={busy || undefined} onClick={takeBack}>
                  Take back to edit
                </button>
              )}
            </div>
          ) : (
            withdraw && (
              <div className="glass grid gap-2 p-4">
                <button type="button" className="btn btn-glass" aria-disabled={busy || undefined} onClick={takeBack}>
                  Take back to edit
                </button>
              </div>
            )
          )}
          <History steps={view.steps} />
        </>
      }
      schedule={<Schedule figures={figures} />}
    />
  );
}

/** The Business Head on a submitted one: what the executive sent, then Approve and send, or Decline with a note. */
function HeadDecision({
  project,
  title,
  view,
  by,
  decline,
}: {
  project: ProjectView;
  title: string;
  view: RevisedPricingView;
  by: PersonId;
  decline: boolean;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const declineRef = useRef<HTMLButtonElement>(null);
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  useOnHidden(() => {
    setDeclining(false);
    setNote("");
    setError("");
  });
  const busy = pause.pending !== null;
  const client = clientFirst(project);
  const from = firm.person(view.submittedBy ?? view.preparedBy)?.first ?? "the team";
  const off = offRack(view.addOns, (preset, id) => firm.presetAddOn(preset, id, project.id));

  const approve = (origin: HTMLElement) => {
    if (busy) return;
    pause.start({
      verb: "Sending",
      what: `Revised pricing for ${title}, approved and sent to ${client}`,
      origin,
      commit: () => {
        demo.headApproveRevisedPricing(project.id, by);
      },
    });
  };

  const sendBack = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const words = note.trim();
    if (!words) {
      setError("Write what to change.");
      noteRef.current?.focus();
      return;
    }
    pause.start({
      what: `Revised pricing for ${title}, declined`,
      commit: () => {
        demo.headDeclineRevisedPricing(project.id, by, words);
      },
    });
  };

  const cancel = () => {
    flushSync(() => {
      setDeclining(false);
      setError("");
    });
    declineRef.current?.focus();
  };

  return (
    <section aria-labelledby={`${ids}-head`} className="glass-strong grid gap-3 p-4">
      <div className="grid gap-0.5">
        <h3 id={`${ids}-head`} className="text-17 font-semibold">
          Your approval
        </h3>
        <p className="text-13 text-ink-soft">
          From {from}
          {view.submittedAt && ` · ${formatStampShort(view.submittedAt)}`}
        </p>
      </div>
      {/* What the client reads with it: an answer sent with it, and the line saved with it. */}
      {(view.submitNote || view.note) && (
        <div className="glass-inner grid gap-0.5 p-3">
          <p className="text-13 text-ink-soft">Line for {client}</p>
          {view.submitNote && <p className="text-15">“{view.submitNote}”</p>}
          {view.note && <p className="text-15">“{view.note}”</p>}
        </div>
      )}
      {off.length > 0 && (
        <div className="grid gap-1.5">
          <p className="text-13 font-semibold text-ink-soft">Not at rack rate</p>
          <ul className="grid gap-1">
            {off.map((o) => (
              <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-15">
                <span className="min-w-0">{o.name}</span>
                <span className="figure text-13 text-ink-soft">{o.words}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {declining ? (
        <form onSubmit={sendBack} noValidate aria-label="Decline" className="grid gap-2">
          <label htmlFor={`${ids}-note`} className="text-15 font-semibold">
            What to change
          </label>
          <textarea
            ref={noteRef}
            id={`${ids}-note`}
            rows={3}
            maxLength={300}
            className="glass-field min-h-[5rem] w-full px-3 py-2 text-15 leading-snug text-ink"
            value={note}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${ids}-error` : undefined}
            onChange={(e) => {
              setNote(e.target.value);
              if (error) setError("");
            }}
          />
          <p id={`${ids}-error`} aria-live="polite" className={error ? "late-text text-15" : "sr-only"}>
            {error}
          </p>
          <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>
            Decline and send note
          </button>
          <button type="button" className="btn btn-glass" onClick={cancel}>
            Cancel
          </button>
        </form>
      ) : (
        <div className="grid gap-2">
          <button type="button" className="btn btn-primary" aria-disabled={busy || undefined} onClick={(e) => approve(e.currentTarget)}>
            Approve and send to {client}
          </button>
          {decline && (
            <button
              ref={declineRef}
              type="button"
              className="btn btn-glass"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (busy) return;
                flushSync(() => setDeclining(true));
                noteRef.current?.focus();
              }}
            >
              Decline
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// ---- The editor: draft, declined, or sent back ----

function Editor({
  project,
  title,
  view,
  by,
  forward,
}: {
  project: ProjectView;
  /** The project as the pause line names it (its code for business development). */
  title: string;
  view: RevisedPricingView | null;
  by: PersonId;
  /** Where Send takes it: the client (the Business Head's own) or the Business Head (an executive's). */
  forward: "client" | "head" | null;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const menuRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);
  // Each add-on's first field, by line id, to take focus when the line is added or is wrong.
  const lineRefs = useRef(new Map<string, HTMLInputElement>());
  const lineRef = (id: string) => (el: HTMLInputElement | null) => {
    if (el) lineRefs.current.set(id, el);
    else lineRefs.current.delete(id);
  };
  const signed = signedAddOns(project, firm.drafts);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(view, project, signed));
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  // Figures tried and not saved go when the screen is left, as on the other estimate screens.
  useOnHidden(() => {
    setDraft(draftFrom(view, project, signed));
    setAdding(false);
    setError("");
  });

  const rows: SpreadRow[] = view
    ? view.schedule.map((r) => ({ n: r.n, name: r.name, percent: r.percent, amount: r.before, fixed: r.fixed, paid: r.paid }))
    : spreadRowsOf(project, firm.payments(project.id));
  const figures = liveFigures(draft, view, project, rows);
  const dirty = !view || !sameDraft(draft, draftFrom(view, project, signed));
  const busy = pause.pending !== null;
  const client = clientFirst(project);
  const head = firm.person(firm.businessHead)?.first ?? "the Business Head";
  const question = view?.state === "returned";

  const edit = (next: Draft) => {
    setError("");
    setDraft(next);
  };
  const editLine = (id: string, patch: Partial<LineDraft>) =>
    edit({ ...draft, lines: draft.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  const nextId = () => {
    const used = new Set(draft.lines.map((l) => l.id));
    let i = draft.lines.length + 1;
    while (used.has(`a${i}`)) i++;
    return `a${i}`;
  };
  /** A preset as a line for this project, at the rack rate as the admin left it. */
  const rackLine = (preset: RevisedPreset, id: string) =>
    presetAddOn(preset, id, { plotPerimeter: project.plotPerimeter, specId: view?.specId ?? project.specId }, firm.rackRates);
  const add = (preset: RevisedPreset | "other") => {
    const id = nextId();
    const line = preset === "other" ? lineFrom({ id, name: "", amount: 0 }) : lineFrom(rackLine(preset, id));
    // A preset with a quantity starts empty, so the person types it rather than reading a zero.
    if (line.kind === "qty" && line.qty === "0") line.qty = "";
    // A rack rate not entered yet: the figure starts empty and the line asks for it.
    if (preset !== "other" && figureMissing(line)) {
      line.ask = true;
      if (line.amount === "0") line.amount = "";
      if (line.rate === "0") line.rate = "";
      if (line.fixed === "0") line.fixed = "";
    }
    flushSync(() => {
      edit({ ...draft, lines: [...draft.lines, line] });
      setAdding(false);
    });
    lineRefs.current.get(id)?.focus();
  };
  const presetsLeft = REVISED_PRESETS.filter((pr) => !draft.lines.some((l) => l.preset === pr.id));

  const check = (): boolean => {
    if (!(num(draft.area) > 0)) {
      setError("Enter the final built-up area.");
      areaRef.current?.focus();
      return false;
    }
    const unnamed = draft.lines.find((l) => !l.name.trim());
    if (unnamed) {
      setError("Name each item.");
      lineRefs.current.get(unnamed.id)?.focus();
      return false;
    }
    // An item at nil would reach the client as "₹0": enter its figure or take it off. A wall
    // needs its rate per ft and its fixed sum.
    const empty = draft.lines.find(
      (l) => addOnAmount(inputOf(l), project.plotPerimeter) <= 0 || (l.kind === "wall" && figureMissing(l)),
    );
    if (empty) {
      setError(`Enter the figure for ${empty.name.trim().toLowerCase()}, or take it off.`);
      lineRefs.current.get(empty.id)?.focus();
      return false;
    }
    return true;
  };

  const save = () => {
    if (busy || !check()) return;
    if (!dirty) {
      setError("Nothing changed since the last save.");
      return;
    }
    const input = { area: num(draft.area), addOns: draft.lines.map(inputOf), note: draft.note };
    pause.start({
      what: `Revised pricing for ${title}, saved`,
      commit: () => {
        demo.saveRevisedPricing(project.id, input, by);
      },
    });
  };

  const sendNow = (event?: FormEvent) => {
    event?.preventDefault();
    if (!forward || busy || !check()) return;
    const input = { area: num(draft.area), addOns: draft.lines.map(inputOf), note: draft.note };
    const words = answer;
    pause.start({
      verb: "Sending",
      what: forward === "head" ? `Revised pricing for ${title}, to ${head} for approval` : `Revised pricing for ${title}, to ${client}`,
      commit: () => {
        if (dirty && !demo.saveRevisedPricing(project.id, input, by)) return;
        demo.sendRevisedPricing(project.id, by, words);
      },
    });
  };

  const field = "glass-field figure min-h-11 w-full px-3 text-15 text-ink";

  return (
    <form onSubmit={sendNow} noValidate aria-label="Revised pricing">
      <Layout
        main={
          <Panel title="Area and add-ons" strong>
            <div className="grid gap-4">
              <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-x-4">
                <div className="grid gap-1.5">
                  <label htmlFor={`${ids}-area`} className="text-15 font-semibold">
                    Final built-up area
                  </label>
                  <span className="relative block max-w-56">
                    <input
                      ref={areaRef}
                      id={`${ids}-area`}
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      className={`${field} pr-14`}
                      value={grouped(draft.area)}
                      onChange={(e) => edit({ ...draft, area: digits(e.target.value, 6) })}
                      aria-describedby={`${ids}-area-was`}
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-13 text-ink-soft">
                      sq ft
                    </span>
                  </span>
                  <span id={`${ids}-area-was`} className="text-13 text-ink-soft">
                    Signed {figures.area.before.toLocaleString("en-IN")} sq ft
                    {figures.area.change !== 0 && <span className="font-semibold text-ink"> · {areaDelta(figures.area.change)}</span>}
                  </span>
                </div>
                <p className="grid sm:justify-items-end">
                  <span className="figure text-17">
                    <span className="sr-only">Area at the signed rate: </span>
                    {inr(figures.areaValue.amount)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-13 text-ink-soft">
                    <Icon name="lock" className="size-3" />
                    <span className="figure">{`× ${inr(figures.rate)}/sq ft`}</span>
                    <span className="sr-only">, the signed rate, locked</span>
                  </span>
                </p>
              </div>

              <div className="grid gap-2">
                <h3 className="text-15 font-semibold">Add-ons</h3>
                {draft.lines.length === 0 && <p className="text-15 text-ink-soft">None yet.</p>}
                {/* Lines go on one row only when the list itself is wide: beside the totals (1024–1280 px)
                    the main column is narrow, and the name would be squeezed under the fields. */}
                <ul className="@container grid gap-2">
                  {draft.lines.map((line) => {
                    const fig = figures.lines.find((f) => f.id === line.id);
                    const label = line.name.trim() || "New item";
                    return (
                      <li
                        key={line.id}
                        className="glass-inner grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-2 p-3 @xl:grid-cols-[minmax(0,1fr)_auto_auto_auto] @xl:gap-x-3"
                      >
                        {line.preset ? (
                          <span className="col-start-1 row-start-1 min-w-0 text-15 leading-snug font-semibold">
                            {line.name}
                          </span>
                        ) : (
                          <input
                            ref={lineRef(line.id)}
                            type="text"
                            autoComplete="off"
                            maxLength={60}
                            placeholder="Item"
                            aria-label="Item name"
                            className="glass-field col-start-1 row-start-1 min-h-11 w-full min-w-0 px-3 text-15 text-ink"
                            value={line.name}
                            onChange={(e) => editLine(line.id, { name: e.target.value })}
                          />
                        )}
                        <span className="figure col-start-2 row-start-1 text-15 whitespace-nowrap @xl:col-start-3">
                          {inr(fig?.amount ?? 0)}
                        </span>
                        <button
                          type="button"
                          className="col-start-3 row-start-1 inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-white/60 hover:text-ink @xl:col-start-4"
                          aria-label={`Remove ${label}`}
                          onClick={() => edit({ ...draft, lines: draft.lines.filter((l) => l.id !== line.id) })}
                        >
                          <Icon name="plus" className="size-4 rotate-45" />
                        </button>
                        <div className="col-span-3 row-start-2 flex flex-wrap items-center gap-2 text-15 text-ink-soft @xl:col-span-1 @xl:col-start-2 @xl:row-start-1 @xl:justify-end">
                          {line.kind === "sum" && (
                            <Money
                              inputRef={line.preset ? lineRef(line.id) : undefined}
                              label={`${label}, amount before GST`}
                              value={line.amount}
                              onChange={(v) => editLine(line.id, { amount: v })}
                              className="w-44"
                            />
                          )}
                          {line.kind === "qty" && (
                            <>
                              <Qty
                                inputRef={line.preset ? lineRef(line.id) : undefined}
                                label={`${label}, ${line.unit ?? "quantity"}`}
                                unit={line.unit}
                                value={line.qty}
                                onChange={(v) => editLine(line.id, { qty: v })}
                              />
                              <span aria-hidden="true">×</span>
                              <Money
                                label={`${label}, rate per ${line.unit ?? "unit"}`}
                                value={line.rate}
                                onChange={(v) => editLine(line.id, { rate: v })}
                                className="w-32"
                              />
                            </>
                          )}
                          {line.kind === "wall" && (
                            <>
                              <Qty
                                inputRef={lineRef(line.id)}
                                label={`${label}, plot perimeter in ft`}
                                unit="ft"
                                value={line.qty}
                                onChange={(v) => editLine(line.id, { qty: v })}
                              />
                              <span aria-hidden="true">×</span>
                              <Money
                                label={`${label}, rate per ft`}
                                value={line.rate}
                                onChange={(v) => editLine(line.id, { rate: v })}
                                className="w-28"
                              />
                              {/* The fixed sum wraps with its plus, never leaving it at a line end. */}
                              <span className="flex items-center gap-2">
                                <span aria-hidden="true">+</span>
                                <Money
                                  label={`${label}, fixed sum`}
                                  value={line.fixed}
                                  onChange={(v) => editLine(line.id, { fixed: v })}
                                  className="w-36"
                                />
                              </span>
                            </>
                          )}
                        </div>
                        {line.ask && figureMissing(line) && (
                          <p className="col-span-full flex items-center gap-1.5 text-13 text-ink-soft">
                            <StatusChip tone="waiting">To enter</StatusChip>
                            No rack rate yet. Type the figure.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div>
                  <button
                    ref={menuRef}
                    type="button"
                    className="btn btn-glass min-h-11 gap-1.5 px-4 text-15"
                    aria-expanded={adding}
                    aria-controls={`${ids}-add`}
                    onClick={() => {
                      flushSync(() => setAdding(!adding));
                      if (!adding) firstOptionRef.current?.focus();
                    }}
                  >
                    <Icon name="plus" />
                    Add
                  </button>
                  {adding && (
                    <ul
                      id={`${ids}-add`}
                      aria-label="Add an item"
                      className="glass-inner enter-row mt-2 grid gap-1 p-1.5 sm:grid-cols-2"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setAdding(false);
                          menuRef.current?.focus();
                        }
                      }}
                    >
                      {[
                        ...presetsLeft.map((pr) => ({
                          id: pr.id as RevisedPreset | "other",
                          name: pr.name,
                          hint: presetHint(pr.hint, rackLine(pr.id, "hint")),
                        })),
                        { id: "other" as const, name: "Other", hint: "Name and amount" },
                      ].map(
                        (o, i) => (
                          <li key={o.id}>
                            <button
                              ref={i === 0 ? firstOptionRef : undefined}
                              type="button"
                              className="grid min-h-11 w-full cursor-pointer rounded-xl px-3 py-1.5 text-left hover:bg-white/70"
                              onClick={() => add(o.id)}
                            >
                              <span className="text-15 font-semibold">{o.name}</span>
                              <span className="text-13 text-ink-soft">{o.hint}</span>
                            </button>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </div>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor={`${ids}-note`} className="text-15 font-semibold">
                  Note for {client} <span className="font-normal text-ink-soft">(optional)</span>
                </label>
                <textarea
                  id={`${ids}-note`}
                  rows={2}
                  maxLength={300}
                  className="glass-field min-h-[4.5rem] w-full px-3 py-2 text-15 leading-snug text-ink"
                  value={draft.note}
                  onChange={(e) => edit({ ...draft, note: e.target.value })}
                />
              </div>
            </div>
          </Panel>
        }
        aside={
          <>
            <Totals figures={figures} />
            <div className="glass grid gap-3 p-4">
              {question && (
                <div className="grid gap-1.5">
                  <label htmlFor={`${ids}-answer`} className="text-15 font-semibold">
                    Your answer
                  </label>
                  <textarea
                    id={`${ids}-answer`}
                    rows={3}
                    maxLength={400}
                    className="glass-field min-h-[5rem] w-full px-3 py-2 text-15 leading-snug text-ink"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                  />
                </div>
              )}
              <div className="grid gap-2">
                {forward && (
                  <button type="submit" className="btn btn-primary" aria-disabled={busy || undefined}>
                    {forward === "head" ? `Send to ${head} for approval` : `Send to ${client}`}
                  </button>
                )}
                <button type="button" className="btn btn-glass" aria-disabled={busy || undefined} onClick={save}>
                  Save draft
                </button>
              </div>
              <p aria-live="polite" className={error ? "late-text text-15" : "sr-only"}>
                {error}
              </p>
              {forward === "head" && <p className="text-13 text-ink-soft">{`${client} sees it once ${head} approves.`}</p>}
              {!dirty && view && <p className="text-13 text-ink-soft">Saved {formatStampShort(view.savedAt)}</p>}
            </div>
            {view && <History steps={view.steps} />}
          </>
        }
        schedule={<Schedule figures={figures} />}
      />
    </form>
  );
}

// ---- Number fields, grouped as the firm writes them ----

function Money({
  inputRef,
  label,
  value,
  onChange,
  className = "",
}: {
  inputRef?: (el: HTMLInputElement | null) => void;
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <span className={`relative block ${className}`}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-15 text-ink-soft">
        ₹
      </span>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        className="glass-field figure min-h-11 w-full pr-3 pl-7 text-15 text-ink"
        value={grouped(value)}
        onChange={(e) => onChange(digits(e.target.value))}
      />
    </span>
  );
}

function Qty({
  inputRef,
  label,
  unit,
  value,
  onChange,
}: {
  inputRef?: (el: HTMLInputElement | null) => void;
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <span className="relative block w-32">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        className="glass-field figure min-h-11 w-full pr-12 pl-3 text-15 text-ink"
        value={grouped(value)}
        onChange={(e) => onChange(digits(e.target.value, 6))}
      />
      {unit && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-13 text-ink-soft">
          {unit}
        </span>
      )}
    </span>
  );
}

