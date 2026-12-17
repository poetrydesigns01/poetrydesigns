/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { StatusChip } from "@/components/register/status-chip";
import { useHash } from "@/components/site-changes/change-bits";
import { beforePortal, BEFORE_PORTAL_WORDS } from "@/lib/clean-start";
import { formatShortDate, formatStampShort, inr } from "@/lib/format";
import { instalmentsPaid } from "@/lib/money";
import type { PaymentStageView } from "@/lib/portal";
import { instalmentOf } from "@/lib/workflow-template";
import { mondayOf } from "@/lib/workflow-plan";
import { planDate } from "./dates";
import { CheckIcon, ClockIcon, LetterIcon, LockIcon } from "./icons";

// The client's payments as Poetry's workflow has them: the sign-up, then instalments 1 to
// 10, each with the stage it opens (plain words), its due date, the amount with GST, the
// demand letter slot and the payment slot. Received instalments fold into one line that
// opens on tap, so the list starts at what is still to come. An instalment stays locked
// until the one before it is received, and the stage it opens cannot start until it is.
// From 1024 px every field is a column; below, the date sits under the name and the two
// slots in one row under that, letter first, so rows line up. On a house brought in while being
// built, an instalment received before it joined the portal says "Before the portal".

const ROW =
  "grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 " +
  "md:grid-cols-[2.25rem_minmax(0,1fr)_7.5rem_8.5rem_10rem] lg:grid-cols-[2.25rem_minmax(0,1fr)_9.5rem_7.5rem_8.5rem_9.5rem]";

/**
 * The date the client reads for an instalment: the letter's due date once a letter is raised
 * (the same date the summary shows), else the week it falls due, as the summary and the Timeline
 * say it ("Week of 14 Dec"): one date per instalment on every screen.
 */
function dueWords(stage: PaymentStageView): string {
  return stage.dueDate ? `by ${planDate(stage.dueDate)}` : `Week of ${planDate(mondayOf(stage.expectedDueDate))}`;
}

