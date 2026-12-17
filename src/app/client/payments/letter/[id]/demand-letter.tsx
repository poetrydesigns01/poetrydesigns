/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeftIcon, DownloadIcon, LockIcon } from "@/components/payments/icons";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useDemo, useFirm, useStoreReady } from "@/lib/demo-store";
import { datePart, formatDate, formatStampShort, inr } from "@/lib/format";
import { siteLine } from "@/lib/workflow-plan";
import { instalmentTitle, PRICE_WORDS } from "@/lib/words";

// One instalment's demand letter, the only thing a client downloads: it prints as the letter
// alone (see .letter-sheet in globals.css). The instalment is named by the stage it opens, as on
// Payments, and the amount payable is with GST. Until the letter is raised the page says so.
// It is addressed to the owners' home loan bank when onboarding named it. The house is the one
// she is looking at; an instalment that is not on it (n below 0) is not found. The sign-up (n 0)
// has a letter only when the office raised one for the rest of it, after a part came in at
// booking. With part of an instalment already in, the letter says what was received and asks for
// what is left, the same two figures as Payments.

export function DemandLetter({ n }: { n: number }) {
  const demo = useDemo();
  const firm = useFirm();
  const house = useClientHouse();
  const ready = useStoreReady();
  const pause = usePause();
  const project = house.project;
  const stages = project ? firm.payments(project.id) : [];
  const stage = n >= 0 ? stages.find((s) => s.n === n) : undefined;
  const raised = !!stage?.letterNo && ["due", "client-paid", "paid"].includes(stage.state);

  const back = (
    <Link href="/client/payments" className="btn btn-glass min-h-11 gap-2">
      <ArrowLeftIcon />
      Payments
    </Link>
  );

  if (!ready) return null;
  if (!stage || !raised || !stage.letterNo) {
    return (
      <div className="mx-auto grid max-w-3xl gap-4 px-4 py-6 sm:px-6 lg:py-10">
        <div>{back}</div>
        <section className="glass grid justify-items-start gap-3 p-6 sm:p-8">
          <span className="inline-grid h-11 w-11 place-items-center rounded-full bg-white/60 text-ink-soft">
            <LockIcon />
          </span>
          <h1 className="display text-32 text-ink">{stage ? "Letter not raised yet" : "Letter not found"}</h1>
          {!stage && <p className="text-17 text-ink">There is no such instalment on your home. Your letters are on Payments.</p>}
          {stage && (
            <p className="flex flex-wrap items-center gap-2 text-15 text-ink-soft">
              {stage.instalmentLabel} · {stage.dueWeekLabel}
              <StatusChip tone={stage.tone}>{stage.clientStatus}</StatusChip>
            </p>
          )}
          {stage?.canRequestLetter && project && (
            <button
              type="button"
              className="btn btn-primary mt-2 min-h-11"
              aria-disabled={pause.pending !== null || undefined}
              onClick={(event) => {
                if (pause.pending !== null) return;
                // The house is taken as she presses: a house switch inside the pause leaves it here.
                const house = project.id;
                pause.start({
                  verb: "Sending",
                  what: `Request for a demand letter, ${stage.instalmentLabel}`,
                  origin: event.currentTarget,
                  commit: () => demo.requestDemandLetter(house, stage.n),
                });
              }}
            >
              Request demand letter
            </button>
          )}
        </section>
      </div>
    );
  }

  const issuedOn = stage.letterRaisedAt ? datePart(stage.letterRaisedAt) : null;
  const earlier = stages.filter((s) => s.n < n).reduce((total, s) => total + s.received, 0);
  // The Project Head signs every letter, whoever in the office raised it.
  const signatory = project?.team.head ? firm.person(project.team.head) : undefined;
  const owners = project?.clients.length ? project.clients.join(" and ") : "the owners";
  // Part of it is in and the rest is still to come: the letter asks for what is left.
  const part = !!stage.partWords && stage.state !== "paid";

  return (
    <div className="mx-auto grid max-w-3xl gap-4 px-4 py-6 sm:px-6 lg:py-10">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        {back}
        <div className="flex flex-wrap items-center gap-3">
          <StatusChip tone={stage.tone}>{stage.clientStatus}</StatusChip>
          <button type="button" className="btn btn-primary min-h-11 gap-2" onClick={() => window.print()}>
            <DownloadIcon />
            Download
          </button>
        </div>
      </div>

      <article className="letter-sheet glass-strong grid gap-6 p-6 text-15 text-ink sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/15 pb-5">
          <div>
            <p className="display text-32 leading-none">Poetry Designs</p>
            <p className="lettering mt-2 text-ink-soft">Demand letter</p>
          </div>
          <dl className="grid gap-0.5 sm:text-right">
            <dt className="sr-only">Letter no.</dt>
            <dd className="figure">{stage.letterNo}</dd>
            <dt className="sr-only">Date</dt>
            <dd className="text-ink-soft">{issuedOn ? formatDate(issuedOn) : ""}</dd>
          </dl>
        </header>

        <p>
          To the Branch Manager,
          <br />
          {project?.loanBank ? `${project.loanBank}, home loan bank of ${owners}` : `home loan bank of ${owners}`}
        </p>

        <div className="grid gap-1">
          <h1 className="text-22 font-semibold leading-snug">
            {instalmentTitle(stage.n)}
          </h1>
          <p className="text-ink-soft">
            {project?.name}
            {project ? `, ${siteLine(project)}` : ""}
          </p>
        </div>

        <dl className="grid">
          {stage.workDoneAt && <Line term="Work done" value={formatDate(stage.workDoneAt)} />}
          <Line term={`${stage.n === 0 ? "Sign-up" : "Instalment"} amount, ${PRICE_WORDS.beforeGst}`} value={inr(stage.amount)} money />
          <Line term="GST 18%" value={inr(stage.gst)} money />
          <Line term="Received earlier" value={inr(earlier)} money />
          {part && <Line term={`Received against this ${stage.n === 0 ? "sign-up" : "instalment"}, ${PRICE_WORDS.withGst}`} value={inr(stage.received)} money />}
          {/* On a phone the label stands over the amount, so neither breaks; beside it from 640 px. */}
          <div className="grid gap-x-6 gap-y-1 border-t border-ink/30 pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
            <dt className="font-semibold">Payable now, {PRICE_WORDS.withGst}</dt>
            <dd className="figure text-32">{inr(part ? stage.outstanding : stage.total)}</dd>

          </div>
        </dl>

        <p>
          Please pay Poetry Designs by bank transfer
          {stage.dueDate ? ` by ${formatDate(stage.dueDate)}` : ""}, quoting <span className="whitespace-nowrap">{stage.letterNo}</span>.
        </p>

        <footer className="grid gap-6 border-t border-ink/15 pt-5 sm:grid-cols-2">
          <div>
            {signatory && <p className="display text-22">{signatory.name}</p>}
            <p className="text-ink-soft">Project Head, Poetry Designs</p>
          </div>
          <div className="grid content-start gap-1 sm:text-right">
            {stage.clientPaidAt && <Proof label="Payment made" at={stage.clientPaidAt} extra={stage.clientRef} />}
            {stage.receivedAt && <Proof label="Received" at={stage.receivedAt} />}
          </div>
        </footer>
      </article>
    </div>
  );
}

function Line({ term, value, money }: { term: string; value: ReactNode; money?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 border-t border-ink/10 py-2.5">
      <dt className="text-ink-soft">{term}</dt>
      <dd className={money ? "figure text-right" : "text-right"}>{value}</dd>
    </div>
  );
}

function Proof({ label, at, extra }: { label: string; at: string; extra?: string }) {
  return (
    <p className="text-13 text-ink-soft">
      <span className="font-semibold text-ink">{label}</span> · {formatStampShort(at)}
      {extra ? ` · ${extra}` : ""}
    </p>
  );
}
