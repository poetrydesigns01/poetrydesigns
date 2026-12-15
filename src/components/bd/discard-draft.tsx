/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { DraftView } from "@/lib/firm";
import { projectOfDraft } from "@/lib/firm";
import { useActor } from "./prospect-bits";

// "Discard this draft" (F51): a new client started by mistake, or one not going ahead, leaves
// Onboarding before the workspace opens. A reason is asked for and kept in the record. Not
// offered on a lead's sign-up (its money is recorded) or on a sample draft with a house waiting.

export function DiscardDraft({ draft }: { draft: DraftView }) {
  const firm = useFirm();
  const demo = useDemo();
  const actor = useActor();
  const pause = usePause();
  const router = useRouter();
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const role = firm.person(actor)?.role;
  const may =
    !draft.opened &&
    !draft.fromProspect &&
    !draft.projectId &&
    !projectOfDraft(draft.id) &&
    (role === "admin" || (role === "bd" && (draft.by === actor || firm.isBusinessHead(actor))));
  if (!may) return null;
  // A sign-up recorded in step 3 is money in: the draft stays (F51).
  if ((draft.step3?.signUp?.amount ?? 0) > 0)
    return <p className="text-15 text-ink-soft">A sign-up is recorded on this draft, so it cannot be discarded.</p>;

  if (!asking)
    return (
      <button type="button" className="btn btn-quiet min-h-11 justify-self-start px-3 text-15" onClick={() => setAsking(true)}>
        Discard this draft
      </button>
    );

  return (
    <form
      className="glass-inner grid gap-3 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (pause.pending !== null) return;
        if (!reason.trim()) {
          setError("Write why. It is kept in the record.");
          return;
        }
        setError("");
        pause.start({
          what: "Draft discarded",
          origin: event.currentTarget.querySelector<HTMLButtonElement>("button[type=submit]"),
          commit: () => {
            if (demo.discardDraft(draft.id, reason, actor)) router.push("/staff/bd/onboard");
            else setError("Could not discard it. It may have opened, or come from a lead's sign-up.");
          },
        });
      }}
    >
      <label htmlFor={id} className="text-15 font-semibold text-ink">
        Why discard it?
      </label>
      <input id={id} type="text" autoComplete="off" className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending !== null ? true : undefined}>
          Discard
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={() => setAsking(false)}>
          Keep it
        </button>
      </div>
    </form>
  );
}
