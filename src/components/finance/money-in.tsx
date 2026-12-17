/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { useScope } from "@/components/register/project-switch";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { EmptyCard } from "@/components/shared/empty-card";
import { CountPill } from "@/components/site/site-kit";
import { getDemoSnapshot, useDemo, useFirm, useViewer } from "@/lib/demo-store";
import { moneyRowAnchor } from "@/lib/staff-routes";
import { emptyPlace } from "@/lib/empty-words";
import type { PersonId } from "@/lib/firm-data";
import { formatShortDate, formatStampShort, inr } from "@/lib/format";
import { inrShort, moneyAhead } from "@/lib/money";
import type { PaymentStageView } from "@/lib/portal";
import { postHolder } from "@/lib/posts";
import { PRICE_WORDS } from "@/lib/words";
import { FeeRows, feesToHandle } from "./fee-rows";
import { focusReturn } from "./focus-return";
import { isOverdue, unpaid } from "./instalment-weeks";
import { ProjectLink, usePanel, type Panel } from "./rows";
import { hasFinance, inScope, rupeesFrom } from "./shared";
import { stageUnlock } from "./stage-unlock";
import { today as clockToday } from "@/lib/clock";

// Money in, the accounts side of each project's plan. The queues come first: payments a
// client says she has made, to confirm against the bank, and letters to raise for instalments
// whose work is done. Then one line for the weeks ahead, and the rest: letters out, architect
// fees, what came in this month and hours bought. Each instalment says which site stage it
// opens: recording it in full unlocks the stage by itself, so nobody has to tell the site.
// Each project's eleven-dot instalment track is on its own Money tab. An instalment with part of
// its money in says what was received and what is left, and a letter is said to be raised only
// when there is one: the rest of a sign-up that came in part at booking is a letter to raise.
// "Change payments" lists what clients owe and have paid for changes on site (paid apart from
// the instalments, by their own link), each named as a change payment with its house.

type Source = "bank" | "client";

// Name and amount on the first line, the amount in a fixed column near the name; the
// status and the row's one action on the second.
const ROW = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-3 py-3";

/** "week of 16 Nov", for the line under an instalment. */
function weekWords(s: PaymentStageView): string {
  return `${s.dueWeekLabel.charAt(0).toLowerCase()}${s.dueWeekLabel.slice(1)}`;
}

