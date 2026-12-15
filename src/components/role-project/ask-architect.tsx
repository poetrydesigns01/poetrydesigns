/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type FormEvent } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { INSTRUCTION_PROBLEM_WORDS, INSTRUCTION_TEXT_MAX } from "@/lib/instructions";
import { Icon } from "@/components/site/site-kit";

// "Ask the architect" on a stage (audit F41): the site's question that is not about one drawing
// ("please visit, the column clashes with the neighbour's wall"). It goes to the house's Project
// Head (the Head Architect when there is none), who answers it on this stage; the answer comes
// back to the asker as a row on Today. One button, one line of words, then the pause bar.

export function AskArchitect({ projectId, n, by }: { projectId: ProjectId; n: number; by: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const busy = pause.pending !== null;
  if (!firm.canAskArchitect(projectId, by)) return null;
  const to = firm.questionRecipients(projectId).map((id) => firm.person(id)?.first ?? id)[0] ?? "the architect";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const words = text.trim();
    if (!words) return setError(INSTRUCTION_PROBLEM_WORDS.text);
    setError("");
    const { askArchitect } = demo;
    pause.start({
      verb: "Sending",
      what: `Question to ${to}, stage ${n}`,
      origin: (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null,
      commit: () => {
        const r = askArchitect(projectId, n, words, by);
        if (!r.ok) return setError(INSTRUCTION_PROBLEM_WORDS[r.reason]);
        setText("");
        setOpen(false);
      },
    });
  };

  if (!open)
    return (
      <button type="button" className="btn btn-glass min-h-12 gap-2 justify-self-start" onClick={() => setOpen(true)}>
        <Icon name="pencil" className="size-4.5" />
        Ask the architect
      </button>
    );

  return (
    <form className="glass grid gap-2 p-3" onSubmit={submit} noValidate>
      <label htmlFor={`${ids}-q`} className="text-15 font-semibold text-ink">
        Your question to {to}
      </label>
      <textarea
        id={`${ids}-q`}
        value={text}
        rows={2}
        maxLength={INSTRUCTION_TEXT_MAX}
        onChange={(event) => {
          setText(event.target.value);
          setError("");
        }}
        placeholder="Please visit: the column clashes with the neighbour's wall"
        className={field}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${ids}-error` : undefined}
      />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn btn-glass min-h-12"
          onClick={() => {
            if (busy) pause.cancel();
            setOpen(false);
            setError("");
          }}
        >
          Cancel
        </button>
        <button type="submit" className="btn btn-primary min-h-12 gap-2" aria-disabled={busy ? true : undefined}>
          <Icon name="send" className="size-4.5" />
          Send
        </button>
      </div>
      {error && (
        <p id={`${ids}-error`} role="alert" className="late-text text-15 font-semibold">
          {error}
        </p>
      )}
    </form>
  );
}
