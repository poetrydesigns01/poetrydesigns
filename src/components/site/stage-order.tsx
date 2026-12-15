/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { RequestView } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate, shortWeekdayDate } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { SITE_HREF, STAGE_ORDER_PROBLEM_WORDS, type StageOrderLine, type StageOrderProblem } from "@/lib/site-stages";
import { Icon, PanelHead } from "./site-kit";
import { unitWords } from "@/lib/words";

// Requesting materials inside the open stage: one dropdown of materials ("This stage" first, the
// stage's own list, then "All materials", the whole list: firm.stageOrderOptions, Poetry 12 Dec),
// how much, and the day it is needed. It is raised as a material request, so it reaches
// procurement with the project code and the engineer's name on it. Below, what was requested for
// the stage, each with where it stands in the site's words: Requested, Accepted, Dispatched,
// Received. The site's word is "request" everywhere (audit F54); procurement's PO is an "order".
// A task's "Request" opens this form filled for its material (?m=&sub=&qty=&need=).

/** Where the full request form opens (an older page offers it beside the stage's list). */
const OTHER_MATERIAL_HREF = "/staff/site/request?other=1";

function shortNo(no: string): string {
  return no.replace(/^MR-\d{4}-/, "Request ");
}

function onPop(change: () => void) {
  window.addEventListener("popstate", change);
  return () => window.removeEventListener("popstate", change);
}

/** The address's query ("" on the server and on the first paint). */
function useLocationSearch(): string {
  return useSyncExternalStore(
    onPop,
    () => window.location.search,
    () => "",
  );
}

/** A request's step as a chip: grey not sent, amber requested, the progress colour on its way, green received. */
const SITE_STEP_TONE: Record<RequestView["siteStep"], Tone> = { 0: "locked", 1: "waiting", 2: "progress", 3: "progress", 4: "done" };

/** One line's quantity above this is asked about once before it is sent: no house takes 1,00,000 of anything. */
const ORDER_QTY_CHECK = 100000;

/**
 * What was ordered for a stage, newest first, each with its site status. Each opens the site's
 * request page; `hrefOf` gives another address for those who are not the site (an architect
 * opens the house's material orders, never the site's own pages), or null to read in place.
 */
