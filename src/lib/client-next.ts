/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm } from "./firm";
import type { PersonId, ProjectId } from "./firm-data";
import { dayCount, formatShortDate, inr } from "./format";
import type { PaymentStageView, Tone } from "./portal";
import { PRICING_HREF } from "./pricing";
import { CLIENT_CHANGES_HREF } from "./project-routes";
import type { Projection } from "./projection";
import { completeWords, instalmentName, instalmentOpens, PRICE_WORDS, stageFigure, stageTitle } from "./words";

// The client's "Next for you" and her tab badges, worked out once (step 1, D1 and D10), so the
// list and the badges always count the same things: every row belongs to one place, and a
// place's badge is the number of rows that belong to it. The first row is the next payment
// while an instalment is due, with GST: "Next payment ₹10,27,780 by 16 Nov". Only this house:
// another house of hers (the farm cottage) shows as one line in her person menu
// (otherHouseNotes), never on this home. Pure.

/** The place a row belongs to: a tab, or Hours in the person menu. */
type ClientPlace = "/client/payments" | "/client/designs" | "/client/changes" | "/client/hours";

export type ClientNextKind = "payment" | "letter" | "schedule" | "pricing" | "design" | "fee" | "change" | "site-change";

/** One row of "Next for you". The same shape as the home's NextAction, plus where it belongs. */
export type ClientNextItem = {
  key: string;
  kind: ClientNextKind;
  /** The verb line: "Next payment ₹10,27,780 by 16 Nov", "Approve door frames". */
  title: string;
  /** What it is about: "Instalment 5 · opens stage 5", "Stage 4". */
  subject: string;
  chip: { tone: Tone; words: string };
  href: string;
  cta: string;
  /** The place whose badge counts it. */
  place: ClientPlace;
};

type ClientNext = {
  projectId: ProjectId;
  /** Payment first (overdue before on time), then revised pricing, designs, fees, changes, letters, a schedule change. */
  items: ClientNextItem[];
  /** items.length: the number "Next for you" shows, and the sum of the badges. */
  count: number;
  /** Each place's badge. The tab badges (Payments, Designs, Changes) plus Hours (in the person menu) add up to `count`. */
  byPlace: Record<ClientPlace, number>;
  /** The next payment row, when an instalment is due; null otherwise. */
  payment: ClientNextItem | null;
};

function dueChip(s: PaymentStageView): { tone: Tone; words: string } {
  if (s.overdueDays > 0) return { tone: "late", words: `Overdue ${dayCount(s.overdueDays)}` };
  // On time, the row's title already says "by 16 Nov": the chip says where the payment stands.
  // Her words: "Letter coming" while no letter was raised (never "Demand letter raised" then).
  return { tone: s.tone, words: s.clientStatus };
}

/** "Instalment 5 · opens stage 5"; with part of it in, "Sign-up · ₹2,50,000 received, ₹1,48,840 left". */
function subjectOf(s: PaymentStageView): string {
  // Nothing to open once its stage is under way (a house brought in while being built).
  const opens = s.unlocksBegun ? "" : instalmentOpens(s.n);
  const name = opens ? `${instalmentName(s.n)} · ${opens.charAt(0).toLowerCase()}${opens.slice(1)}` : instalmentName(s.n);
  return s.partWords ? `${name} · ${s.partWords}` : name;
}

/**
 * What waits on the client for one house. Pass `projection` (useProjection()) for Iyer
 * Residence so a schedule change she must answer is counted; without it, a split waiting on
 * her is read from the firm.
 */
