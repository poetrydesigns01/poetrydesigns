/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Empty, Panel } from "@/components/admin/glass-kit";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm } from "@/lib/demo-store";
import { GREEN_SIGNAL_WORDS } from "@/lib/firm";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate, inr } from "@/lib/format";
import type { PaymentStageView } from "@/lib/portal";
import { postHolder } from "@/lib/posts";
import { stageMoneyOf } from "@/lib/stage-money";
import { PRICE_WORDS } from "@/lib/words";
import { today as clockToday } from "@/lib/clock";
import { BillForm } from "./bill-form";
import { focusReturn } from "./focus-return";
import { usePanel, type Panel as RowPanel } from "./rows";
import { hasFinance, rupeesFrom } from "./shared";
import { stageUnlock } from "./stage-unlock";

// One construction stage's money (Poetry, 19 Dec: money in and out moved into each project, by
// stage), the stage screen's Money tab for finance and the admin:
//   - the instalment: its amount with GST, the letter, what came in (each receipt), and where it
//     stands: Not due, Letter out, Client says paid, Paid, Green signal given
//   - the accountant: Raise letter, Confirm receipt (each through the store's writer)
//   - procurement (the lead or the house's buyer): Give green signal, once the instalment is in
//     full. Only then does the stage open for the site (once the stage before is complete)
//   - money out: this stage's bills, Enter bill (the accountant), and its orders not yet billed
//   - the client's change payments on this stage (procurement confirms them on the change)
// Every write goes through the five-second pause.

type Source = "bank" | "client";

const ROW = "glass-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-2.5";

/** The toggle that opens a row's form ("Confirm receipt", "Enter bill"). */
export function ConfirmToggle({ id, panel, label, name }: { id: string; panel: RowPanel; label: string; name: string }) {
  const open = panel.isOpen(id);
  return (
    <button
      type="button"
      className="btn btn-glass min-h-11 w-full whitespace-nowrap text-15 sm:w-auto"
      aria-expanded={open}
      aria-label={`${open ? "Close" : label}, ${name}`}
      onClick={(event) => panel.toggle(id, event.currentTarget)}
    >
      {open ? "Close" : label}
    </button>
  );
}

/** "Raise letter": the demand letter for an instalment whose work is done (the accountant, or the admin). */
export function RaiseLetter({ stage, name, person }: { stage: PaymentStageView; name: string; person: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  return (
    <button
      type="button"
      className="btn btn-glass min-h-11 w-full whitespace-nowrap text-15 sm:w-auto"
      aria-disabled={pause.pending !== null}
      aria-label={`Raise letter, ${name} ${stage.instalmentLabel}`}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { raiseLetter } = demo;
        const restore = focusReturn(event.currentTarget, `pay:${stage.projectId}:${stage.n}`);
        pause.start({
          what: `Demand letter for ${name}, ${stage.instalmentLabel}`,
          origin: event.currentTarget,
          commit: () => {
            raiseLetter(stage.projectId, stage.n, person);
            restore();
          },
        });
      }}
    >
      Raise letter
    </button>
  );
}

/** "Give green signal": procurement says stage n may start on site, once its instalment is in full. */
export function GiveGreenSignal({ projectId, n, name, person }: { projectId: ProjectId; n: number; name: string; person: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  return (
    <button
      type="button"
      className="btn btn-primary min-h-12 w-full gap-2 sm:w-auto"
      aria-disabled={pause.pending !== null}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { giveGreenSignal } = demo;
        pause.start({
          what: `Green signal for ${name}, stage ${n}`,
          origin: event.currentTarget,
          commit: () => void giveGreenSignal(projectId, n, person),
        });
      }}
    >
      Give green signal
    </button>
  );
}

