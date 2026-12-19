/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { Firm, SiteRequestView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { siteOrderWords } from "@/lib/site-request";
import { materialRequestAnchor } from "@/lib/staff-routes";
import { requestShortName, unitWords } from "@/lib/words";
import { Icon } from "./site-kit";

// A material request as the site follows it (Poetry, 19 Dec), on its stage's Order material tab,
// on the Work tab's task cards and on Tasks: the step it has reached (Sent · PM approved ·
// Accepted · Ordered · Received, or Sent back), each line at the quantity to buy and what came,
// each order as "Order 1 · 30 bags · 18 Dec · On its way". The house's Project Manager checks a
// site engineer's request here (quantities, Approve or Send back); the raiser or the Project
// Manager may escalate one procurement has not ordered. No vendor, no PO number, no rate. Every
// press goes through the pause, and the store checks it again.

/** The chip a request carries: its step in the site's words, "Escalated" while a chase is open. */
export function requestChip(r: SiteRequestView): { words: string; tone: Tone } {
  if (r.queued) return { words: "Not sent", tone: "locked" };
  const chased = r.escalations.length > 0 && (r.status === "New" || r.status === "Seen" || r.status === "PO in part");
  if (chased) return { words: "Escalated", tone: "late" };
  switch (r.siteStatus) {
    case "with-pm":
      return { words: r.siteStatusWords, tone: "waiting" };
    case "returned":
      return { words: r.siteStatusWords, tone: "late" };
    case "received":
      return { words: r.siteStatusWords, tone: "done" };
    case "approved":
      return { words: r.siteStatusWords, tone: "waiting" };
    default:
      return { words: r.siteStatusWords, tone: "progress" };
  }
}

export function RequestChip({ r }: { r: SiteRequestView }) {
  const chip = requestChip(r);
  return <StatusChip tone={chip.tone}>{chip.words}</StatusChip>;
}

/** "Already ordered this stage": this material on the stage's other requests (sent back ones aside), at the quantity to buy. */
export function orderedThisStage(firm: Firm, r: Pick<SiteRequestView, "projectId" | "n" | "no">, material: string): number {
  return firm.requests
    .filter((x) => x.projectId === r.projectId && x.n === r.n && x.no !== r.no && x.approval !== "returned")
    .flatMap((x) => x.lines.filter((l) => l.material === material).map((l) => x.approvedQty[l.id] ?? l.qty))
    .reduce((a, b) => a + b, 0);
}

/** "Planned for this stage": the stage's site tasks' planned quantity of a material, when the plan gives one. */
export function plannedThisStage(firm: Firm, projectId: string, n: number, material: string): number {
  return firm.siteTaskSeeds
    .filter((t) => t.id.startsWith(`${projectId}-m${n}-`))
    .flatMap((t) => t.materials.filter((m) => m.material === material).map((m) => m.qty))
    .reduce((a, b) => a + b, 0);
}

/** "Escalate": the raiser or the house's Project Manager, once the time rule allows (firm.mayEscalate). */
export function EscalateButton({ r, person }: { r: SiteRequestView; person: PersonId }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  if (!firm.mayEscalate(r.no, person)) return null;
  return (
    <button
      type="button"
      className="btn btn-glass btn-sm gap-1.5"
      aria-disabled={pause.pending !== null ? true : undefined}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { escalateRequest } = demo;
        pause.start({
          verb: "Sending",
          what: `${requestShortName(r.no)} escalated to procurement`,
          origin: event.currentTarget,
          commit: () => void escalateRequest(r.no, undefined, person),
        });
      }}
    >
      <Icon name="alert" className="size-4.5" />
      Escalate
    </button>
  );
}

