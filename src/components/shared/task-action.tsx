/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type MouseEvent, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import { DropZone } from "@/components/register/drop-zone";
import { usePause } from "@/components/register/recording-pause";
import { sendBackTo, useDemo, useFirm } from "@/lib/demo-store";
import type { Firm, TaskView } from "@/lib/firm";
import type { PersonId } from "@/lib/firm-data";

// A work task answered where it is listed: whoever it is given to hands it in (with its file
// when the task asks for one: a drawing, a sheet, a PDF); whoever set it reads the files handed
// in, then accepts it or sends it back with a note. Each waits five seconds before it is
// recorded. Used in Today rows (`AttentionList` action), the Tasks pages and the Team page.

const OPEN = new Set<TaskView["status"]>(["planned", "in-progress", "revision"]);

/** What this person can do with a task now: hand it in, review it, or nothing. */
export function taskTurn(task: TaskView | undefined, person: PersonId): "hand-in" | "review" | null {
  if (!task || task.kind !== "work") return null;
  if (task.person === person && OPEN.has(task.status)) return "hand-in";
  if (task.assignedBy === person && task.status === "submitted") return "review";
  return null;
}

/** Whether a task's hand-in is a file (a drawing, a sheet, a PDF): Hand in then asks for it first. */
export function asksForFile(task: Pick<TaskView, "kind" | "deliverable">): boolean {
  return task.kind === "work" && /pdf|drawing|sheet|image/i.test(task.deliverable);
}

/** The hand-in with its file: choose it, then Hand in (the pause). The files go with the hand-in for the reviewer. */
export function HandInPanel({ task, person, onDone, className = "" }: { task: TaskView; person: PersonId; onDone: () => void; className?: string }) {
  const demo = useDemo();
  const pause = usePause();
  const [files, setFiles] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const slug = task.title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 3)
    .join("-");
  const images = /image/i.test(task.deliverable);
  return (
    <div className={`grid gap-3 ${className}`}>
      <DropZone
        label={task.deliverable}
        samples={images ? [`${slug}.pdf`, `${slug}-1.jpg`, `${slug}-2.jpg`] : [`${slug}.pdf`, `${slug}-source.dwg`]}
        accept={images ? "pdf-or-images" : "pdf"}
        multiple={images}
        chosen={files}
        onChoose={(next) => {
          setFiles(next);
          setError(false);
        }}
      />
      {error && (
        <p className="late-text text-15" role="alert">
          Choose the file
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary min-h-11 px-4 text-15"
          aria-disabled={pause.pending !== null ? true : undefined}
          onClick={(event) => {
            if (pause.pending !== null) return;
            if (files.length === 0) return setError(true);
            const { record } = demo;
            pause.start({
              what: `${task.title}, handed in`,
              origin: event.currentTarget,
              commit: () => {
                record({ kind: "task.submitted", taskId: task.id, note: files.join(", "), by: person });
                onDone();
              },
            });
          }}
        >
          Hand in
        </button>
        <button
          type="button"
          className="btn btn-glass min-h-11 px-4 text-15"
          onClick={() => {
            if (pause.pending !== null) pause.cancel();
            onDone();
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The files a hand-in sent, for the reviewer: "window-detail.pdf, window-detail-source.dwg". */
export function HandedFiles({ task, className = "" }: { task: TaskView; className?: string }) {
  if (task.files.length === 0) return null;
  return (
    <p className={`text-15 text-ink ${className}`}>
      <span className="font-semibold">{task.files.length === 1 ? "File" : "Files"}: </span>
      {task.files.join(", ")}
    </p>
  );
}

/** "Hand in": one press, then the pause; a task that asks for a file opens its hand-in under the row first. */
function HandInButton({ task, person }: { task: TaskView; person: PersonId }) {
  const demo = useDemo();
  const pause = usePause();
  const [open, setOpen] = useState(false);
  if (asksForFile(task))
    return (
      <>
        <button
          type="button"
          className="btn btn-glass btn-sm"
          aria-expanded={open}
          onClick={() => {
            if (open && pause.pending !== null) pause.cancel();
            setOpen(!open);
          }}
        >
          {open ? "Close" : "Hand in"}
        </button>
        {open && <HandInPanel task={task} person={person} onDone={() => setOpen(false)} className="col-span-2 basis-full px-2 pt-1 pb-2" />}
      </>
    );
  return (
    <button
      type="button"
      className="btn btn-glass btn-sm"
      aria-disabled={pause.pending !== null ? true : undefined}
      onClick={(event) => {
        if (pause.pending !== null) return;
        const { record } = demo;
        pause.start({
          what: `${task.title}, handed in`,
          origin: event.currentTarget,
          commit: () => record({ kind: "task.submitted", taskId: task.id, by: person }),
        });
      }}
    >
      Hand in
    </button>
  );
}

/**
 * "Review", opening a note and Accept / Send back under the row. Renders two grid items: the
 * button, and the panel spanning both columns while open.
 */
function ReviewToggle({ task, reviewer }: { task: TaskView; reviewer: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  // Sent back to whoever holds the house now (sendBackTo): the one who did it, unless they left it.
  const first = firm.person(sendBackTo(firm, task))?.first ?? task.personName.split(" ")[0];
  const busy = pause.pending !== null;

  const decide = (event: MouseEvent<HTMLButtonElement>, accept: boolean) => {
    if (busy) return;
    const words = note.trim();
    if (!accept && !words) {
      setError(true);
      return;
    }
    setError(false);
    const { reviewTask } = demo;
    pause.start({
      what: accept ? `${task.title}, accepted` : `${task.title}, sent back to ${first}`,
      origin: event.currentTarget,
      commit: () => {
        reviewTask(task.id, accept, words, reviewer);
        setNote("");
        setOpen(false);
      },
    });
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-glass btn-sm"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => {
          if (open && busy) pause.cancel();
          setOpen(!open);
        }}
      >
        {open ? "Close" : "Review"}
      </button>
      {open && (
        <div id={`${id}-panel`} className="col-span-2 grid basis-full gap-3 px-2 pt-1 pb-2">
          <HandedFiles task={task} />
          <label htmlFor={`${id}-note`} className="sr-only">
            Note for {first}
          </label>
          <input
            id={`${id}-note`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setError(false);
            }}
            placeholder="Note, to send back"
            className={field}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          {error && (
            <p id={`${id}-error`} className="late-text text-15" role="alert">
              Add a note
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-glass btn-sm" aria-disabled={busy ? true : undefined} onClick={(e) => decide(e, false)}>
              Send back
            </button>
            <button type="button" className="btn btn-glass btn-sm" aria-disabled={busy ? true : undefined} onClick={(e) => decide(e, true)}>
              Accept
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** The action for a Today row "task:<id>": Hand in or Review, or nothing. */
export function TaskRowAction({ itemId, person }: { itemId: string; person: PersonId }) {
  const firm = useFirm();
  const task = itemId.startsWith("task:") ? firm.tasks.find((t) => t.id === itemId.slice(5)) : undefined;
  const turn = taskTurn(task, person);
  if (!task || !turn) return null;
  return turn === "hand-in" ? <HandInButton task={task} person={person} /> : <ReviewToggle task={task} reviewer={person} />;
}

/** For an `AttentionList` action: a "task:<id>" row this person can answer gets its button. */
export function taskActionFor(firm: Firm, itemId: string, person: PersonId): ReactNode {
  if (!itemId.startsWith("task:")) return null;
  return taskTurn(firm.tasks.find((t) => t.id === itemId.slice(5)), person) ? <TaskRowAction itemId={itemId} person={person} /> : null;
}