/** Confirms money in for one instalment: the amount, when, from whom and the bank reference. */
export function ConfirmReceipt({ stage, name, person, onDone }: { stage: PaymentStageView; name: string; person: PersonId; onDone: () => void }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const submitRef = useRef<HTMLButtonElement>(null);
  const [amount, setAmount] = useState(String(stage.outstanding));
  const [on, setOn] = useState(clockToday());
  const [source, setSource] = useState<Source>(stage.state === "client-paid" ? "client" : "bank");
  const [reference, setReference] = useState(stage.clientRef ?? "");
  const [errors, setErrors] = useState<{ amount?: string; reference?: string; on?: string }>({});
  const value = rupeesFrom(amount);
  // What this receipt does on site: in full the stage then waits for the green signal; a part leaves it locked.
  const unlock = stageUnlock(firm, stage.projectId, stage.n);
  const inFull = Number.isFinite(value) && value >= stage.outstanding;
  const unlockWords = unlock ? (inFull || !unlock.part ? unlock.full : unlock.part) : "";

  const submit = (origin: HTMLElement) => {
    if (pause.pending !== null) return;
    const next: typeof errors = {};
    if (!Number.isFinite(value) || value <= 0) next.amount = "Enter the amount.";
    else if (value > stage.outstanding) next.amount = `Max ${inr(stage.outstanding)}.`;
    if (!reference.trim()) next.reference = "Enter the UTR.";
    if (!on || on > clockToday()) next.on = "Not after today.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const { recordReceipt } = demo;
    pause.start({
      what:
        stage.n >= 1 && inFull
          ? `Confirm receipt · stage ${stage.n} then waits for the green signal`
          : `${inr(value)} for ${name}, ${stage.instalmentLabel}`,
      origin,
      commit: () => {
        if (recordReceipt({ projectId: stage.projectId, n: stage.n, amount: value, source, reference, on }, person)) onDone();
      },
    });
  };

  return (
    <form
      className="mt-1 grid gap-4 rounded-xl border border-ink/10 bg-white/50 p-3 sm:p-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit(submitRef.current ?? event.currentTarget);
      }}
    >
      <div className="grid items-start gap-4 sm:grid-cols-3">
        <div>
          <Field label="Amount with GST" error={errors.amount}>
            <input className={field} inputMode="numeric" autoComplete="off" value={amount} aria-invalid={errors.amount ? true : undefined} onChange={(event) => setAmount(event.target.value)} />
          </Field>
        </div>
        <div>
          <Field label="Received on" error={errors.on}>
            <input className={field} type="date" value={on} max={clockToday()} onChange={(event) => setOn(event.target.value)} />
          </Field>
        </div>
        <div>
          <Field label="UTR" error={errors.reference}>
            <input className={field} autoComplete="off" value={reference} aria-invalid={errors.reference ? true : undefined} onChange={(event) => setReference(event.target.value)} />
          </Field>
        </div>
      </div>
      <ChipGroup label="From" columns={2} className="sm:max-w-md">
        <Chip pressed={source === "client"} onClick={() => setSource("client")}>
          Client
        </Chip>
        <Chip pressed={source === "bank"} onClick={() => setSource("bank")}>
          Bank
        </Chip>
      </ChipGroup>
      {unlockWords && (
        <p className="glass-inner px-3 py-2.5 text-15 text-ink" aria-live="polite">
          {unlockWords}
        </p>
      )}
      <div>
        <button ref={submitRef} type="submit" className="btn btn-primary min-h-12 w-full sm:w-auto" aria-disabled={pause.pending !== null}>
          Confirm receipt
        </button>
      </div>
    </form>
  );
}

