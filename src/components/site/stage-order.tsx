/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate, shortWeekdayDate } from "@/lib/format";
import { SITE_HREF, STAGE_ORDER_PROBLEM_WORDS, type StageOrderLine, type StageOrderProblem } from "@/lib/site-stages";
import { Icon, PanelHead, requestStatus } from "./site-kit";

// Ordering inside the open stage: a dropdown of the stage's own materials (for the foundation:
// sand, steel, cement and jelly), how much, and the day it is needed. It is raised as a
// material request, so it reaches procurement with the project code and the
// engineer's name on it. Anything not on the stage's list goes through the full form.

/** Where the full request form opens, for a material the stage's list does not have. */
const OTHER_MATERIAL_HREF = "/staff/site/request?other=1";

function shortNo(no: string): string {
  return no.replace("MR-2026-", "MR ");
}

export function OrderMaterials({ projectId, person, other = true, id }: { projectId: ProjectId; person: PersonId; other?: boolean; id?: string }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const list = firm.stageMaterials(projectId);
  const [key, setKey] = useState("");
  const [size, setSize] = useState<string | null>(null);
  const [qtyText, setQtyText] = useState("");
  const [picked, setNeededBy] = useState<string | null>(null);
  const [lines, setLines] = useState<StageOrderLine[]>([]);
  const [problem, setProblem] = useState<StageOrderProblem | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  if (!list) return null;
  const may = demo.mayActOnSite(projectId, person);
  const busy = pause.pending !== null;
  const offered = list.lines.find((l) => l.key === key) ?? null;
  const sub = offered ? (size && offered.subs.includes(size) ? size : offered.sub) : "";
  const neededBy = picked ?? list.earliestNeededBy;
  const qty = Number(qtyText);
  // The line being filled in: it goes with the ones already added.
  const draft: StageOrderLine | null = offered ? { material: offered.material, sub, qty: Number.isFinite(qty) ? qty : 0 } : null;
  const all = draft ? [...lines, draft] : lines;
  const nameOf = (material: string) => list.lines.find((l) => l.material === material)?.name ?? material;
  const unitOf = (material: string) => list.lines.find((l) => l.material === material)?.unit ?? "";
  const engineer = firm.person(person)?.name ?? "";
  const sentRequest = sent ? firm.requests.find((r) => r.no === sent) : undefined;

  const clearDraft = () => {
    setKey("");
    setSize(null);
    setQtyText("");
  };

  const add = () => {
    if (!draft) return setProblem("empty");
    if (!(draft.qty > 0)) return setProblem("quantity");
    setLines((current) => [...current, draft]);
    clearDraft();
    setProblem(null);
  };

  const send = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const wrong = firm.checkStageOrder(projectId, all, neededBy, person);
    if (wrong) return setProblem(wrong);
    setProblem(null);
    const sending = all;
    const { orderStageMaterials } = demo;
    pause.start({
      verb: "Sending",
      what: `Material order for stage ${list.stage}, ${list.projectName}`,
      origin: event.currentTarget,
      commit: () => {
        const result = orderStageMaterials(projectId, sending, neededBy, person);
        if (!result.ok) return setProblem(result.reason);
        setLines([]);
        clearDraft();
        setSent(result.no);
      },
    });
  };

  return (
    <section id={id} className="site-jump glass grid gap-3 p-2 sm:p-3" aria-labelledby={`${ids}-title`}>
      <PanelHead id={`${ids}-title`} title="Order materials" icon="box">
        {other && may && (
          <Link href={OTHER_MATERIAL_HREF} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
            Other material
          </Link>
        )}
      </PanelHead>

      {may && (
        <div className="grid gap-3 px-1">
          {lines.length > 0 && (
            <ul className="grid gap-1.5" aria-label="In this order">
              {lines.map((l, i) => (
                <li key={`${l.material}-${l.sub}-${i}`} className="glass-inner flex items-center justify-between gap-3 py-1 pr-1 pl-3">
                  <span className="min-w-0 text-15 text-ink">
                    {nameOf(l.material)}, {l.sub} ·{" "}
                    <span className="tabular-nums">
                      {l.qty.toLocaleString("en-IN")} {unitOf(l.material)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-glass btn-sm"
                    aria-label={`Remove ${nameOf(l.material)}`}
                    onClick={() => setLines((current) => current.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className={offered && offered.subs.length > 1 ? "" : "sm:col-span-2"}>
              <label htmlFor={`${ids}-material`} className="lettering text-ink-soft">
                Material for stage {list.stage}
              </label>
              <select
                id={`${ids}-material`}
                value={key}
                onChange={(event) => {
                  setKey(event.target.value);
                  setSize(null);
                  setProblem(null);
                }}
                className={`${field} mt-1`}
                aria-invalid={problem === "empty" || problem === "not-in-list" ? true : undefined}
                aria-describedby={problem ? `${ids}-problem` : undefined}
              >
                <option value="">Choose a material</option>
                {list.lines.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.name} · {l.sub}
                  </option>
                ))}
              </select>
            </div>
            {offered && offered.subs.length > 1 && (
              <div>
                <label htmlFor={`${ids}-size`} className="lettering text-ink-soft">
                  Size
                </label>
                <select id={`${ids}-size`} value={sub} onChange={(event) => setSize(event.target.value)} className={`${field} mt-1`}>
                  {offered.subs.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor={`${ids}-qty`} className="lettering text-ink-soft">
                Quantity{offered ? `, ${offered.unit}` : ""}
              </label>
              <div className="relative mt-1">
                <input
                  id={`${ids}-qty`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={qtyText}
                  onChange={(event) => {
                    setQtyText(event.target.value);
                    setProblem(null);
                  }}
                  className={`${field} pr-20 tabular-nums`}
                  aria-invalid={problem === "quantity" ? true : undefined}
                  aria-describedby={problem ? `${ids}-problem` : undefined}
                />
                {offered && (
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-15 text-ink-soft">
                    {offered.unit}
                  </span>
                )}
              </div>
            </div>
            <div>
              <label htmlFor={`${ids}-date`} className="lettering text-ink-soft">
                Needed on site
              </label>
              <input
                id={`${ids}-date`}
                type="date"
                min={list.earliestNeededBy}
                value={neededBy}
                onChange={(event) => {
                  if (event.target.value) setNeededBy(event.target.value);
                  setProblem(null);
                }}
                className={`${field} mt-1`}
                aria-invalid={problem === "date" || problem === "lead-time" ? true : undefined}
                aria-describedby={problem ? `${ids}-problem` : `${ids}-lead`}
              />
            </div>
          </div>

          {problem ? (
            <p id={`${ids}-problem`} className="late-text text-15" role="alert">
              {STAGE_ORDER_PROBLEM_WORDS[problem]}
              {problem === "lead-time" && ` · earliest ${shortWeekdayDate(list.earliestNeededBy)}`}
            </p>
          ) : (
            <p id={`${ids}-lead`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-13 text-ink-soft">
              To procurement
              {list.projectCode && <span className="glass-chip">{list.projectCode}</span>}
              {engineer && <span className="glass-chip">{engineer}</span>}
            </p>
          )}

          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
            <button type="button" className="btn btn-glass btn-sm gap-1.5" onClick={add}>
              <Icon name="plus" className="size-4.5" />
              Add another
            </button>
            <button type="button" className="btn btn-primary gap-2" aria-disabled={busy ? true : undefined} onClick={send}>
              <Icon name="send" />
              {all.length > 1 ? `Send ${all.length} items` : "Send order"}
            </button>
          </div>
        </div>
      )}

      {sentRequest && (
        <p className="glass-inner flex flex-wrap items-center gap-2 px-3 py-2 text-15 text-ink" role="status">
          <Icon name="check" className="size-4.5 text-kota" />
          Sent · {shortNo(sentRequest.no)}
        </p>
      )}

      {list.requests.length > 0 ? (
        <ul className="grid gap-1" aria-label={`Ordered for stage ${list.stage}`}>
          {list.requests.map((r) => {
            const status = requestStatus(r);
            return (
              <li key={r.no} className="glass-row">
                <Link href={SITE_HREF.request(r.no)} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate text-15 text-ink">
                      {r.lineWords[0]}
                      {r.lines.length > 1 && ` +${r.lines.length - 1}`}
                    </span>
                    <span className="truncate text-13 text-ink-soft">
                      {shortNo(r.no)} · need {formatShortDate(r.neededBy)} · {r.raisedByName.split(" ")[0]}
                    </span>
                  </span>
                  <StatusChip tone={status.tone}>{status.words}</StatusChip>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-2 pb-1 text-15 text-ink-soft">Nothing ordered for this stage yet</p>
      )}
    </section>
  );
}