export function MoneyIn() {
  const firm = useFirm();
  const me = useViewer("finance");
  const scope = useScope("finance");
  const panel = usePanel();
  const finance = hasFinance(me);
  const accountant = postHolder(firm, "accountant");

  const stages = inScope(firm.paymentStages, scope);
  const overdue = unpaid(stages).filter(isOverdue);
  // The next four weeks in one line, with GST (D6): this week and the three after, anything to act on now counted in.
  const ahead = moneyAhead(stages);
  const aheadWords =
    ahead.count === 0
      ? `Next ${ahead.weeks} weeks: nothing due`
      : `Next ${ahead.weeks} weeks: ${inrShort(ahead.total)} ${PRICE_WORDS.withGst} from ${ahead.count} ${ahead.count === 1 ? "instalment" : "instalments"}`;

  const toConfirm = stages
    .filter((s) => s.state === "client-paid")
    .sort((a, b) => (a.clientPaidAt ?? "").localeCompare(b.clientPaidAt ?? ""));
  // Its work is done: the letter goes out. Ones the client asked for first.
  const toRaise = stages
    .filter((s) => s.canRaiseLetter)
    .sort(
      (a, b) =>
        Number(!a.letterRequestedAt) - Number(!b.letterRequestedAt) || a.expectedDueDate.localeCompare(b.expectedDueDate),
    );
  // A letter is out: never a sign-up that only has a part in and no letter yet (that is one to raise).
  const awaiting = stages.filter((s) => s.state === "due" && s.hasLetter).sort((a, b) => b.overdueDays - a.overdueDays);
  const month = clockToday().slice(0, 7);
  const received = stages
    .filter((s) => s.receivedAt?.startsWith(month))
    .sort((a, b) => (b.receivedAt ?? "").localeCompare(a.receivedAt ?? ""));
  const additions = inScope(firm.additions, scope)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6);
  // Fees for architect time the client approved: invoice, then the money.
  const fees = feesToHandle(firm.clientRequests, scope);
  // Fees paid this month stay in view under "Received this month".
  const feesIn = firm.clientRequests
    .filter((r) => r.fee?.state === "paid" && (r.fee.receivedOn ?? r.fee.receivedAt ?? "").startsWith(month))
    .filter((r) => scope === "all" || r.projectId === scope)
    .sort((a, b) => (b.fee?.receivedAt ?? "").localeCompare(a.fee?.receivedAt ?? ""));

  // Payments for client changes on site: still to come, and received this month.
  const changePays = inScope(firm.changePayments(), scope).filter((c) => c.state !== "paid" || (c.receivedOn ?? "").startsWith(month));

  const nameOf = (s: PaymentStageView) => firm.project(s.projectId)?.name ?? s.projectId;

  // No payment schedule yet (no project signed up in this view): one card, no empty queues.
  if (stages.length === 0 && fees.length === 0 && additions.length === 0 && changePays.length === 0) {
    return (
      <>
        <StaffBoard place="Money in" headline="Nothing due yet" />
        <EmptyCard className="mt-6" {...emptyPlace(firm, "/staff/finance/money")} />
      </>
    );
  }

  const headline =
    toConfirm.length > 0
      ? `${toConfirm.length} to confirm`
      : toRaise.length > 0
        ? `${toRaise.length} ${toRaise.length === 1 ? "letter" : "letters"} to raise`
        : "Nothing to confirm";
  const state = overdue.length > 0 ? `${overdue.length} overdue` : undefined;

  return (
    <>
      <StaffBoard place="Money in" headline={headline} state={state} />

      {!finance && accountant && (
        <div className="glass mt-6 flex flex-wrap items-center gap-2 px-3 py-2">
          <StatusChip tone="locked">View only</StatusChip>
          <span className="text-15 text-ink-soft">{accountant.first} records money in</span>
        </div>
      )}

      <div className="mt-6 grid gap-6">
        <Queues>
          <Block id="confirm" title="Client says paid" count={toConfirm.length} empty="Nothing to confirm">
            {toConfirm.map((s) => (
              <StageRow
                key={`${s.projectId}:${s.n}`}
                stage={s}
                name={nameOf(s)}
                meta={
                  <>
                    <StatusChip tone="waiting">Payment made</StatusChip>
                    <span className="text-13 text-ink-soft">
                      {s.clientRef ? `Ref ${s.clientRef}` : "No ref"}
                      {s.clientPaidAt ? ` · ${formatStampShort(s.clientPaidAt)}` : ""}
                      {s.partWords ? ` · ${s.partWords}` : ""}
                    </span>
                  </>
                }
                action={finance ? <ConfirmToggle stage={s} name={nameOf(s)} panel={panel} label="Confirm receipt" /> : undefined}
                panel={
                  finance && panel.isOpen(rowId(s)) ? <ConfirmReceipt stage={s} name={nameOf(s)} person={me.id} onDone={panel.close} /> : null
                }
              />
            ))}
          </Block>

          <Block id="raise" title="Letters to raise" count={toRaise.length} empty="None due">
            {toRaise.map((s) => (
              <StageRow
                key={`${s.projectId}:${s.n}`}
                stage={s}
                name={nameOf(s)}
                meta={
                  <>
                    <StatusChip tone={isOverdue(s) ? "late" : "waiting"}>{s.status}</StatusChip>
                    <span className="text-13 text-ink-soft">
                      {s.letterRequestedAt ? formatStampShort(s.letterRequestedAt) : s.dueWeekLabel}
                      {s.partWords ? ` · ${s.partWords}` : ""}
                    </span>
                  </>
                }
                action={
                  finance ? (
                    <span className="flex flex-wrap gap-2 sm:justify-end">
                      <RaiseLetter stage={s} name={nameOf(s)} person={me.id} />
                      {/* The rest of a part-received sign-up may come in before its letter goes out. */}
                      {s.canConfirm && <ConfirmToggle stage={s} name={nameOf(s)} panel={panel} label="Record receipt" />}
                    </span>
                  ) : undefined
                }
                panel={
                  finance && s.canConfirm && panel.isOpen(rowId(s)) ? <ConfirmReceipt stage={s} name={nameOf(s)} person={me.id} onDone={panel.close} /> : null
                }
              />
            ))}
          </Block>
        </Queues>

        <p className="glass flex min-h-12 items-center px-4 py-3 text-15 font-semibold text-ink">{aheadWords}</p>

        <Queues>
          <Block id="awaited" title="Letters out" count={awaiting.length} empty="No letters open">
            {awaiting.map((s) => (
              <StageRow
                key={`${s.projectId}:${s.n}`}
                stage={s}
                name={nameOf(s)}
                meta={
                  <>
                    <StatusChip tone={s.overdueDays > 0 ? "late" : "done"}>{s.overdueDays > 0 ? s.status : "Letter raised"}</StatusChip>
                    <span className="text-13 text-ink-soft">
                      {s.letterNo?.split("/").pop()}
                      {s.dueDate ? ` · due ${formatShortDate(s.dueDate)}` : ""}
                      {s.partWords ? ` · ${s.partWords}` : ""}
                    </span>
                  </>
                }
                action={finance ? <ConfirmToggle stage={s} name={nameOf(s)} panel={panel} label="Record receipt" /> : undefined}
                panel={
                  finance && panel.isOpen(rowId(s)) ? <ConfirmReceipt stage={s} name={nameOf(s)} person={me.id} onDone={panel.close} /> : null
                }
              />
            ))}
          </Block>

          <Block id="fees" title="Architect fees" count={fees.length} empty="None to bill">
            <FeeRows rows={fees} finance={finance} person={me.id} />
          </Block>

          {changePays.length > 0 && (
            <Block id="change-payments" title="Change payments" count={changePays.length}>
              {changePays.map((c) => (
                <li key={c.id} data-row-id={`change-pay:${c.id}`} className={`glass-row ${ROW}`}>
                  <span className="grid min-w-0">
                    <ProjectLink id={c.projectId} name={c.projectName} className="flex items-center justify-self-start text-15 font-semibold max-md:min-h-11" />
                    <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">
                      Change payment · {c.what} · stage {c.n}
                    </span>
                  </span>
                  <span className="grid min-w-24 justify-items-end text-right">
                    <span className="figure text-15 text-ink">{inr(c.total)}</span>
                    <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 max-sm:col-span-2">
                    <StatusChip tone={c.tone}>{c.state === "paid" ? "Received" : c.staffWords}</StatusChip>
                    <span className="text-13 text-ink-soft">
                      {[c.receivedOn ? formatShortDate(c.receivedOn) : "", c.reference ? `Ref ${c.reference}` : ""].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="reg-action flex max-sm:col-span-2 sm:justify-end">
                    <Link href={c.href} className="btn btn-glass min-h-11 w-full whitespace-nowrap text-15 sm:w-auto" aria-label={`Open the change, ${c.projectName}, ${c.what}`}>
                      Open the change
                    </Link>
                  </span>
                </li>
              ))}
            </Block>
          )}

          <Block id="received" title="Received this month" count={received.length + feesIn.length} empty="Nothing in yet">
            {feesIn.map((r) => (
              <li key={r.id} className={`glass-row ${ROW}`}>
                <span className="grid min-w-0">
                  <ProjectLink id={r.projectId} name={firm.project(r.projectId)?.name ?? r.projectId} className="flex items-center justify-self-start text-15 font-semibold max-md:min-h-11" />
                  <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">
                    {[`Architect fee, ${r.title.toLowerCase()}`, r.fee?.invoiceNo].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="grid min-w-24 justify-items-end text-right">
                  <span className="figure text-15">{inr(r.fee?.total ?? 0)}</span>
                  <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
                </span>
                <span className="col-span-2 flex flex-wrap items-center gap-2">
                  <StatusChip tone="done">Received</StatusChip>
                  <span className="text-13 text-ink-soft">
                    {[r.fee?.receivedOn ? formatShortDate(r.fee.receivedOn) : "", r.fee?.reference].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </li>
            ))}
            {received.map((s) => (
              <StageRow
                key={`${s.projectId}:${s.n}`}
                stage={s}
                name={nameOf(s)}
                amount={s.received}
                meta={
                  <>
                    <StatusChip tone="done">Received</StatusChip>
                    {s.receivedAt && <span className="text-13 text-ink-soft">{formatShortDate(s.receivedAt)}</span>}
                  </>
                }
              />
            ))}
          </Block>

          {additions.length > 0 && (
            <Block id="hours" title="Hours bought" count={additions.length}>
              {additions.map((a) => (
                <li key={a.id} className={`glass-row ${ROW}`}>
                  <span className="grid min-w-0">
                    <ProjectLink id={a.projectId} name={firm.project(a.projectId)?.name ?? a.projectId} className="flex items-center justify-self-start text-15 font-semibold max-md:min-h-11" />
                    <span className="text-13 text-ink-soft">{a.hours} hours</span>
                  </span>
                  <span className="grid min-w-24 justify-items-end text-right">
                    <span className="figure text-15">{inr(a.amount)}</span>
                    <span className="text-13 text-ink-soft">{PRICE_WORDS.beforeGst}</span>
                  </span>
                  <span className="col-span-2 flex flex-wrap items-center gap-2">
                    <StatusChip tone="done">Received</StatusChip>
                    <span className="text-13 text-ink-soft">
                      {formatShortDate(a.receivedOn)}
                    </span>
                  </span>
                </li>
              ))}
            </Block>
          )}
        </Queues>
      </div>
    </>
  );
}

function rowId(s: PaymentStageView): string {
  return `pay:${s.projectId}:${s.n}`;
}

/** A run of queues. Ones with rows stand two to a row from 1280 px; empty ones say so in a
 *  single quiet line under them, instead of a panel each. */
function Queues({ children }: { children: ReactNode }) {
  const blocks = (Array.isArray(children) ? children : [children]).filter(
    (c): c is ReactElement<BlockProps> => Boolean(c) && typeof c === "object" && "props" in c,
  );
  const full = blocks.filter((b) => b.props.count > 0);
  const empty = blocks.filter((b) => b.props.count === 0);
  return (
    <>
      {full.length > 0 && <div className="grid items-start gap-6 xl:grid-cols-2">{full}</div>}
      {empty.length > 0 && (
        <ul aria-label="Nothing waiting" className="glass flex flex-wrap gap-x-6 gap-y-1 px-4 py-3">
          {empty.map((b) => (
            <li key={b.props.id} className="flex items-baseline gap-2 text-15">
              <span className="font-semibold text-ink">{b.props.title}</span>
              <span className="text-ink-soft">{b.props.empty}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type BlockProps = {
  id: string;
  title: string;
  count: number;
  empty?: string;
  children: ReactNode;
};

function Block({ id, title, count, children }: BlockProps) {
  return (
    <section className="glass min-w-0 p-2 sm:p-3" aria-labelledby={`${id}-heading`}>
      <div className="flex min-h-11 items-center gap-2 px-3 pb-1">
        <h2 id={`${id}-heading`} tabIndex={-1} className="text-17 font-semibold text-ink outline-none">
          {title}
        </h2>
        <CountPill n={count} />
      </div>
      <ul>{children}</ul>
    </section>
  );
}

function StageRow({
  stage,
  name,
  amount,
  meta,
  action,
  panel,
}: {
  stage: PaymentStageView;
  name: string;
  /** Defaults to what is still to come. */
  amount?: number;
  meta: ReactNode;
  action?: ReactNode;
  panel?: ReactNode;
}) {
  const firm = useFirm();
  const unlock = stageUnlock(firm, stage.projectId, stage.n);
  return (
    <li id={moneyRowAnchor(stage.projectId, stage.n)} data-row-id={rowId(stage)} className={`glass-row scroll-mt-24 ${ROW}`}>
      <span className="grid min-w-0">
        <ProjectLink id={stage.projectId} name={name} className="flex items-center justify-self-start text-15 font-semibold max-md:min-h-11" />
        <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">
          {stage.instalmentLabel} · {weekWords(stage)}
        </span>
      </span>
      <span className="grid min-w-24 justify-items-end text-right">
        <span className="figure text-15 text-ink">{inr(amount ?? stage.outstanding)}</span>
        <span className="text-13 text-ink-soft">{PRICE_WORDS.withGst}</span>
      </span>
      <span className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 ${action ? "max-sm:col-span-2" : "col-span-2"}`}>
        {meta}
        {unlock && (
          <StatusChip tone={unlock.tone}>
            <span title={unlock.work}>{unlock.chip}</span>
          </StatusChip>
        )}
      </span>
      {action && <span className="reg-action flex max-sm:col-span-2 sm:justify-end">{action}</span>}
      {panel && <div className="col-span-2">{panel}</div>}
    </li>
  );
}

function ConfirmToggle({ stage, name, panel, label }: { stage: PaymentStageView; name: string; panel: Panel; label: string }) {
  const open = panel.isOpen(rowId(stage));
  return (
    <button
      type="button"
      className="btn btn-glass min-h-11 w-full whitespace-nowrap text-15 sm:w-auto"
      aria-expanded={open}
      aria-label={`${open ? "Close" : label}, ${name} ${stage.instalmentLabel}`}
      onClick={(event) => panel.toggle(rowId(stage), event.currentTarget)}
    >
      {open ? "Close" : label}
    </button>
  );
}

function RaiseLetter({ stage, name, person }: { stage: PaymentStageView; name: string; person: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  return (
    <button
      type="button"
      className="btn btn-glass min-h-11 w-full whitespace-nowrap text-15 sm:w-auto"
      aria-disabled={pause.pending !== null}
      aria-label={`Raise letter, ${name} ${stage.instalmentLabel}`}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { record } = demo;
        const letterNo = firm.nextLetterNo;
        // The row moves on to "awaited": focus follows it there.
        const restore = focusReturn(event.currentTarget, rowId(stage));
        pause.start({
          what: `Demand letter for ${name}, ${stage.instalmentLabel}`,
          origin: event.currentTarget,
          commit: () => {
            record({ kind: "payment.raised", projectId: stage.projectId, n: stage.n, letterNo, by: person });
            restore();
          },
        });
      }}
    >
      Raise letter
    </button>
  );
}

/** Confirms money in for one stage: the amount, when, from whom and the bank reference. */
function ConfirmReceipt({
  stage,
  name,
  person,
  onDone,
}: {
  stage: PaymentStageView;
  name: string;
  person: PersonId;
  onDone: () => void;
}) {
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
  // What this receipt does on site: in full it opens the stage; a part leaves it locked.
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

    const { record } = demo;
    pause.start({
      what: `${inr(value)} for ${name}, ${stage.instalmentLabel}${unlock?.opens && inFull ? `, opens stage ${unlock.n}` : ""}`,
      origin,
      commit: () => {
        const n = getDemoSnapshot().events.length + 1;
        record({
          kind: "receipt.recorded",
          receipt: {
            id: `r-live-${n}`,
            projectId: stage.projectId,
            n: stage.n,
            amount: value,
            source,
            reference: reference.trim(),
            on,
            by: person,
          },
          by: person,
        });
        onDone();
      },
    });
  };

  return (
    <form
      className="pay-panel mt-1 grid gap-4 rounded-xl border border-ink/10 bg-white/50 p-3 sm:p-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit(submitRef.current ?? event.currentTarget);
      }}
    >
      {/* items-start and a plain wrapper keep each field at its own height, so an error line
          under one field grows the row below its input instead of dropping the other inputs. */}
      <div className="grid items-start gap-4 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
        <div>
          <Field label="Amount with GST" error={errors.amount}>
            <input
              className={field}
              inputMode="numeric"
              autoComplete="off"
              value={amount}
              aria-invalid={errors.amount ? true : undefined}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
        </div>
        <div>
          <Field label="Received on" error={errors.on}>
            <input
              className={field}
              type="date"
              value={on}
              max={clockToday()}
              onChange={(event) => setOn(event.target.value)}
            />
          </Field>
        </div>
        <div>
          <Field label="UTR" error={errors.reference}>
            <input
              className={field}
              autoComplete="off"
              value={reference}
              aria-invalid={errors.reference ? true : undefined}
              onChange={(event) => setReference(event.target.value)}
            />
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
        <p className="glass-inner flex items-center gap-2.5 px-3 py-2.5 text-15 text-ink" aria-live="polite">
          <svg
            viewBox="0 0 20 20"
            className="size-5 shrink-0 text-kota"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            {unlock?.opens && inFull ? (
              <path d="M5.5 9h9v7.5h-9z M7.3 9V6.6a2.7 2.7 0 0 1 5.2-1" />
            ) : (
              <path d="M5.5 9h9v7.5h-9z M7.3 9V6.6a2.7 2.7 0 0 1 5.4 0V9" />
            )}
          </svg>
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