/** A stage's Money tab: the instalment, the green signal, the bills and orders, the change payments. */
export function StageMoney({ projectId, n, person }: { projectId: ProjectId; n: number; person: PersonId }) {
  const firm = useFirm();
  const panel = usePanel();
  const [other, setOther] = useState(false);
  const p = firm.project(projectId);
  const me = firm.person(person);
  if (!p) return null;
  const money = stageMoneyOf(firm, projectId, n);
  const stage = money.instalment;
  const books = hasFinance(me) || me?.role === "admin";
  const keepsBooks = hasFinance(me);
  const buyer = firm.buysFor(projectId, person);
  const problem = firm.greenSignalProblem(projectId, n, person);
  const accountant = postHolder(firm, "accountant");
  const lead = postHolder(firm, "procurementLead");
  const receipts = firm.receipts.filter((r) => r.projectId === projectId && r.n === n);
  const bills = firm.bills.filter((b) => b.projectId === projectId && b.n === n && !b.deleted);
  const unbilled = firm.pos.filter((po) => po.projectId === projectId && po.n === n && !po.billed);
  const changePays = firm.changePayments(projectId).filter((c) => c.n === n);
  const payId = `pay:${projectId}:${n}`;

  return (
    <div className="grid gap-3">
      <Panel title={stage ? stage.instalmentLabel : `Stage ${n}`} strong aside={<StatusChip tone={money.tone}>{money.stateWords}</StatusChip>}>
        {!stage ? (
          <Empty>Payment schedule coming</Empty>
        ) : (
          <div className="grid gap-3">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Figure label="Amount, with GST" value={inr(stage.total)} />
              <Figure label="Received" value={stage.received > 0 ? inr(stage.received) : "–"} />
              <Figure label="Left" value={stage.outstanding > 0 ? inr(stage.outstanding) : "–"} />
            </dl>
            <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-13 text-ink-soft">
              <span>{stage.letterNo ? `Letter ${stage.letterNo}` : "No letter yet"}</span>
              {stage.dueDate && <span>Due {formatShortDate(stage.dueDate)}</span>}
              {stage.clientPaidAt && stage.state === "client-paid" && <span>Client says paid{stage.clientRef ? ` · Ref ${stage.clientRef}` : ""}</span>}
            </p>
            {receipts.length > 0 && (
              <ul className="grid gap-1" aria-label="Receipts">
                {receipts.map((r) => (
                  <li key={r.id} className={ROW}>
                    <span className="grid min-w-0">
                      <span className="text-15 font-semibold">{r.on ? formatShortDate(r.on) : "Earlier"}</span>
                      <span className="truncate text-13 text-ink-soft">
                        {r.source === "bank" ? "Bank" : "Client"} · {r.reference}
                      </span>
                    </span>
                    <span className="figure text-15">{inr(r.amount)}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* The green signal: what opens the stage on site once the money is in full. */}
            {n >= 1 && (
              <div className="glass-inner grid gap-2 px-3 py-3" id={`signal-${n}`}>
                {money.clearedOn ? (
                  <p className="text-15 text-ink">Green signal given {formatShortDate(money.clearedOn)}</p>
                ) : stage.awaitingSignal ? (
                  <>
                    <p className="text-15 font-semibold text-ink">Paid · waiting for procurement&apos;s green signal</p>
                    {buyer && problem === null ? (
                      <GiveGreenSignal projectId={projectId} n={n} name={p.name} person={person} />
                    ) : (
                      <p className="text-13 text-ink-soft">{buyer && problem ? GREEN_SIGNAL_WORDS[problem] : `${lead?.first ?? "Procurement"} gives the green signal`}</p>
                    )}
                  </>
                ) : (
                  <p className="text-15 text-ink-soft">{stageUnlock(firm, projectId, n)?.chip ?? "The green signal comes once the instalment is in full"}</p>
                )}
              </div>
            )}

            {books && (stage.canRaiseLetter || stage.canConfirm) && (
              <div className="flex flex-wrap gap-2" data-row-id={payId}>
                {stage.canRaiseLetter && <RaiseLetter stage={stage} name={p.name} person={person} />}
                {keepsBooks && stage.canConfirm && <ConfirmToggle id={payId} panel={panel} label="Confirm receipt" name={`${p.name} ${stage.instalmentLabel}`} />}
              </div>
            )}
            {keepsBooks && stage.canConfirm && panel.isOpen(payId) && <ConfirmReceipt stage={stage} name={p.name} person={person} onDone={panel.close} />}
            {!keepsBooks && accountant && (stage.canConfirm || stage.canRaiseLetter) && (
              <p className="px-1 text-13 text-ink-soft">{accountant.first} records money in</p>
            )}
          </div>
        )}
      </Panel>

      <Panel
        title="Bills and orders"
        aside={
          <span className="grid justify-items-end">
            <span className="figure text-15">{inr(money.billed)}</span>
            <span className="text-13 text-ink-soft">billed, {PRICE_WORDS.beforeGst}</span>
          </span>
        }
      >
        <div className="grid gap-2">
          {bills.length === 0 && unbilled.length === 0 && <Empty>Nothing billed or on order yet</Empty>}
          {bills.length > 0 && (
            <ul className="grid gap-1" aria-label="Bills">
              {bills.map((b) => (
                <li key={b.id} className={ROW}>
                  <span className="grid min-w-0">
                    <span className="truncate text-15 font-semibold">
                      {b.billNo} · {b.earlier ? "Several" : b.vendor}
                    </span>
                    <span className="truncate text-13 text-ink-soft">
                      {b.earlier ? "Before the portal" : formatShortDate(b.on)}
                      {b.poNo ? ` · ${b.poNo}` : ""} · GST {inr(b.gst)}
                    </span>
                  </span>
                  <span className="figure text-15">{inr(b.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {unbilled.length > 0 && (
            <>
              <p className="lettering px-1 pt-1 text-ink-soft">On order, not billed</p>
              <ul className="grid gap-1">
                {unbilled.map((po) => {
                  const id = `bill:${po.no}`;
                  return (
                    <li key={po.no} className="glass-row grid gap-2 px-3 py-2.5" data-row-id={id}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="grid min-w-0">
                          <span className="truncate text-15 font-semibold">
                            {po.no} · {po.vendor}
                          </span>
                          <span className="text-13 text-ink-soft">
                            {inr(po.amount)} {PRICE_WORDS.beforeGst}
                            {po.billIn ? ` · bill in ${formatShortDate(po.billIn)}` : ""}
                          </span>
                        </span>
                        {keepsBooks && <ConfirmToggle id={id} panel={panel} label="Enter bill" name={po.no} />}
                      </div>
                      {keepsBooks && panel.isOpen(id) && (
                        <div className="glass-inner p-3">
                          <BillForm person={person} preset={po} projectId={projectId} stage={n} onDone={panel.close} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {keepsBooks && (
            <div className="grid gap-2">
              <button type="button" className="btn btn-glass min-h-11 justify-self-start px-4 text-15" aria-expanded={other} onClick={() => setOther((o) => !o)}>
                {other ? "Close" : "Enter a bill"}
              </button>
              {other && (
                <div className="glass-inner p-3">
                  <BillForm person={person} projectId={projectId} stage={n} onDone={() => setOther(false)} />
                </div>
              )}
            </div>
          )}
          {!keepsBooks && accountant && <p className="px-1 text-13 text-ink-soft">{accountant.first} enters bills</p>}
        </div>
      </Panel>

      {changePays.length > 0 && (
        <Panel title="Change payments">
          <ul className="grid gap-1">
            {changePays.map((c) => (
              <li key={c.id} className={ROW}>
                <span className="grid min-w-0">
                  <Link href={c.href} className="link justify-self-start truncate text-15 font-semibold">
                    {c.what}
                  </Link>
                  <span className="text-13 text-ink-soft">{c.staffWords}</span>
                </span>
                <span className="grid justify-items-end">
                  <span className="figure text-15">{inr(c.total)}</span>
                  <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-inner min-w-0 px-3 py-2">
      <dt className="lettering text-ink-soft">{label}</dt>
      <dd className="figure truncate text-17">{value}</dd>
    </div>
  );
}