export function clientNext(firm: Firm, projectId: ProjectId, projection?: Pick<Projection, "waiting"> | null): ClientNext {
  const items: ClientNextItem[] = [];
  const payments = firm.payments(projectId);

  // The payment: every instalment with its letter out and not yet paid, overdue first.
  const due = payments.filter((s) => s.canMarkPaid).sort((a, b) => b.overdueDays - a.overdueDays || a.n - b.n);
  due.forEach((s, i) => {
    const amount = inr(s.outstanding);
    const by = s.dueDate ? formatShortDate(s.dueDate) : "";
    items.push({
      key: `pay:${s.n}`,
      kind: "payment",
      title:
        s.overdueDays > 0
          ? `Payment overdue ${amount}${by ? `, due ${by}` : ""}`
          : `${i === 0 ? "Next payment" : "Payment"} ${amount}${by ? ` by ${by}` : ""}`,
      subject: subjectOf(s),
      chip: dueChip(s),
      // Straight to this instalment's own "I have paid" form, open, with its reference field: the
      // button never reads as done when it only opens a page (F49).
      href: `/client/payments#pay-${s.n}`,
      // One word to pay on every client screen: "I have paid" (Payments, Changes, here).
      cta: "I have paid",
      place: "/client/payments",
    });
  });

  // Her changes on site (12 Dec): the cost to approve, then the payment once the link is sent.
  // After the instalment's payment row, so the next instalment stays first.
  for (const c of firm.clientSiteChanges(projectId)) {
    if (c.state === "with-client")
      items.push({
        key: `change:${c.id}:approve`,
        kind: "site-change",
        title: "Approve the change",
        subject: c.what,
        chip: { tone: "waiting", words: c.amount === 0 ? "No extra cost" : c.total !== null ? `${inr(c.total)} with GST` : "Waiting" },
        href: CLIENT_CHANGES_HREF.change(c.id),
        cta: "Review",
        place: "/client/changes",
      });
    else if (c.state === "to-pay")
      items.push({
        key: `change:${c.id}:pay`,
        kind: "site-change",
        title: c.total !== null ? `Pay for the change ${inr(c.total)}` : "Pay for the change",
        subject: c.what,
        chip: { tone: "waiting", words: c.link ? `Link sent by ${c.link.viaWords}` : "Waiting" },
        href: CLIENT_CHANGES_HREF.change(c.id),
        cta: "I have paid",
        place: "/client/changes",
      });
  }

  // Revised pricing for this house: the pricing, then its new schedule. It changes what she pays.
  const priced = firm.revisedPricingFor(projectId);
  if (priced?.state === "sent")
    items.push({
      key: `pricing:${priced.id}`,
      kind: "pricing",
      title: "Approve revised pricing",
      subject: `Total ${inr(priced.netCost.total)} ${PRICE_WORDS.withGst}`,
      chip: { tone: "waiting", words: priced.validUntil ? `By ${formatShortDate(priced.validUntil)}` : "Waiting" },
      href: PRICING_HREF.client,
      cta: "Review",
      place: "/client/payments",
    });
  else if (priced?.scheduleState === "waiting")
    items.push({
      key: `pricing:${priced.id}:schedule`,
      kind: "pricing",
      title: "Approve the new payment schedule",
      subject: "Revised pricing",
      chip: { tone: "waiting", words: "Waiting" },
      href: PRICING_HREF.clientSchedule,
      cta: "Review",
      place: "/client/payments",
    });

  // Designs and selections to approve, in open stages only, in the workflow's order.
  for (const stage of firm.designStages(projectId)) {
    if (stage.locked) continue;
    for (const d of stage.items) {
      if (d.status !== "waiting") continue;
      items.push({
        key: `design:${d.id}`,
        kind: "design",
        title: d.milestone ? `Approve ${d.title.toLowerCase()}` : "Approve design",
        subject: d.milestone ? stageTitle(d.milestone) : d.title,
        chip: {
          tone: "waiting",
          words: [d.version ? `Version ${d.version}` : "", d.neededBy ? `by ${formatShortDate(d.neededBy)}` : ""].filter(Boolean).join(" · ") || "Waiting",
        },
        href: "/client/designs",
        cta: "Review",
        place: "/client/designs",
      });
    }
  }

  // Architect time the Project Head approved, waiting for her yes.
  for (const r of firm.requestsFor(projectId)) {
    if (r.status !== "fee-with-client" || !r.fee || r.escalation?.open) continue;
    items.push({
      key: `fee:${r.id}`,
      kind: "fee",
      title: "Approve cost",
      subject: r.title,
      chip: { tone: "waiting", words: `${inr(r.fee.total)} with GST` },
      href: "/client/hours#requests",
      cta: "Review cost",
      place: "/client/hours",
    });
  }

  // Priced changes to decide.
  for (const c of firm.timeline(projectId)?.pending ?? []) {
    items.push({
      key: `change:${c.id}`,
      kind: "change",
      title: "Decide on change",
      subject: c.title,
      chip: c.days > 0 ? { tone: "late", words: `Adds ${dayCount(c.days)}` } : { tone: "waiting", words: "Waiting" },
      href: "/client/changes",
      cta: "Review change",
      place: "/client/changes",
    });
  }

  // A demand letter she may ask for.
  for (const s of payments) {
    if (!s.canRequestLetter) continue;
    items.push({
      key: `letter:${s.n}`,
      kind: "letter",
      title: "Ask for the demand letter",
      subject: `${instalmentName(s.n)} · due the week of ${formatShortDate(s.expectedDueDate)}`,
      chip: { tone: "waiting", words: s.status },
      href: "/client/payments",
      cta: "Open payments",
      place: "/client/payments",
    });
  }

  // A split of an instalment waiting on her answer.
  const schedule = projection
    ? projection.waiting.filter((w) => w.kind === "schedule").map((w) => ({ key: w.key, title: w.title }))
    : (firm.project(projectId)?.milestones ?? []).filter((m) => m.pendingSplit).map((m) => ({ key: `schedule:${m.n}`, title: `A change to your schedule: instalment ${m.n} in two parts` }));
  for (const w of schedule)
    items.push({
      key: w.key,
      kind: "schedule",
      title: w.title,
      subject: "Payments",
      chip: { tone: "waiting", words: "Waiting" },
      href: "/client/payments#schedule-change",
      cta: "Review change",
      place: "/client/payments",
    });

  const byPlace: Record<ClientPlace, number> = { "/client/payments": 0, "/client/designs": 0, "/client/changes": 0, "/client/hours": 0 };
  for (const x of items) byPlace[x.place] += 1;
  return { projectId, items, count: items.length, byPlace, payment: items.find((x) => x.kind === "payment") ?? null };
}