export function StageTable({
  stages,
  portalFrom,
  onMarkPaid,
  onRequestLetter,
}: {
  stages: PaymentStageView[];
  /** The day the house joined the portal (a house brought in while being built). */
  portalFrom?: string;
  onMarkPaid: (stage: PaymentStageView, ref: string) => void;
  onRequestLetter: (stage: PaymentStageView) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  // Home's "I have paid" links here as "#pay-<n>": that instalment's form opens at once, with its
  // reference field, so the button she tapped is the form she meant (F49). Once she opens or
  // closes a row herself, the address no longer decides.
  const hash = useHash();
  const [seenHash, setSeenHash] = useState("");
  const askedN = hash !== seenHash ? Number(/^pay-(\d+)$/.exec(hash)?.[1] ?? Number.NaN) : Number.NaN;
  const asked = stages.find((s) => s.n === askedN && s.canMarkPaid)?.n ?? null;
  const shown = asked ?? open;
  useEffect(() => {
    if (asked !== null) document.getElementById(`pay-${asked}`)?.scrollIntoView({ block: "center" });
  }, [asked]);
  const [showPaid, setShowPaid] = useState(false);
  const paidId = useId();
  // The first stage due takes the screen's one primary button.
  const firstDue = stages.find((s) => s.canMarkPaid)?.n ?? null;
  // Only the first locked stage says what it waits for; the rest show the chip alone.
  const firstLocked = stages.find((s) => s.locked)?.n ?? null;
  const paid = stages.filter((s) => s.state === "paid");
  const toCome = stages.filter((s) => s.state !== "paid");
  const received = paid.reduce((sum, s) => sum + s.received, 0);
  const row = (stage: PaymentStageView) => (
    <StageRow
      key={stage.n}
      stage={stage}
      primary={stage.n === firstDue}
      firstLocked={stage.n === firstLocked}
      open={shown === stage.n}
      onToggle={() => {
        setOpen(shown === stage.n ? null : stage.n);
        setSeenHash(hash);
      }}
      onClose={() => {
        setOpen(null);
        setSeenHash(hash);
      }}
      onMarkPaid={onMarkPaid}
      onRequestLetter={onRequestLetter}
      earlier={stage.state === "paid" && !!portalFrom && (!stage.receivedAt || beforePortal({ portalFrom }, stage.receivedAt))}
    />
  );

  return (
    <section id="stage" className="glass-strong scroll-mt-24 p-2 sm:p-3" aria-labelledby="stages-heading">
      <h2 id="stages-heading" className="sr-only">
        Instalments
      </h2>
      <div className={`${ROW} hidden py-2 md:grid`} aria-hidden="true">
        <span />
        <span className="lettering text-ink-soft">Instalment</span>
        <span className="lettering hidden text-ink-soft lg:block">Due</span>
        <span className="lettering text-right text-ink-soft md:pr-4">With GST</span>
        <span className="lettering text-ink-soft">Demand letter</span>
        <span className="lettering text-ink-soft">Payment</span>
      </div>
      {paid.length > 0 && (
        <div className="pb-1">
          <button
            type="button"
            aria-expanded={showPaid}
            aria-controls={paidId}
            onClick={() => setShowPaid((v) => !v)}
            className={`glass-row w-full cursor-pointer text-left ${ROW}`}
          >
            <span className="pay-disc text-15 font-semibold" data-tone="done" aria-hidden="true">
              <CheckIcon />
            </span>
            <span className="text-15 font-semibold text-ink">{instalmentsPaid(stages).words}</span>
            <span className="hidden lg:block" aria-hidden="true" />
            <span className="figure flex items-center justify-end gap-2 text-15 text-ink md:pr-4">
              {inr(received)}
              <span className="md:hidden">
                <Chevron open={showPaid} />
              </span>
            </span>
            <span className="hidden justify-end md:col-span-2 md:flex">
              <Chevron open={showPaid} />
            </span>
          </button>
          {showPaid && (
            <ol id={paidId} className="mt-1 rounded-xl bg-white/30">
              {paid.map(row)}
            </ol>
          )}
        </div>
      )}
      <ol>{toCome.map(row)}</ol>
    </section>
  );
}

function StageRow({
  stage,
  primary,
  firstLocked,
  open,
  onToggle,
  onClose,
  onMarkPaid,
  onRequestLetter,
  earlier,
}: {
  stage: PaymentStageView;
  primary: boolean;
  firstLocked: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMarkPaid: (stage: PaymentStageView, ref: string) => void;
  onRequestLetter: (stage: PaymentStageView) => void;
  /** Received before the house joined the portal. */
  earlier: boolean;
}) {
  const rowRef = useRef<HTMLLIElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const refId = useId();
  const [reference, setReference] = useState("");
  const discTone = stage.state === "paid" ? "done" : stage.locked ? "locked" : "open";
  const percent = instalmentOf(stage.n)?.percent;

  /** After a write the button that held focus is gone: focus stays on the row. */
  const keepFocus = () => window.setTimeout(() => rowRef.current?.focus(), 0);

  return (
    <li
      ref={rowRef}
      id={`pay-${stage.n}`}
      tabIndex={-1}
      data-row-id={`pay:${stage.projectId}:${stage.n}`}
      className={`glass-row scroll-mt-24 outline-none focus-visible:ring-2 focus-visible:ring-laterite ${ROW}`}
    >
      <span className="pay-disc text-15 font-semibold" data-tone={discTone} aria-hidden="true">
        {stage.state === "paid" ? <CheckIcon /> : stage.locked ? <LockIcon className="text-ink-soft" /> : stage.n === 0 ? "S" : stage.n}
      </span>

      <span className="grid min-w-0">
        <span className={`text-15 font-semibold break-words ${stage.locked ? "text-ink-soft" : "text-ink"}`}>
          {stage.instalmentLabel}
          {percent !== undefined && <span className="figure font-normal text-ink-soft"> · {percent}%</span>}
        </span>
        <span className="line-clamp-2 text-13 text-ink-soft sm:line-clamp-1">
          {stage.unlocks ? (
            <>
              <span className="sr-only">Opens </span>
              {stage.name}
            </>
          ) : (
            "Advance"
          )}
        </span>
        {/* Part of it is in: what was received and what is left, as every other screen says it. */}
        {stage.partWords && <span className="figure text-13 text-ink">{stage.partWords}</span>}
        <span className="figure text-13 text-ink-soft lg:hidden">{dueWords(stage)}</span>
      </span>

      <span className="figure hidden whitespace-nowrap text-15 text-ink lg:block">{dueWords(stage)}</span>

      <span className={`figure text-right text-15 md:pr-4 ${stage.locked ? "text-ink-soft" : "text-ink"}`}>{inr(stage.total)}</span>

      {stage.locked ? (
        <span className="col-span-3 flex items-center gap-2 text-13 text-ink-soft min-[480px]:max-md:pl-12 md:col-span-2">
          <StatusChip tone="locked">Locked</StatusChip>
          <span className={firstLocked ? undefined : "sr-only"}>
            After {stage.blockedBy === 0 ? "sign-up" : `instalment ${stage.blockedBy}`}
          </span>
        </span>
      ) : (
        <span className="col-span-3 flex flex-wrap items-center gap-x-2 gap-y-2 min-[480px]:max-md:pl-12 md:contents">
          <span className="reg-action flex min-w-30 items-center md:min-w-0">
            <LetterSlot
              stage={stage}
              onRequest={() => {
                onRequestLetter(stage);
                keepFocus();
              }}
            />
          </span>
          <span className="reg-action flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <PaymentSlot stage={stage} primary={primary && !open} open={open} triggerRef={triggerRef} onToggle={onToggle} earlier={earlier} />
          </span>
        </span>
      )}

      {open && stage.canMarkPaid && (
        <form
          className="pay-panel col-span-3 grid gap-3 rounded-xl border border-ink/10 bg-white/50 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end md:col-span-5 md:ml-12 lg:col-span-6"
          onSubmit={(event) => {
            event.preventDefault();
            onMarkPaid(stage, reference);
            setReference("");
            onClose();
            keepFocus();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              onClose();
              triggerRef.current?.focus();
            }
          }}
        >
          <label htmlFor={refId} className="grid gap-1">
            <span className="text-13 font-semibold text-ink">
              Reference <span className="font-normal text-ink-soft">(optional)</span>
            </span>
            <input
              id={refId}
              className="glass-field min-h-11 w-full px-3 text-17 text-ink placeholder:text-ink-soft"
              placeholder="UTR or cheque no."
              autoComplete="off"
              autoFocus
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-primary min-h-11">
            Confirm {inr(stage.outstanding)} paid
          </button>
          <button
            type="button"
            className="btn btn-glass min-h-11"
            onClick={() => {
              onClose();
              triggerRef.current?.focus();
            }}
          >
            Cancel
          </button>
        </form>
      )}
    </li>
  );
}

