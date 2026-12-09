/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ApproveControl } from "@/components/craft/approve-control";
import { useOnHidden } from "@/components/craft/seal";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { formatStamp, inr } from "@/lib/format";

// The client's two decisions on revised pricing: the pricing itself (its Net cost; the
// contract value stays as signed), which becomes the next addendum to her agreement, then the
// payment schedule worked out on it. Each is one approve
// control: tap for two steps or hold, then the five-second pause, then the receipt. Instead of
// approving she can ask a question, which sends it back to the team with her note.

export function PricingDecision({ projectId, by = "meera" }: { projectId: ProjectId; by?: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const view = firm.revisedPricingFor(projectId);
  if (!view || !view.forClient || view.state === "returned") return null;
  const approved = view.state === "approved";

  return (
    <ApproveControl
      label={`Hold to approve ${inr(view.netCost.total)}`}
      confirmTitle={`Approve revised pricing for ${view.projectName}?`}
      confirmBody={`${inr(view.netCost.total)} with GST (net cost ${inr(view.netCost.amount)} before GST). It becomes ${view.addendum} to your agreement.`}
      what={`Your approval of revised pricing for ${view.projectName}`}
      approved={approved}
      note
      onApprove={(note?: string) => demo.approveRevisedPricing(projectId, { note }, by)}
      secondary={<AskQuestion projectId={projectId} by={by} />}
      receipt={
        view.approvedAt ? (
          <p className="text-15">
            Approved on {formatStamp(view.approvedAt)}. {view.addendum} to your agreement.
          </p>
        ) : null
      }
    />
  );
}

export function ScheduleDecision({ projectId, by = "meera" }: { projectId: ProjectId; by?: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const view = firm.revisedPricingFor(projectId);
  if (!view || view.scheduleState === null) return null;
  const approved = view.scheduleState === "approved";

  return (
    <ApproveControl
      label="Hold to approve the schedule"
      confirmTitle={`Approve the new payment schedule for ${view.projectName}?`}
      confirmBody={`Sign-up and ten instalments on the net cost, ${inr(view.netCost.amount)} before GST.`}
      what={`Your approval of the payment schedule for ${view.projectName}`}
      approved={approved}
      onApprove={() => demo.approveRevisedSchedule(projectId, by)}
      receipt={
        view.scheduleApprovedAt ? <p className="text-15">Schedule approved on {formatStamp(view.scheduleApprovedAt)}.</p> : null
      }
    />
  );
}

/**
 * "Ask a question": the button, then her question in place. It is required, so the team
 * knows what to answer. Sending waits in the pause like an approval, then the pricing goes
 * back to the team until they answer and send it again.
 */
function AskQuestion({ projectId, by = "meera" }: { projectId: ProjectId; by?: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  const fieldId = useId();
  const errorId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const what = "Your question on revised pricing";
  const sending = pause.pending !== null && pause.pending.what === what;

  useOnHidden(rootRef, () => setOpen(false));

  const openQuestion = () => {
    flushSync(() => setOpen(true));
    fieldRef.current?.focus({ preventScroll: true });
    fieldRef.current?.closest("[role=group]")?.scrollIntoView({ block: "nearest" });
  };

  const close = () => {
    if (sending) pause.cancel();
    flushSync(() => {
      setOpen(false);
      setError("");
    });
    buttonRef.current?.focus();
  };

  const send = () => {
    if (sending) return;
    const note = text.trim();
    if (note.length < 5) {
      setError("Write your question");
      fieldRef.current?.focus();
      return;
    }
    pause.start({
      verb: "Sending",
      what,
      origin: sendRef.current,
      commit: () => {
        flushSync(() => demo.returnRevisedPricing(projectId, "question", note, by));
        setText("");
        setOpen(false);
      },
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && !sending) {
      event.stopPropagation();
      close();
    }
  };

  return (
    <div ref={rootRef} className="contents">
      {!open && (
        <button ref={buttonRef} type="button" className="btn btn-glass" onClick={openQuestion}>
          Ask a question
        </button>
      )}
      {open && (
        <div
          role="group"
          data-asking=""
          aria-labelledby={fieldId}
          className="glass-inner enter-row w-full max-w-[36rem] scroll-my-3 p-4"
          onKeyDown={onKeyDown}
        >
          <label htmlFor={`${fieldId}-field`} id={fieldId} className="block text-15 font-semibold">
            Your question
          </label>
          <textarea
            ref={fieldRef}
            id={`${fieldId}-field`}
            rows={3}
            maxLength={600}
            required
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError("");
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="glass-field mt-2 block min-h-[5.5rem] w-full px-3 py-2 text-17 leading-snug text-ink"
          />
          {error && (
            <p id={errorId} className="late-text mt-2 text-15">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button ref={sendRef} type="button" className="btn btn-primary" aria-disabled={sending || undefined} onClick={send}>
              Send
            </button>
            <button type="button" className="btn btn-glass" onClick={close}>
              Go back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
