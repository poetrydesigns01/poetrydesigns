/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useOnHidden, usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useDemo, useFirm } from "@/lib/demo-store";
import type { ClientRequestView } from "@/lib/fees";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatShortDate, inr } from "@/lib/format";
import type { Tone } from "@/lib/portal";
import { CLIENT_STAGES_HREF, requestAnchor } from "@/lib/project-routes";
import { REQUEST_TYPE_WORDS, type StageKey } from "@/lib/stage-requests";
import { WORKFLOW_TEMPLATE } from "@/lib/workflow-template";
import { SiteChangeAsk, useClientChanges } from "@/components/site-changes/client-changes";
import { h } from "./hours-meter";

// The client's own requests for architect time: more advisory hours or a change. She asks for
// a change inside the stage it is about, on her stage list (/client/timeline); other pages link
// there. Each goes to the Project Head; once the head approves, the cost is worked out at once
// (hours x the firm's rate, plus GST) and comes back here for her yes or no. Then finance
// invoices it. Only the client asks: a staff login looking at her pages is not offered it.

/** The house a client page is about: the one given, else the one she is looking at ("" for none). */
function useHouseId(projectId?: ProjectId): ProjectId {
  const house = useClientHouse();
  return projectId ?? house.projectId ?? "";
}

/** "Vikram Desai, Project Head", for the house given or the one she is looking at. */
export function useHeadWords(projectId?: ProjectId): string {
  const firm = useFirm();
  const id = useHouseId(projectId);
  const head = id ? firm.project(id)?.team.head : undefined;
  const name = head ? (firm.person(head)?.name ?? "your Project Head") : "your Project Head";
  return head ? `${name}, Project Head` : name;
}

/** Where a request stands, in her words. */
export function clientStatus(r: ClientRequestView, name: (id: string) => string): { words: string; tone: Tone; line?: string } {
  if (r.escalation?.open) return { words: `With ${name(r.escalation.to)}`, tone: "waiting" };
  switch (r.status) {
    case "with-head":
      return { words: "Sent", tone: "waiting", line: `Sent to ${name(r.head)}, Project Head` };
    case "fee-with-client":
      return { words: "Cost to approve", tone: "waiting" };
    case "declined":
      return { words: "Declined", tone: "locked", line: r.declineReason };
    case "fee-declined":
      return { words: "Cost declined", tone: "locked", line: `With ${name(r.head)}` };
    // What she will pay, and when, in the row itself (F68): not only "Invoice to come".
    case "to-bill":
      return { words: "Approved", tone: "progress", line: r.fee ? `${inr(r.fee.total)} with GST, to pay once the invoice comes` : "Invoice to come" };
    case "billed":
      return { words: "Invoiced", tone: "progress", line: r.fee ? `${inr(r.fee.total)} with GST to pay · ${r.fee.invoiceNo ?? "Invoice sent"}` : undefined };
    case "paid":
      return { words: "Paid", tone: "done", line: r.type === "hours" && r.fee ? `+${h(r.fee.hours)} added` : undefined };
    case "waived":
      return { words: "No charge", tone: "done", line: r.type === "hours" && r.fee ? `+${h(r.fee.hours)} added` : undefined };
    default:
      return { words: r.statusWords, tone: r.tone };
  }
}