function LetterSlot({ stage, onRequest }: { stage: PaymentStageView; onRequest: () => void }) {
  if (stage.letterNo && (stage.state === "due" || stage.state === "client-paid" || stage.state === "paid")) {
    return (
      <Link
        href={`/client/payments/letter/${stage.n}`}
        className="group inline-flex min-h-11 items-center rounded-full"
        aria-label={`Demand letter raised, ${stage.instalmentLabel}. View letter`}
      >
        <span className="glass-chip chip-done gap-1.5 transition-transform group-hover:-translate-y-px">
          Letter raised
          <LetterIcon />
        </span>
      </Link>
    );
  }
  if (stage.canRequestLetter) {
    return (
      <button type="button" className="btn btn-glass min-h-11 text-15" onClick={onRequest}>
        Request letter
      </button>
    );
  }
  if (stage.state === "work-done") {
    return (
      <span className="inline-grid justify-items-start gap-1">
        <StatusChip tone="waiting">{stage.status}</StatusChip>
        {stage.letterRequestedAt && <span className="px-1 text-13 text-ink-soft">{formatStampShort(stage.letterRequestedAt)}</span>}
      </span>
    );
  }
  if (stage.state === "in-progress") return <StatusChip tone="progress">{stage.status}</StatusChip>;
  if (stage.state === "open") return <StatusChip tone="locked">{stage.status}</StatusChip>;
  // Money is in against it but no letter was raised yet (a booking token): the office sends one.
  if (stage.state === "due" && !stage.hasLetter) return <StatusChip tone="waiting">{stage.clientStatus}</StatusChip>;
  return (
    <span className="text-15 text-ink-soft max-md:invisible">
      <span aria-hidden="true">–</span>
      <span className="sr-only">No letter</span>
    </span>
  );
}

function PaymentSlot({
  stage,
  primary,
  open,
  triggerRef,
  onToggle,
  earlier,
}: {
  stage: PaymentStageView;
  primary: boolean;
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
  earlier: boolean;
}) {
  if (stage.state === "paid") {
    return (
      <StatusChip tone="done">
        Received
        {earlier ? (
          <span className="font-normal"> · {BEFORE_PORTAL_WORDS}</span>
        ) : (
          stage.receivedAt && <span className="font-normal"> · {formatShortDate(stage.receivedAt)}</span>
        )}
      </StatusChip>
    );
  }
  if (stage.state === "client-paid") {
    return (
      <span className="inline-grid justify-items-start gap-1">
        <StatusChip tone="waiting">Payment made</StatusChip>
        {stage.clientPaidAt && (
          <span className="inline-flex items-center gap-1 px-1 text-13 text-ink-soft">
            <ClockIcon />
            {formatStampShort(stage.clientPaidAt)}
          </span>
        )}
      </span>
    );
  }
  if (stage.canMarkPaid) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          className={`btn min-h-11 whitespace-nowrap text-15 ${primary ? "btn-primary" : "btn-glass"}`}
          aria-expanded={open}
          onClick={onToggle}
        >
          I have paid
        </button>
        {stage.overdueDays > 0 && <span className="late-text text-13">{stage.status}</span>}
      </>
    );
  }
  return <span className="text-13 text-ink-soft">After letter</span>;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
