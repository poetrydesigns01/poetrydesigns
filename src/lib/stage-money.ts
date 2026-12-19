/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Firm } from "./firm";
import type { ProjectId } from "./firm-data";
import { formatShortDate, inr } from "./format";
import type { PaymentStageView, Tone } from "./portal";
import { PRICE_WORDS } from "./words";

// One stage's money as finance and the admin read it (Poetry, 19 Dec: money in and out moved
// into each project, by stage). The project page's stage row carries it in three short lines,
// and the stage's Money tab heads its instalment with the same words. Office only: the site's
// screens never call this.

export type StageMoney = {
  projectId: ProjectId;
  n: number;
  /** The instalment that opens the stage, or undefined before the payment schedule. */
  instalment: PaymentStageView | undefined;
  /** "Not due", "Letter to raise", "Letter out", "Client says paid", "Paid 4 Nov", "Green signal given 5 Nov". */
  stateWords: string;
  tone: Tone;
  /** The day of procurement's green signal, or null. */
  clearedOn: string | null;
  /** "Instalment 5 · ₹10,27,780 with GST · Paid 4 Nov". */
  line: string;
  /** Checked requests procurement still has to order, those chased, and those with the Project Manager. */
  requests: { toOrder: number; escalated: number; withPm: number };
  /** "Requests: 2 to order · 1 escalated", or "" with none open. */
  requestWords: string;
  /** Before GST: billed, and on order not yet billed. */
  billed: number;
  onOrder: number;
  /** "Out: ₹1,20,000 billed · ₹45,000 on order", before GST, or "" with nothing out. */
  outWords: string;
};

/** Where an instalment stands, in the office's words, and its tone. */
function stateOf(s: PaymentStageView | undefined, clearedOn: string | null): { words: string; tone: Tone } {
  if (!s) return { words: "Not due", tone: "locked" };
  if (s.state === "paid") {
    if (clearedOn && s.n >= 1) return { words: `Green signal given ${formatShortDate(clearedOn)}`, tone: "done" };
    const on = s.receivedAt ? formatShortDate(s.receivedAt.slice(0, 10)) : "";
    return { words: `Paid${on ? ` ${on}` : ""}`, tone: s.awaitingSignal ? "waiting" : "done" };
  }
  if (s.state === "client-paid") return { words: "Client says paid", tone: "waiting" };
  if (s.state === "due") return s.hasLetter ? { words: s.overdueDays > 0 ? `Letter out · overdue ${s.overdueDays} days` : "Letter out", tone: s.overdueDays > 0 ? "late" : "progress" } : { words: "Letter to raise", tone: "waiting" };
  if (s.state === "work-done") return { words: "Letter to raise", tone: "waiting" };
  return { words: "Not due", tone: "locked" };
}

/** Stage n's money on a house (n 1 to 10; 0 is the sign-up). */
export function stageMoneyOf(firm: Firm, projectId: ProjectId, n: number): StageMoney {
  const instalment = firm.payments(projectId).find((s) => s.n === n);
  const clearedOn = n >= 1 ? firm.clearedOn(projectId, n) : null;
  const state = stateOf(instalment, clearedOn);
  const mine = firm.requests.filter((r) => r.projectId === projectId && r.n === n && !r.queued);
  const open = mine.filter((r) => r.approval === "approved" && (r.status === "New" || r.status === "Seen" || r.status === "PO in part"));
  const requests = {
    toOrder: open.length,
    escalated: open.filter((r) => r.escalations.length > 0).length,
    withPm: mine.filter((r) => r.approval === "pending").length,
  };
  const requestWords =
    requests.toOrder + requests.withPm === 0
      ? ""
      : `Requests: ${[
          requests.toOrder > 0 ? `${requests.toOrder} to order` : "",
          requests.escalated > 0 ? `${requests.escalated} escalated` : "",
          requests.withPm > 0 ? `${requests.withPm} with the Project Manager` : "",
        ]
          .filter(Boolean)
          .join(" · ")}`;
  const billed = firm.bills.filter((b) => b.projectId === projectId && b.n === n && !b.deleted).reduce((t, b) => t + b.amount, 0);
  const onOrder = firm.pos.filter((po) => po.projectId === projectId && po.n === n && !po.billed).reduce((t, po) => t + po.amount, 0);
  const outWords = billed + onOrder === 0 ? "" : `Out: ${inr(billed)} billed · ${inr(onOrder)} on order, ${PRICE_WORDS.beforeGst}`;
  const line = instalment ? `${instalment.instalmentLabel} · ${inr(instalment.total)} ${PRICE_WORDS.withGst} · ${state.words}` : `Stage ${n} · ${state.words}`;
  return { projectId, n, instalment, stateWords: state.words, tone: state.tone, clearedOn, line, requests, requestWords, billed, onOrder, outWords };
}
