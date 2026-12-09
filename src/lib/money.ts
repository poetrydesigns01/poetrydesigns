/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { TODAY } from "./demo-data";
import { estimate, estimateInputFor, priced, type Priced } from "./estimate";
import type { Firm } from "./firm";
import type { ProjectId } from "./firm-data";
import { addDays, inr } from "./format";
import type { PaymentStageView } from "./portal";
import { mondayOf } from "./workflow-plan";
import { instalmentsPaidWords, PRICE_WORDS } from "./words";

// Money said the same way on every screen (step 1, D3).
// Client: the with-GST figure first and largest, the before-GST figure second and smaller; a
// "% paid" is with-GST paid against the with-GST total. Staff: every rupee tile or total says
// "before GST" or "with GST". The staff Estimate tab shows one "Client pays" box. Pure.

/** "₹87.1 L", "₹1.03 Cr", "₹72,688": a short figure for a tile or a line. */
export function inrShort(amount: number): string {
  const sign = amount < 0 ? "−" : "";
  const a = Math.abs(Math.round(amount));
  const trim = (figure: string) => figure.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
  if (a >= 1e7) return `${sign}₹${trim((a / 1e7).toFixed(2))} Cr`;
  if (a >= 1e5) return `${sign}₹${trim((a / 1e5).toFixed(1))} L`;
  return `${sign}${inr(a)}`;
}

/** "₹1,02,77,800 with GST". */
export function withGstWords(total: number, short = false): string {
  return `${short ? inrShort(total) : inr(total)} ${PRICE_WORDS.withGst}`;
}

/** "₹87,10,000 before GST". */
export function beforeGstWords(amount: number, short = false): string {
  return `${short ? inrShort(amount) : inr(amount)} ${PRICE_WORDS.beforeGst}`;
}

/**
 * One figure both ways, in the order each reader takes it. Client: `first` is with GST (big),
 * `second` before GST (small). Staff: the same pair; a tile shows `first` and its basis in words.
 */
type GstPair = {
  amount: number;
  gst: number;
  total: number;
  /** "₹1,02,77,800 with GST": show it first and largest. */
  first: string;
  /** "₹87,10,000 before GST": second and smaller. */
  second: string;
  /** "₹1.03 Cr with GST". */
  firstShort: string;
  /** "₹87.1 L before GST". */
  secondShort: string;
};

/** A before-GST amount (or a Priced) as a pair: with GST first, before GST second. */
export function gstPair(value: number | Priced): GstPair {
  const p = typeof value === "number" ? priced(value) : value;
  return {
    amount: p.amount,
    gst: p.gst,
    total: p.total,
    first: withGstWords(p.total),
    second: beforeGstWords(p.amount),
    firstShort: withGstWords(p.total, true),
    secondShort: beforeGstWords(p.amount, true),
  };
}

/** A staff tile's figure with its basis: "₹47.9 L before GST", "₹56.5 L with GST". */
export function moneyWords(amount: number, basis: "before" | "with", short = true): string {
  return basis === "with" ? withGstWords(amount, short) : beforeGstWords(amount, short);
}

/** Whole percent of `part` against `whole`, both on the same basis; 0 when there is no whole. */
function percentOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

// ---- What the client has paid ----

export type PaidSummary = {
  /** Every instalment's total, with GST (sign-up and instalments 1 to 10). */
  total: number;
  /** Received so far, with GST. */
  paid: number;
  /** paid against total, both with GST: "55% paid". */
  percent: number;
  /** "55% paid". */
  percentWords: string;
  /** "₹56,52,790 of ₹1,02,77,800 with GST". */
  words: string;
  /** The same, before GST, for small print (received amounts are split by their GST share). */
  paidBeforeGst: number;
  totalBeforeGst: number;
};

/** What a client has paid: with GST against the with-GST total. */
export function paidSummary(payments: PaymentStageView[]): PaidSummary {
  const total = payments.reduce((sum, s) => sum + s.total, 0);
  const paid = payments.reduce((sum, s) => sum + s.received, 0);
  const totalBeforeGst = payments.reduce((sum, s) => sum + s.amount, 0);
  const paidBeforeGst = payments.reduce((sum, s) => sum + (s.total > 0 ? Math.round((s.received * s.amount) / s.total) : 0), 0);
  const percent = percentOf(paid, total);
  return {
    total,
    paid,
    percent,
    percentWords: `${percent}% paid`,
    words: `${inr(paid)} of ${inr(total)} ${PRICE_WORDS.withGst}`,
    paidBeforeGst,
    totalBeforeGst,
  };
}

// ---- The Estimate tab's one box ----

type ClientPaysLine = {
  key: "house" | "changes" | "net" | "around" | "total";
  /** "House", "Changes", "Net cost", "Around the house", "Total, house and around it". */
  label: string;
  /** One short line under the label, or "": "As signed, 3,200 sq ft at ₹2,600", "Addendum 1". */
  note: string;
  /** Before GST, its GST and with GST. */
  amount: number;
  gst: number;
  total: number;
};

