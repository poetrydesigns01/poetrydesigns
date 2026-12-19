/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { SiteRequestView } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { addDays, shortWeekdayDate } from "@/lib/format";
import { STAGE_ORDER_PROBLEM_WORDS, type StageOrderLine, type StageOrderProblem } from "@/lib/site-stages";
import { REQUEST_QTY_MAX } from "@/lib/firm";
import { materialRequestAnchor } from "@/lib/staff-routes";
import { requestShortName, unitWords } from "@/lib/words";
import { Icon, PanelHead } from "./site-kit";
import { RequestCard } from "./site-requests";

// Ordering material inside the open stage (Poetry, 19 Dec): the stage screen's Order material
// tab. One "Order material" button opens a sheet (a dialog; a bottom sheet on a phone) with the
// stage's two lists, Regular and Add-ons, a quantity and unit on each row, and for the house's
// Project Manager "Something else" from the whole catalogue; then one "Needed by" day, an
// optional note and Send. Lines left at 0 are dropped. Each row says what is already ordered this
// stage, so nothing is ordered twice. A site engineer's order goes to the Project Manager to
// check; the Project Manager's own goes to procurement. Below the button, this stage's orders,
// each with its steps (site-requests.tsx). No vendor, no PO number, no rate. A task's "Request"
// opens the sheet filled for its material (?m=&sub=&qty=&need=).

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

/** What was ordered for a stage, newest first, each a full request card (its id the address's #request-<no>). */
export function StageRequests({
  requests,
  stage,
  person,
  focus,
}: {
  requests: SiteRequestView[];
  stage: number;
  person: PersonId;
  /** The address's hash, so the request it names stands out. */
  focus?: string;
}) {
  if (requests.length === 0) return <p className="px-2 pb-1 text-15 text-ink-soft">Nothing ordered for this stage yet</p>;
  return (
    <div className="grid gap-1.5" aria-label={`Ordered for stage ${stage}`} role="list">
      {requests.map((r) => (
        <div key={r.no} role="listitem">
          <RequestCard r={r} person={person} focused={focus === materialRequestAnchor(r.no)} />
        </div>
      ))}
    </div>
  );
}

type Row = { key: string; material: string; sub: string; subs: string[]; name: string; unit: string; requested: number; keeps?: string; section: "regular" | "addon" | "other" };