export function StageRequests({
  requests,
  stage,
  hrefOf = (r) => SITE_HREF.request(r.no),
}: {
  requests: RequestView[];
  stage: number;
  hrefOf?: (r: RequestView) => string | null;
}) {
  if (requests.length === 0) return <p className="px-2 pb-1 text-15 text-ink-soft">Nothing requested for this stage yet</p>;
  const box = "flex min-h-11 items-center justify-between gap-3 px-3 py-2";
  return (
    <ul className="grid gap-1" aria-label={`Requested for stage ${stage}`}>
      {requests.map((r) => {
        const href = hrefOf(r);
        const body = (
          <>
            <span className="grid min-w-0 gap-0.5">
              <span className="truncate text-15 text-ink">
                {r.lineWords[0]}
                {r.lines.length > 1 && ` +${r.lines.length - 1}`}
              </span>
              <span className="truncate text-13 text-ink-soft">
                {shortNo(r.no)} · need {formatShortDate(r.neededBy)} · {r.raisedByName.split(" ")[0]}
              </span>
            </span>
            <StatusChip tone={SITE_STEP_TONE[r.siteStep]}>{r.siteStatusWords}</StatusChip>
          </>
        );
        return (
          <li key={r.no} className="glass-row">
            {href ? (
              <Link href={href} className={box}>
                {body}
              </Link>
            ) : (
              <div className={box}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function OrderMaterials({
  projectId,
  person,
  other = true,
  id,
  n,
}: {
  projectId: ProjectId;
  person: PersonId;
  /** Offer the full request form too (an older page). The stage screen's dropdown already holds the whole list. */
  other?: boolean;
  id?: string;
  /** The stage screen's stage: nothing is drawn unless it is the open one. */
  n?: number;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const list = firm.stageMaterials(projectId);
  // A task's "Request" names a material: the form opens filled with it until the engineer changes it.
  const search = useLocationSearch();
  const [chosenKey, setKey] = useState<string | null>(null);
  const [chosenQty, setQtyText] = useState<string | null>(null);
  const [chosenDate, setNeededBy] = useState<string | null>(null);
  const [lines, setLines] = useState<StageOrderLine[]>([]);
  const [problem, setProblem] = useState<StageOrderProblem | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  // A quantity far above what one house takes is asked about once (an extra zero, a slip).
  const [bigAsked, setBigAsked] = useState("");

  if (!list || (n !== undefined && list.stage !== n)) return null;
  const options = firm.stageOrderOptions(projectId, list.stage);
  const asked = new URLSearchParams(search);
  const askedKey = options.all.find((l) => l.material === asked.get("m") && l.sub === (asked.get("sub") ?? ""))?.key ?? "";
  const key = chosenKey ?? askedKey;
  const qtyText = chosenQty ?? (askedKey && Number(asked.get("qty")) > 0 ? String(Number(asked.get("qty"))) : "");
  const askedDate = askedKey && (asked.get("need") ?? "") >= list.earliestNeededBy ? asked.get("need") : null;
  const picked = chosenDate ?? askedDate;
  const may = demo.mayActOnSite(projectId, person);
  const busy = pause.pending !== null;
  const offered = options.all.find((l) => l.key === key) ?? null;
  const neededBy = picked ?? list.earliestNeededBy;
  const qty = Number(qtyText);
  // The line being filled in: it goes with the ones already added.
  const draft: StageOrderLine | null = offered ? { material: offered.material, sub: offered.sub, qty: Number.isFinite(qty) ? qty : 0 } : null;
  const all = draft ? [...lines, draft] : lines;
  const lineOf = (l: StageOrderLine) => options.all.find((x) => x.material === l.material && x.sub === l.sub);
  const engineer = firm.person(person)?.name ?? "";
  const sentRequest = sent ? firm.requests.find((r) => r.no === sent) : undefined;

  const clearDraft = () => {
    setKey("");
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
    const big = all.filter((l) => l.qty > ORDER_QTY_CHECK).map((l) => `${l.material}:${l.sub}:${l.qty}`).join("|");
    if (big && bigAsked !== big) return setBigAsked(big);
    const sending = all;
    const { orderStageMaterials } = demo;
    pause.start({
      verb: "Sending",
      what: `Material request for stage ${list.stage}, ${list.projectName}`,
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
      <PanelHead id={`${ids}-title`} title="Request materials" icon="box">
        {other && may && (
          <Link href={OTHER_MATERIAL_HREF} className="link inline-flex min-h-11 items-center px-2 text-15 text-ink">
            Other material
          </Link>
        )}
      </PanelHead>

      {may && (
        <div className="grid gap-3 px-1">
          {lines.length > 0 && (
            <ul className="grid gap-1.5" aria-label="In this request">
              {lines.map((l, i) => {
                const line = lineOf(l);
                const name = line?.label ?? `${l.material}, ${l.sub}`;
                return (
                  <li key={`${l.material}-${l.sub}-${i}`} className="glass-inner flex items-center justify-between gap-3 py-1 pr-1 pl-3">
                    <span className="min-w-0 text-15 text-ink">
                      {name} ·{" "}
                      <span className="tabular-nums">
                        {l.qty.toLocaleString("en-IN")} {line?.unit ?? ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-glass btn-sm"
                      aria-label={`Remove ${name}`}
                      onClick={() => setLines((current) => current.filter((_, j) => j !== i))}
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${ids}-material`} className="lettering text-ink-soft">
                Material
              </label>
              <select
                id={`${ids}-material`}
                value={key}
                onChange={(event) => {
                  setKey(event.target.value);
                  setProblem(null);
                }}
                className={`${field} mt-1`}
                aria-invalid={problem === "empty" || problem === "not-in-list" ? true : undefined}
                aria-describedby={problem ? `${ids}-problem` : undefined}
              >
                <option value="">Choose a material</option>
                {options.stage.length > 0 && (
                  <optgroup label={`This stage (stage ${list.stage})`}>
                    {options.stage.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="All materials">
                  {options.others.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div>
              <label htmlFor={`${ids}-qty`} className="lettering text-ink-soft">
                Quantity{offered ? `, ${unitWords(offered.unit)}` : ""}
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
                    {unitWords(offered.unit)}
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

          {!problem && bigAsked && bigAsked === all.filter((l) => l.qty > ORDER_QTY_CHECK).map((l) => `${l.material}:${l.sub}:${l.qty}`).join("|") && (
            <p className="late-text text-15" role="alert">
              {all
                .filter((l) => l.qty > ORDER_QTY_CHECK)
                .map((l) => `${l.qty.toLocaleString("en-IN")} ${lineOf(l)?.unit ?? ""}`.trim())
                .join(", ")}{" "}
              is far more than one house takes. Check the quantity, or press Send again if it is right.
            </p>
          )}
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
              {all.length > 1 ? `Send ${all.length} items` : "Send request"}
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

      <StageRequests requests={list.requests} stage={list.stage} />
    </section>
  );
}