/** "Mark received" for each order on its way, with the quantity that came (in full unless changed). */
function ReceiveOrders({ r, person }: { r: SiteRequestView; person: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const waiting = r.queued || r.deliveredAt ? [] : r.pos.filter((po) => !po.receivedAt);
  const [counts, setCounts] = useState<Record<string, string>>({});
  if (waiting.length === 0 || !demo.mayActOnSite(r.projectId, person)) return null;
  const order = waiting[0];
  const lineOf = (lineId: string) => r.lines.find((l) => l.id === lineId);
  return (
    <div className="glass-inner grid gap-2 p-3" role="group" aria-labelledby={`${ids}-head`}>
      <p id={`${ids}-head`} className="lettering text-ink-soft">
        {siteOrderWords(r, order.no)} · came today?
      </p>
      {order.lines.map((l) => {
        const line = lineOf(l.lineId);
        const key = `${order.no}:${l.lineId}`;
        return (
          <label key={key} className="flex flex-wrap items-center justify-between gap-2 text-15 text-ink">
            <span className="min-w-0">
              {line ? `${line.sub}` : l.lineId} · ordered {l.qty.toLocaleString("en-IN")} {unitWords(line?.unit ?? "")}
            </span>
            <span className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                className={`${field} w-28 tabular-nums`}
                value={counts[key] ?? String(l.qty)}
                onChange={(event) => setCounts((c) => ({ ...c, [key]: event.target.value }))}
                aria-label={`Received, ${unitWords(line?.unit ?? "")}`}
              />
              <span className="text-13 text-ink-soft">{unitWords(line?.unit ?? "")}</span>
            </span>
          </label>
        );
      })}
      <button
        type="button"
        className="btn btn-primary btn-sm gap-2 justify-self-start"
        aria-disabled={pause.pending !== null ? true : undefined}
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          if (pause.pending !== null) return;
          const lines = order.lines.map((l) => {
            const typed = counts[`${order.no}:${l.lineId}`];
            const qty = typed === undefined || typed === "" ? l.qty : Number(typed);
            return { lineId: l.lineId, qty: Number.isFinite(qty) ? Math.max(0, qty) : l.qty };
          });
          const short = lines.some((l, i) => l.qty !== order.lines[i].qty);
          const { receiveOrder } = demo;
          pause.start({
            what: `${requestShortName(r.no)}, ${siteOrderWords(r, order.no).toLowerCase()} received${short ? ", part" : ""}`,
            origin: event.currentTarget,
            commit: () => void receiveOrder(r.no, order.no, person, short ? lines : undefined),
          });
        }}
      >
        <Icon name="truck" className="size-4.5" />
        Mark received
      </button>
    </div>
  );
}

/**
 * The house's Project Manager's check of a site engineer's request: each line's quantity (filled
 * in, editable), what is already ordered and planned for the stage, then Approve or Send back
 * with a note. Approving sends it to procurement.
 */
export function PmCheck({ r, person }: { r: SiteRequestView; person: PersonId }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [backing, setBacking] = useState(false);
  const [problem, setProblem] = useState("");
  if (r.approval !== "pending" || r.queued || firm.projectManagerOf(r.projectId) !== person) return null;
  const busy = pause.pending !== null;
  const lines = r.lines.map((l) => ({ lineId: l.id, qty: qty[l.id] === undefined ? l.qty : Number(qty[l.id]) }));

  const approve = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    if (lines.some((l) => !Number.isFinite(l.qty) || l.qty <= 0 || l.qty > 100000)) return setProblem("Give each quantity, above 0 and up to 1,00,000");
    setProblem("");
    const { approveRequest } = demo;
    pause.start({
      verb: "Sending",
      what: `${requestShortName(r.no)} approved, to procurement`,
      origin: event.currentTarget,
      commit: () => {
        if (!approveRequest(r.no, lines, note, person)) setProblem("It could not be approved. It may have been checked already");
      },
    });
  };
  const sendBack = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    if (!backing) return setBacking(true);
    if (!note.trim()) return setProblem("Say why it goes back");
    setProblem("");
    const { returnRequest } = demo;
    pause.start({
      verb: "Sending",
      what: `${requestShortName(r.no)} sent back to ${r.raisedByName.split(" ")[0]}`,
      origin: event.currentTarget,
      commit: () => {
        if (!returnRequest(r.no, note, person)) setProblem("It could not be sent back. It may have been checked already");
      },
    });
  };

  return (
    <div className="glass-inner grid gap-3 p-3" role="group" aria-labelledby={`${ids}-head`}>
      <p id={`${ids}-head`} className="text-15 font-semibold text-ink">
        Check quantities · {r.raisedByName.split(" ")[0]}
      </p>
      <ul className="grid gap-2">
        {r.lines.map((l) => {
          const before = orderedThisStage(firm, r, l.material);
          const planned = plannedThisStage(firm, r.projectId, r.n, l.material);
          return (
            <li key={l.id} className="grid gap-1">
              <label className="flex flex-wrap items-center justify-between gap-2 text-15 text-ink">
                <span className="min-w-0">{r.lineWords[r.lines.indexOf(l)]?.split(",").slice(0, 2).join(",") ?? l.sub}</span>
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100000}
                    className={`${field} w-28 tabular-nums`}
                    value={qty[l.id] ?? String(l.qty)}
                    onChange={(event) => setQty((q) => ({ ...q, [l.id]: event.target.value }))}
                    aria-label={`Quantity, ${unitWords(l.unit)}`}
                  />
                  <span className="text-13 text-ink-soft">{unitWords(l.unit)}</span>
                </span>
              </label>
              <span className="text-13 text-ink-soft">
                Already ordered this stage: {before.toLocaleString("en-IN")} {unitWords(l.unit)}
                {planned > 0 ? ` · Planned for this stage: ${planned.toLocaleString("en-IN")} ${unitWords(l.unit)}` : ""}
              </span>
            </li>
          );
        })}
      </ul>
      <label className="grid gap-1">
        <span className="lettering text-ink-soft">{backing ? "Why it goes back" : "Note, if any"}</span>
        <textarea rows={2} className={`${field} py-2`} value={note} maxLength={400} onChange={(event) => setNote(event.target.value)} />
      </label>
      {problem && (
        <p className="late-text text-15" role="alert">
          {problem}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-glass btn-sm" aria-disabled={busy ? true : undefined} onClick={sendBack}>
          Send back
        </button>
        <button type="button" className="btn btn-primary btn-sm gap-1.5" aria-disabled={busy ? true : undefined} onClick={approve}>
          <Icon name="check" className="size-4.5" />
          Approve
        </button>
      </div>
    </div>
  );
}