/** One row of the sheet: the item, its size, a quantity and unit, and what is already ordered this stage. */
function OrderRow({ row, qty, sub, onQty, onSub }: { row: Row; qty: string; sub: string; onQty: (v: string) => void; onSub: (v: string) => void }) {
  const ids = useId();
  return (
    <li className="glass-inner grid gap-1.5 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${ids}-qty`} className="min-w-0 text-15 font-semibold text-ink">
          {row.name}
        </label>
        <span className="flex items-center gap-2">
          <input
            id={`${ids}-qty`}
            type="number"
            inputMode="numeric"
            min={0}
            max={REQUEST_QTY_MAX}
            placeholder="0"
            value={qty}
            onChange={(event) => onQty(event.target.value)}
            className={`${field} w-28 tabular-nums`}
          />
          <span className="w-14 text-13 text-ink-soft">{unitWords(row.unit)}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-13 text-ink-soft">
        {row.subs.length > 1 ? (
          <select aria-label={`${row.name}, size`} value={sub} onChange={(event) => onSub(event.target.value)} className={`${field} min-h-9 w-auto py-1 text-13`}>
            {row.subs.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          <span>{sub}</span>
        )}
        <span>
          Already ordered this stage: {row.requested.toLocaleString("en-IN")} {unitWords(row.unit)}
        </span>
        {row.keeps && <span>{row.keeps}</span>}
      </div>
    </li>
  );
}

/** The Order material tab's body: the button, the sheet, and this stage's orders. */
export function OrderMaterials({
  projectId,
  person,
  id,
  n,
  focus,
}: {
  projectId: ProjectId;
  person: PersonId;
  id?: string;
  /** The stage screen's stage: nothing is drawn unless it is the open one. */
  n?: number;
  focus?: string;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const list = firm.stageMaterials(projectId);
  // A task's "Request" names a material: the sheet opens filled with it.
  const search = useLocationSearch();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [subs, setSubs] = useState<Record<string, string>>({});
  const [others, setOthers] = useState<{ key: string; material: string; sub: string; qty: string }[]>([]);
  const [otherKey, setOtherKey] = useState("");
  const [neededBy, setNeededBy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<StageOrderProblem | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The address names a material (a task's "Request"): open the sheet with it filled in, once.
  useEffect(() => {
    const asked = new URLSearchParams(search);
    const askedMaterial = asked.get("m");
    if (prefilled || !askedMaterial || !list || (n !== undefined && list.stage !== n)) return;
    const listed = [...list.lines, ...list.addons].find((l) => l.material === askedMaterial);
    const wanted = Number(asked.get("qty"));
    const sub = asked.get("sub") ?? "";
    const need = asked.get("need") ?? "";
    // Filled from the address once, after the screen has drawn (the address is the browser's, not React's).
    setPrefilled(true);
    if (listed) {
      if (wanted > 0) setQty((q) => ({ ...q, [listed.key]: String(wanted) }));
      if (listed.subs.includes(sub)) setSubs((s) => ({ ...s, [listed.key]: sub }));
    } else if (firm.isProjectManager(person) && wanted > 0) {
      setOthers([{ key: `${askedMaterial}:${sub}`, material: askedMaterial, sub, qty: String(wanted) }]);
    }
    if (need >= list.earliestNeededBy) setNeededBy(need);
    setOpen(true);
  }, [search, firm, list, n, person, prefilled]);

  if (!list || (n !== undefined && list.stage !== n)) return null;
  const may = demo.mayActOnSite(projectId, person);
  const manager = firm.isProjectManager(person);
  const busy = pause.pending !== null;
  const held = !!firm.stageOf(projectId, list.stage)?.onHold;
  const rowsOf = (lines: typeof list.lines): Row[] =>
    lines.map((l) => ({ key: l.key, material: l.material, sub: l.sub, subs: l.subs, name: l.name, unit: l.unit, requested: l.requested, keeps: l.keeps, section: l.section }));
  const regular = rowsOf(list.lines);
  const addons = rowsOf(list.addons);
  const listedMaterials = new Set([...regular, ...addons].map((r) => r.material));
  const catalogue = firm.stageOrderOptions(projectId, list.stage).all.filter((l) => !listedMaterials.has(l.material));
  const due = neededBy ?? list.earliestNeededBy;
  const pm = firm.person(firm.projectManagerOf(projectId) ?? "");
  const lines: StageOrderLine[] = [
    ...[...regular, ...addons].flatMap((row) => {
      const value = Number(qty[row.key] ?? "");
      return value > 0 || (qty[row.key] ?? "") !== "" ? [{ material: row.material, sub: subs[row.key] ?? row.sub, qty: Number.isFinite(value) ? value : NaN, section: row.section as "regular" | "addon" }] : [];
    }),
    ...others.map((o) => ({ material: o.material, sub: o.sub, qty: Number(o.qty), section: "other" as const })),
  ].filter((l) => !(l.qty === 0));
  const sentRequest = sent ? firm.requests.find((r) => r.no === sent) : undefined;

  const close = () => {
    setOpen(false);
    setProblem(null);
  };
  const send = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    if (lines.length === 0) return setProblem("empty");
    const wrong = firm.checkStageOrder(projectId, lines, due, person);
    if (wrong) return setProblem(wrong);
    setProblem(null);
    const sending = lines;
    const words = note;
    const { orderStageMaterials } = demo;
    setOpen(false);
    pause.start({
      verb: "Sending",
      what: `Material order for stage ${list.stage}, ${list.projectName}, ${sending.length} ${sending.length === 1 ? "item" : "items"}`,
      origin: event.currentTarget,
      commit: () => {
        const result = orderStageMaterials(projectId, sending, due, person, words);
        if (!result.ok) {
          setProblem(result.reason);
          setOpen(true);
          return;
        }
        setQty({});
        setOthers([]);
        setNote("");
        setSent(result.no);
      },
    });
  };

  const section = (title: string, rows: Row[]) =>
    rows.length > 0 && (
      <section className="grid gap-1.5" aria-label={title}>
        <h3 className="lettering text-ink-soft">{title}</h3>
        <ul className="grid gap-1.5">
          {rows.map((row) => (
            <OrderRow
              key={row.key}
              row={row}
              qty={qty[row.key] ?? ""}
              sub={subs[row.key] ?? row.sub}
              onQty={(v) => {
                setQty((q) => ({ ...q, [row.key]: v }));
                setProblem(null);
              }}
              onSub={(v) => setSubs((s) => ({ ...s, [row.key]: v }))}
            />
          ))}
        </ul>
      </section>
    );

  return (
    <section id={id} className="site-jump glass grid gap-3 p-2 sm:p-3" aria-labelledby={`${ids}-title`}>
      <PanelHead id={`${ids}-title`} title="Order material" icon="box" />
      {may && !held && (
        <button type="button" className="btn btn-primary min-h-12 gap-2 justify-self-start px-5" aria-disabled={busy ? true : undefined} onClick={() => setOpen(true)}>
          <Icon name="plus" />
          Order material
        </button>
      )}
      {may && held && <p className="text-15 text-ink-soft">On hold. Nothing is ordered for this stage until the hold is lifted.</p>}

      {sentRequest && (
        <p className="glass-inner flex flex-wrap items-center gap-2 px-3 py-2 text-15 text-ink" role="status">
          <Icon name="check" className="size-4.5 text-kota" />
          Sent · {requestShortName(sentRequest.no)} · {sentRequest.siteStatusWords}
        </p>
      )}

      <dialog
        ref={sheet}
        aria-labelledby={`${ids}-sheet`}
        className="glass-pop m-auto max-h-[calc(100dvh-1.5rem)] w-[min(34rem,calc(100vw-1.5rem))] max-w-none overflow-hidden p-0 text-ink backdrop:bg-rosewood/45 max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none"
        onClose={close}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {open && (
          <div className="flex max-h-[calc(100dvh-1.5rem-2px)] flex-col gap-3 p-4 sm:p-5">
            <header className="grid shrink-0 gap-0.5">
              <h2 id={`${ids}-sheet`} className="text-17 font-semibold text-ink">
                Order material · Stage {list.stage}
              </h2>
              <p className="text-13 text-ink-soft">{list.work}</p>
            </header>
            <div className="-mx-1 grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain px-1 py-0.5">
              {section("Regular", regular)}
              {section("Add-ons", addons)}
              {manager && (
                <section className="grid gap-1.5" aria-label="Something else">
                  <h3 className="lettering text-ink-soft">Something else</h3>
                  {others.map((o, i) => (
                    <div key={`${o.key}-${i}`} className="glass-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="min-w-0 text-15 text-ink">{catalogue.find((c) => c.key === o.key)?.label ?? `${o.material}, ${o.sub}`}</span>
                      <span className="flex items-center gap-2">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={REQUEST_QTY_MAX}
                          aria-label="Quantity"
                          value={o.qty}
                          onChange={(event) => setOthers((list) => list.map((x, j) => (j === i ? { ...x, qty: event.target.value } : x)))}
                          className={`${field} w-24 tabular-nums`}
                        />
                        <button type="button" className="btn btn-glass btn-sm" onClick={() => setOthers((list) => list.filter((_, j) => j !== i))}>
                          Remove
                        </button>
                      </span>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Something else" value={otherKey} onChange={(event) => setOtherKey(event.target.value)} className={`${field} min-w-0 flex-1`}>
                      <option value="">Choose from the catalogue</option>
                      {catalogue.map((l) => (
                        <option key={l.key} value={l.key}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-glass btn-sm"
                      onClick={() => {
                        const picked = catalogue.find((c) => c.key === otherKey);
                        if (!picked) return;
                        setOthers((list) => [...list, { key: picked.key, material: picked.material, sub: picked.sub, qty: "" }]);
                        setOtherKey("");
                      }}
                    >
                      Add
                    </button>
                  </div>
                </section>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  <span className="lettering text-ink-soft">Needed by</span>
                  <input
                    type="date"
                    min={list.earliestNeededBy}
                    max={addDays(list.earliestNeededBy, 365)}
                    value={due}
                    onChange={(event) => {
                      if (event.target.value) setNeededBy(event.target.value);
                      setProblem(null);
                    }}
                    className={field}
                  />
                </label>
                <label className="grid gap-1">
                  <span className="lettering text-ink-soft">Note, if any</span>
                  <input type="text" maxLength={400} value={note} onChange={(event) => setNote(event.target.value)} className={field} />
                </label>
              </div>
            </div>
            <footer className="grid shrink-0 gap-2 border-t border-ink/10 pt-3">
              {problem ? (
                <p className="late-text text-15" role="alert">
                  {STAGE_ORDER_PROBLEM_WORDS[problem]}
                  {problem === "lead-time" && ` · earliest ${shortWeekdayDate(list.earliestNeededBy)}`}
                </p>
              ) : (
                <p className="flex flex-wrap items-center gap-2 text-13 text-ink-soft">
                  {manager ? "To procurement" : `To the Project Manager · ${pm?.first ?? "the Project Manager"}`}
                  {list.projectCode && <span className="glass-chip">{list.projectCode}</span>}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-glass min-h-12" onClick={close}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary min-h-12 gap-2" aria-disabled={busy ? true : undefined} onClick={send}>
                  <Icon name="send" />
                  {lines.length > 1 ? `Send ${lines.length} items` : "Send"}
                </button>
              </div>
            </footer>
          </div>
        )}
      </dialog>

      <StageRequests requests={list.requests} stage={list.stage} person={person} focus={focus} />
    </section>
  );
}