export type ClientPays = {
  projectId: ProjectId;
  /** "Client pays". */
  title: string;
  /**
   * House + Changes = Net cost (what the instalments follow, and what the client's "Total with
   * GST" is with GST), + Around the house (billed apart from the instalments) = the total, in
   * that order. Changes is left out when there are none.
   */
  lines: ClientPaysLine[];
  house: Priced;
  changes: Priced;
  around: Priced;
  total: Priced;
  /** The Net cost (House + Changes): what the instalments follow. */
  netCost: Priced;
  /** "₹96,16,000 before GST", "₹1,13,46,880 with GST". */
  totalWords: { before: string; with: string };
  /** The bottom line's label: "Total, house and around it" ("Total" when nothing is around the house). */
  totalLabel: string;
};

/**
 * What the client pays for a project, as one box (D3): the house as signed (Contract value),
 * the approved changes on top (Net cost less Contract value), and the work around the house
 * (Part B of the estimate, as agreed), each before GST, its GST and with GST, then the total.
 * The instalments (and so the client's own "Total with GST") cover the Net cost only: Part B is
 * billed apart from them. So the box says the Net cost as a line of its own, with the same
 * with-GST figure the client sees, before adding Part B, and its bottom line is never called
 * plain "Total with GST". Whether Part B should join the instalments is a question for Poetry.
 */
export function clientPays(firm: Firm, projectId: ProjectId): ClientPays | null {
  const p = firm.project(projectId);
  if (!p) return null;
  const house = p.signedContract;
  const net = p.netCost;
  const changeAmount = Math.max(0, net.amount - house.amount);
  const changes: Priced = { amount: changeAmount, gst: net.gst - house.gst, total: net.total - house.total };
  const input = estimateInputFor(projectId, firm, { agreed: true });
  const partB = input ? estimate(input).partB : { amount: 0, gst: 0, total: 0, items: [] };
  const around: Priced = { amount: partB.amount, gst: partB.gst, total: partB.total };
  const total: Priced = { amount: net.amount + around.amount, gst: net.gst + around.gst, total: net.total + around.total };
  const rate = p.ratePerSqFt;
  const area = rate > 0 ? Math.round(house.amount / rate) : 0;
  const addenda = p.valueHistory.filter((v) => v.label !== "Signed" && v.label !== "As signed").map((v) => v.label);
  const lines: ClientPaysLine[] = [
    { key: "house", label: PRICE_WORDS.house, note: area > 0 ? `As signed, ${area.toLocaleString("en-IN")} sq ft at ${inr(rate)}` : "As signed", ...house },
    ...(changeAmount > 0 ? [{ key: "changes" as const, label: PRICE_WORDS.changes, note: addenda.join(", "), ...changes }] : []),
    // With nothing around the house the Net cost is the total, so it is said once, at the bottom.
    ...(around.amount > 0
      ? [
          { key: "net" as const, label: PRICE_WORDS.net, note: "Paid in the sign-up and ten instalments", ...net },
          { key: "around" as const, label: PRICE_WORDS.around, note: [partB.items.map((i) => i.name).join(", "), "billed apart from the instalments"].filter(Boolean).join(", "), ...around },
        ]
      : []),
    { key: "total", label: around.amount > 0 ? "Total, house and around it" : "Total", note: "", ...total },
  ];
  return {
    projectId,
    title: PRICE_WORDS.clientPays,
    lines,
    house,
    changes,
    around,
    total,
    netCost: net,
    totalWords: { before: beforeGstWords(total.amount), with: withGstWords(total.total) },
    totalLabel: around.amount > 0 ? "Total, house and around it" : "Total",
  };
}

// ---- Money in: the next weeks in one line ----

type MoneyAhead = {
  weeks: number;
  /** With GST, still to come from these instalments. */
  total: number;
  count: number;
  /** "Next 4 weeks: ₹37.2 L from 5 instalments", or "Next 4 weeks: nothing due". */
  words: string;
  items: PaymentStageView[];
};

/**
 * The instalments due over the next `weeks` weeks (this week included, anything overdue or
 * ready to act on counted in), the way Money in's week board sorts them: one line for the top
 * of /staff/finance/money. Pass the payment stages in the viewer's scope.
 */
export function moneyAhead(stages: PaymentStageView[], weeks = 4, today: string = TODAY): MoneyAhead {
  const thisMonday = mondayOf(today);
  const end = addDays(thisMonday, weeks * 7);
  const items = stages.filter((s) => {
    if (s.state === "paid" || s.outstanding <= 0) return false;
    if (s.state === "work-done" || s.state === "client-paid" || s.state === "due") return true;
    return mondayOf(s.expectedDueDate) < end;
  });
  const total = items.reduce((sum, s) => sum + s.outstanding, 0);
  const n = items.length;
  const words =
    n === 0
      ? `Next ${weeks} weeks: nothing due`
      : `Next ${weeks} weeks: ${inrShort(total)} from ${n} ${n === 1 ? "instalment" : "instalments"}`;
  return { weeks, total, count: n, words, items };
}

// ---- Instalments paid ----

/** "Sign-up + 4 of 10 paid": the sign-up said apart from the ten instalments (never "5 / 11"). */
export function instalmentsPaid(payments: Pick<PaymentStageView, "n" | "state">[]): { signUp: boolean; paid: number; of: number; words: string } {
  const signUp = payments.some((s) => s.n === 0 && s.state === "paid");
  const paid = payments.filter((s) => s.n > 0 && s.state === "paid").length;
  return { signUp, paid, of: 10, words: instalmentsPaidWords(signUp, paid) };
}
