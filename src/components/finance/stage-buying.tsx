/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { RequestView } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { datePart, formatShortDate } from "@/lib/format";
import { materialRequestAnchor } from "@/lib/staff-routes";
import { unitWords } from "@/lib/words";
import { LinkPo } from "./link-po";
import { MarkSeen } from "./mark-seen";
import { requestChip } from "./request-words";
import { usePanel } from "./rows";
import { numberFrom } from "./shared";
import { WorkOrders } from "./work-orders";

// One construction stage's material requests as procurement works them (Poetry, 19 Dec: requests
// moved into each stage), the stage screen's Requests tab for finance and the admin. A request
// reaches procurement once the house's Project Manager has checked its quantities: one still with
// him stands greyed, "With the Project Manager". Each checked one lists its lines (approved,
// ordered, received, a shortfall in brick) and any chase in red, with procurement's actions: Mark
// seen, Link PO (vendors near the site first), and Mark delivered with the quantities that came.
// Then the labour for this stage's tasks, with Book crew. The site never sees this tab, nor any
// vendor. Every write goes through the five-second pause.

export function StageBuying({ projectId, n, person, focus }: { projectId: ProjectId; n: number; person: PersonId; focus: string }) {
  const firm = useFirm();
  const panel = usePanel();
  const me = firm.person(person);
  const buyer = firm.buysFor(projectId, person);
  const office = me?.role === "finance" || me?.role === "admin";
  const requests = firm.requests.filter((r) => r.projectId === projectId && r.n === n && !r.queued).sort((a, b) => b.at.localeCompare(a.at));
  const checked = requests.filter((r) => r.approval === "approved");
  const pending = requests.filter((r) => r.approval !== "approved");
  // The labour for this stage's tasks (by plan task and by its template id, as the site asked for it).
  const tasks = new Set((firm.plan(projectId)?.tasks ?? []).filter((t) => t.milestone === n).flatMap((t) => [t.id, t.templateId]));
  const crews = firm.workOrders.filter((w) => w.projectId === projectId && tasks.has(w.taskId));

  return (
    <div className="grid gap-3">
      <section className="glass grid gap-2 p-2 sm:p-3" aria-label="Requests">
        {requests.length === 0 ? (
          <p className="px-2 py-2 text-15 text-ink-soft">No material requests on this stage</p>
        ) : (
          <ul className="grid gap-2">
            {checked.map((r) => {
              const id = `po:${r.no}`;
              return (
                <li key={r.no} id={materialRequestAnchor(r.no)} className={`glass-row grid scroll-mt-28 gap-2 px-3 py-3 ${focus === materialRequestAnchor(r.no) ? "ring-2 ring-laterite/60" : ""}`} data-row-id={`mr:${r.no}`}>
                  <RequestHead r={r} />
                  {r.escalations.map((e) => (
                    <p key={e.at} className="late-text text-13 font-semibold">
                      Escalated {formatShortDate(datePart(e.at))} by {e.byFirst}
                      {e.note ? ` · ${e.note}` : ""}
                    </p>
                  ))}
                  <Lines r={r} />
                  {r.shortfall && <p className="late-text text-13 font-semibold">{r.shortfall}</p>}
                  {buyer && (
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status === "New" && <MarkSeen no={r.no} person={person} primary className="min-h-11" />}
                      {(r.status === "Seen" || r.status === "PO in part") && (
                        <button
                          type="button"
                          className="btn btn-primary min-h-11 px-4 text-15"
                          aria-expanded={panel.isOpen(id)}
                          onClick={(event) => panel.toggle(id, event.currentTarget)}
                        >
                          {panel.isOpen(id) ? "Close" : r.status === "PO in part" ? "Link another PO" : "Link PO"}
                        </button>
                      )}
                    </div>
                  )}
                  {buyer && panel.isOpen(id) && (r.status === "Seen" || r.status === "PO in part") && (
                    <div className="glass-inner p-3">
                      <LinkPo key={r.no} request={r} person={person} />
                    </div>
                  )}
                  {office && r.pos.some((po) => !po.receivedAt) && !r.deliveredAt && <ReceiveForm r={r} person={person} />}
                  {r.pos.length > 0 && (
                    <p className="text-13 text-ink-soft">
                      {r.pos.map((po) => `${po.no} · ${po.vendor}${po.receivedAt ? ` · in ${formatShortDate(datePart(po.receivedAt))}` : ""}`).join("; ")}
                    </p>
                  )}
                  {me?.role === "finance" && (
                    <Link href={`/staff/finance/requests/${r.no}`} className="link justify-self-start text-13">
                      Full request and report
                    </Link>
                  )}
                </li>
              );
            })}
            {pending.map((r) => (
              <li key={r.no} id={materialRequestAnchor(r.no)} className="glass-row grid scroll-mt-28 gap-1 px-3 py-3 opacity-70">
                <RequestHead r={r} />
                <p className="text-13 text-ink-soft">{r.approval === "pending" ? "With the Project Manager" : "Sent back by the Project Manager"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      {crews.length > 0 && (
        <WorkOrders scope={projectId} person={person} title="Labour for this stage" only={(w) => crews.some((c) => c.id === w.id)} quiet={!buyer} />
      )}
    </div>
  );
}

function RequestHead({ r }: { r: RequestView }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <span className="grid min-w-0">
        <span className="text-15 font-semibold text-ink">
          {r.no} · {r.lineWords[0]}
          {r.lines.length > 1 ? ` and ${r.lines.length - 1} more` : ""}
        </span>
        <span className="text-13 text-ink-soft">
          {r.raisedByName} · needed by {formatShortDate(r.neededBy)}
          {r.approveNote ? ` · ${r.approveNote}` : ""}
        </span>
      </span>
      {r.approval === "approved" ? requestChip(r) : <StatusChip tone="locked">{r.approval === "pending" ? "With PM" : "Sent back"}</StatusChip>}
    </div>
  );
}

/** Each line: approved, ordered and received, a line that came short in brick. */
function Lines({ r }: { r: RequestView }) {
  const firm = useFirm();
  return (
    <ul className="grid gap-0.5 text-13" aria-label={`Lines of ${r.no}`}>
      {r.lines.map((line) => {
        const name = firm.catalogueAll.find((c) => c.id === line.material)?.name ?? line.material;
        const approved = r.approvedQty[line.id] ?? line.qty;
        const ordered = r.ordered[line.id] ?? 0;
        const received = r.receivedQty[line.id] ?? 0;
        const orderedIn = r.pos.filter((po) => po.receivedAt).reduce((t, po) => t + po.lines.filter((l) => l.lineId === line.id).reduce((s, l) => s + l.qty, 0), 0);
        const short = orderedIn > 0 && received < orderedIn;
        const unit = unitWords(line.unit);
        return (
          <li key={line.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
            <span className="truncate text-ink">
              {name}, {line.sub}
            </span>
            <span className={`figure whitespace-nowrap ${short ? "late-text font-semibold" : "text-ink-soft"}`}>
              {approved.toLocaleString("en-IN")} approved · {ordered.toLocaleString("en-IN")} ordered · {received.toLocaleString("en-IN")} {unit} in
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** "Mark delivered", with how much came on each line ("50 ordered, 40 delivered"); in full by default. */
function ReceiveForm({ r, person }: { r: RequestView; person: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [given, setGiven] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  // What is ordered and not yet in, by line: the default for each.
  const outstanding = (lineId: string) =>
    r.pos.filter((po) => !po.receivedAt).reduce((t, po) => t + po.lines.filter((l) => l.lineId === lineId).reduce((s, l) => s + l.qty, 0), 0);
  const lines = r.lines.filter((l) => outstanding(l.id) > 0);
  if (!open)
    return (
      <button type="button" className="btn btn-glass min-h-11 justify-self-start px-4 text-15" onClick={() => setOpen(true)}>
        Mark delivered
      </button>
    );
  return (
    <form
      className="glass-inner grid gap-3 p-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pause.pending !== null) return;
        const qty = lines.map((l) => ({ lineId: l.id, qty: numberFrom(given[l.id] ?? String(outstanding(l.id))) }));
        if (qty.some((q) => !Number.isFinite(q.qty) || q.qty < 0)) {
          setError("Write how much came on each line, 0 or more.");
          return;
        }
        setError("");
        const short = qty.filter((q) => q.qty < outstanding(q.lineId));
        const { receiveOrder } = demo;
        pause.start({
          what: short.length > 0 ? `${r.no}, delivered short` : `${r.no}, marked delivered`,
          origin: submitRef.current,
          commit: () => {
            if (receiveOrder(r.no, undefined, person, qty)) setOpen(false);
          },
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {lines.map((l) => (
          <Field key={l.id} label={`${firm.catalogueAll.find((c) => c.id === l.material)?.name ?? l.material}, ${l.sub}, ${unitWords(l.unit)} (of ${outstanding(l.id).toLocaleString("en-IN")})`}>
            <input
              className={field}
              inputMode="decimal"
              autoComplete="off"
              value={given[l.id] ?? String(outstanding(l.id))}
              onChange={(event) => setGiven((g) => ({ ...g, [l.id]: event.target.value }))}
            />
          </Field>
        ))}
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button ref={submitRef} type="submit" className="btn btn-primary min-h-11 px-4 text-15" aria-disabled={pause.pending !== null}>
          Mark delivered
        </button>
        <button type="button" className="btn btn-quiet min-h-11 px-4 text-15" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