/** The cost the head's approval generated, with her two answers. */
function FeeDecision({ request }: { request: ClientRequestView }) {
  const demo = useDemo();
  const pause = usePause();
  const approveRef = useRef<HTMLButtonElement>(null);
  const fee = request.fee;
  if (!fee) return null;
  const busy = pause.pending !== null;
  const approveWhat = `Your approval of ${inr(fee.total)}`;
  const declineWhat = `Your answer on ${request.title.toLowerCase()}`;
  return (
    <div className="glass-inner grid gap-3 p-3">
      <dl className="grid grid-cols-3 gap-2">
        <div className="grid gap-0.5">
          <dt className="lettering text-ink-soft">{h(fee.hours)}</dt>
          <dd className="figure text-15">{inr(fee.amount)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="lettering text-ink-soft">GST</dt>
          <dd className="figure text-15">{inr(fee.gst)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="lettering text-ink-soft">Total with GST</dt>
          <dd className="figure text-22">{inr(fee.total)}</dd>
        </div>
      </dl>
      {request.headNote && <p className="text-13 text-ink-soft">{request.headNote}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          ref={approveRef}
          type="button"
          className="btn btn-primary"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (busy) return;
            pause.start({ what: approveWhat, origin: approveRef.current, commit: () => void demo.approveFee(request.id) });
          }}
        >
          Approve {inr(fee.total)}
        </button>
        <button
          type="button"
          className="btn btn-glass"
          aria-disabled={busy || undefined}
          onClick={(event) => {
            if (busy) return;
            pause.start({ what: declineWhat, origin: event.currentTarget, commit: () => void demo.declineFee(request.id) });
          }}
        >
          Decline
        </button>
      </div>
    </div>
  );
}

/** Whether this tab may ask for something on her behalf: the client herself (or the guide, with nobody signed in). */
export function useAsksAsClient(): boolean {
  const { session } = useDemo();
  return !session || session.role === "client";
}

export function RequestRows({
  requests,
  label,
  showStage = false,
  focusId = null,
}: {
  requests: ClientRequestView[];
  label: string;
  /** Lists across stages name each request's stage. */
  showStage?: boolean;
  /** The request a link named: ringed. */
  focusId?: string | null;
}) {
  const firm = useFirm();
  const name = (id: string) => firm.person(id as PersonId)?.name ?? id;
  if (requests.length === 0) return null;
  return (
    <ul className="grid gap-1" aria-label={label}>
      {requests.map((r) => {
        const s = clientStatus(r, name);
        return (
          <li
            key={r.id}
            id={requestAnchor(r.id)}
            className={`glass-row grid scroll-mt-24 gap-2 px-3 py-3 ${focusId === r.id ? "ring-2 ring-laterite/60" : ""}`}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <span className="grid min-w-0 gap-0.5">
                <span className="text-15 font-semibold text-ink">{r.title}</span>
                <span className="text-13 text-ink-soft">
                  {[REQUEST_TYPE_WORDS[r.type], showStage ? r.stageShort || r.stageName : null, formatShortDate(r.raisedAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <StatusChip tone={s.tone}>{s.words}</StatusChip>
            </div>
            {s.line && <p className="text-13 text-ink-soft">{s.line}</p>}
            {r.status === "fee-with-client" && !r.escalation?.open && <FeeDecision request={r} />}
          </li>
        );
      })}
    </ul>
  );
}


/**
 * Elsewhere on her pages: a change is asked inside its stage, so this goes to her stage list,
 * opened at the stage in hand.
 */
export function AskForChangeLink({ projectId: given }: { projectId?: ProjectId }) {
  const firm = useFirm();
  const demo = useDemo();
  const asClient = useAsksAsClient();
  const projectId = useHouseId(given);
  if (!asClient || !projectId || !firm.canRaiseRequest(projectId, demo.actor())) return null;
  return (
    <Link href={CLIENT_STAGES_HREF.stage(firm.requestStageNow(projectId))} className="btn btn-glass">
      Ask for a change
    </Link>
  );
}

/**
 * "Request change" inside one stage. On a construction stage of a house being built it is a
 * change on site (what, where, an optional photo: components/site-changes), which holds the
 * stage until it is settled; on a design stage it stays a request for architect time to the
 * Project Head. Shown only on a stage that takes requests, to the client.
 */
export function StageChangeAsk({
  projectId: given,
  stage,
  stageName,
}: {
  projectId?: ProjectId;
  stage: StageKey;
  /** "First floor roof slab": names the stage on the form and in the pause. */
  stageName: string;
}) {
  const firm = useFirm();
  const projectId = useHouseId(given);
  const n = WORKFLOW_TEMPLATE.stages.find((s) => s.id === stage)?.milestone ?? null;
  if (n !== null && firm.project(projectId)?.phase === "building") return <SiteStageAsk projectId={projectId} n={n} stageName={stageName} />;
  return <DesignChangeAsk projectId={projectId} stage={stage} stageName={stageName} />;
}

/** A change on site at construction stage n, when her tab may raise one there. */
function SiteStageAsk({ projectId, n, stageName }: { projectId: ProjectId; n: number; stageName: string }) {
  const site = useClientChanges(projectId);
  if (!site.mayRaise(n)) return null;
  return <SiteChangeAsk projectId={projectId} n={n} stageName={stageName} me={site.me} />;
}

/** "Request change" on a design stage: what, and a line more if she wants; it goes to the Project Head through the pause. */
function DesignChangeAsk({
  projectId,
  stage,
  stageName,
}: {
  projectId: ProjectId;
  stage: StageKey;
  stageName: string;
}) {
  const demo = useDemo();
  const pause = usePause();
  const id = useId();
  const openRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const what = `Your change in ${stageName}`;
  const sending = pause.pending?.what === what;

  // A half-made request does not wait on a screen she has left.
  useOnHidden(() => {
    if (!sending) setOpen(false);
  });

  const close = () => {
    if (sending) pause.cancel();
    flushSync(() => {
      setOpen(false);
      setError("");
    });
    openRef.current?.focus();
  };

  // Once sent, the request shows in the stage's list above, with who has it.
  if (!open) {
    return (
      <div>
        <button
          ref={openRef}
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          onClick={() => {
            flushSync(() => setOpen(true));
            fieldRef.current?.focus();
          }}
        >
          Request change
        </button>
      </div>
    );
  }

  return (
    <form
      role="group"
      aria-labelledby={`${id}-title`}
      className="glass-inner enter-row grid w-full max-w-xl gap-3 p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (sending) return;
        if (title.trim().length < 2) {
          setError("Say what to change");
          fieldRef.current?.focus();
          return;
        }
        const t = title;
        const n = note;
        pause.start({
          what,
          origin: sendRef.current,
          commit: () => {
            const raised = demo.raiseChangeRequest(projectId, stage, { type: "design-change", title: t, note: n });
            if (!raised) {
              setError("This stage is closed for changes");
              return;
            }
            setTitle("");
            setNote("");
            setOpen(false);
          },
        });
      }}
    >
      <p id={`${id}-title`} className="text-15 font-semibold">
        Change in {stageName}
      </p>
      <label className="grid gap-1.5" htmlFor={`${id}-what`}>
        <span className="text-13 text-ink-soft">What</span>
        <input
          ref={fieldRef}
          id={`${id}-what`}
          value={title}
          maxLength={120}
          autoComplete="off"
          onChange={(e) => {
            setTitle(e.target.value);
            setError("");
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="glass-field min-h-12 w-full px-3 text-17 text-ink"
        />
      </label>
      <label className="grid gap-1.5" htmlFor={`${id}-note`}>
        <span className="text-13 text-ink-soft">Details</span>
        <textarea
          id={`${id}-note`}
          rows={2}
          value={note}
          maxLength={600}
          onChange={(e) => setNote(e.target.value)}
          className="glass-field w-full px-3 py-2 text-17 leading-snug text-ink"
        />
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="late-text text-15">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button ref={sendRef} type="submit" className="btn btn-primary" aria-disabled={sending || undefined}>
          Send to Project Head
        </button>
        <button type="button" className="btn btn-glass" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