/** One request, in full: its lines, its orders, and the presses that are this viewer's to make. Its id is the address's #request-<no>. */
export function RequestCard({ r, person, focused = false }: { r: SiteRequestView; person: PersonId; focused?: boolean }) {
  const shortfall = r.shortfall;
  const changed = r.lines.filter((l) => r.approvedQty[l.id] !== undefined && r.approvedQty[l.id] !== l.qty);
  const lastChase = r.escalations.at(-1);
  return (
    <article id={materialRequestAnchor(r.no)} className={`glass-row site-jump grid gap-2 px-3 py-2.5 ${focused ? "ring-2 ring-laterite/40" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid min-w-0 gap-0.5">
          <p className="text-15 font-semibold text-ink">
            {r.lineWords[0]}
            {r.lines.length > 1 && ` +${r.lines.length - 1}`}
          </p>
          <p className="text-13 text-ink-soft">
            {requestShortName(r.no)} · need {formatShortDate(r.neededBy)} · {r.raisedByName.split(" ")[0]}
          </p>
        </div>
        <RequestChip r={r} />
      </div>
      {r.lines.length > 1 && (
        <ul className="grid gap-0.5 text-13 text-ink">
          {r.lineWords.map((words, i) => (
            <li key={r.lines[i].id}>{words}</li>
          ))}
        </ul>
      )}
      {changed.length > 0 && (
        <p className="text-13 text-ink-soft">
          {changed
            .map((l) => `${l.sub}: ${l.qty.toLocaleString("en-IN")} asked, ${r.approvedQty[l.id].toLocaleString("en-IN")} approved`)
            .join(" · ")}
        </p>
      )}
      {r.note && <p className="text-13 text-ink-soft">Note · {r.note}</p>}
      {r.approval === "returned" && r.returnNote && <p className="late-text text-13 font-semibold">Sent back · {r.returnNote}</p>}
      {r.pos.length > 0 && (
        <ul className="grid gap-0.5 text-13 text-ink" aria-label="Orders">
          {[...r.pos]
            .sort((a, b) => a.at.localeCompare(b.at))
            .map((po) => {
              const qty = po.lines.reduce((a, l) => a + l.qty, 0);
              const unit = r.lines.find((l) => l.id === po.lines[0]?.lineId)?.unit ?? "";
              return (
                <li key={po.no}>
                  {siteOrderWords(r, po.no)} · {qty.toLocaleString("en-IN")} {unitWords(unit)} · {formatShortDate(po.at)} · {po.receivedAt ? "Received" : "On its way"}
                </li>
              );
            })}
        </ul>
      )}
      {r.stillToOrder && r.approval === "approved" && <p className="text-13 text-ink-soft">{r.stillToOrder.charAt(0).toUpperCase() + r.stillToOrder.slice(1)}</p>}
      {shortfall && <p className="late-text text-13 font-semibold">{shortfall.charAt(0).toUpperCase() + shortfall.slice(1)}</p>}
      {lastChase && <p className="late-text text-13">Escalated {formatShortDate(lastChase.at)} by {lastChase.byFirst}</p>}
      <PmCheck r={r} person={person} />
      <ReceiveOrders r={r} person={person} />
      <div className="flex flex-wrap justify-end gap-2 empty:hidden">
        <EscalateButton r={r} person={person} />
      </div>
    </article>
  );
}