/** One line for the client's person menu about another house of hers: "Iyer Farm Cottage · revised pricing to review". */
export type OtherHouseNote = { projectId: ProjectId; words: string; href: string };

/**
 * What waits on the client for her other houses, for her person menu only (D10): one line per
 * house while it has revised pricing (or its new schedule) for her to approve. Nothing about
 * another house shows anywhere else on this house's screens.
 */
export function otherHouseNotes(firm: Firm, clientId: PersonId, projectId: ProjectId): OtherHouseNote[] {
  const out: OtherHouseNote[] = [];
  for (const p of firm.projects) {
    if (p.id === projectId || p.phase === "draft" || !firm.isClientOf(p.id, clientId)) continue;
    const priced = firm.revisedPricingFor(p.id);
    if (priced?.state === "sent") out.push({ projectId: p.id, words: `${p.name} · revised pricing to review`, href: PRICING_HREF.client });
    else if (priced?.scheduleState === "waiting") out.push({ projectId: p.id, words: `${p.name} · new payment schedule to approve`, href: PRICING_HREF.clientSchedule });
  }
  return out;
}

/** The client's whole-house figure, the same as staff cards (firm.projectProgressView). */
type ClientProgress = {
  /** 0 to 100, as on every staff card. */
  percent: number;
  /** "42% complete". */
  completeWords: string;
  /** The open stage's own figure, labelled: "Stage 4: 55%"; null when no stage is open. */
  stageFigure: string | null;
  /** "Stage 4 · First floor block work", or the progress words ("Design: 68%", "Handed over"). */
  stageWords: string;
};

export function clientProgress(firm: Firm, projectId: ProjectId): ClientProgress {
  const view = firm.projectProgressView(projectId);
  const open = firm.stageBoard(projectId)?.open ?? null;
  return {
    percent: view.percent,
    completeWords: completeWords(view.percent),
    stageFigure: open ? stageFigure(open.n, open.percent) : null,
    stageWords: open ? stageTitle(open.n, open.label) : view.words,
  };
}
