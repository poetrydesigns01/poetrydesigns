/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Chip } from "@/components/register/chips";
import { ProjectPicture } from "@/components/shared/project-tile";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import { DELEGATE_PROBLEM_WORDS, type DelegateChoice, type DelegateOption, type Line } from "@/lib/hierarchy";
import type { ProjectCard } from "@/lib/projects-home";

// "Assign" on a project's card: who of the line is on the project now, ticked, and the rest of
// the line to pick from. The head of a line sees his own line; the admin sees all four. One
// press of "Assign" hands the choice back to the page, which records it after the pause. The
// rules are the firm's (firm.delegateChoices, firm.checkDelegation); nothing is decided here.

/** One line's list as it should stand afterwards: what demo.delegateProject takes. */
export type AssignPick = { line: Line; people: PersonId[] };

type Picked = Partial<Record<Line, PersonId[]>>;

/** What a tap on a person does to a line's list: one contact, one Project Head, any number of the rest. */
function tap(choice: DelegateChoice, option: DelegateOption, now: PersonId[]): PersonId[] {
  const id = option.personId;
  if (choice.mode === "one") return [id];
  if (option.slot === "head") {
    const heads = choice.options.filter((o) => o.slot === "head").map((o) => o.personId);
    return [...now.filter((x) => !heads.includes(x)), id];
  }
  return now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
}

function Group({
  label,
  options,
  picked,
  onTap,
}: {
  label: string;
  options: DelegateOption[];
  picked: PersonId[];
  onTap: (option: DelegateOption) => void;
}) {
  const id = useId();
  if (options.length === 0) return null;
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2">
      <p id={id} className="lettering text-ink-soft">
        {label}
      </p>
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        {options.map((option) => (
          <Chip key={option.personId} pressed={picked.includes(option.personId)} onClick={() => onTap(option)} detail={option.projectsWords}>
            {option.name}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function AssignForm({
  card,
  choices,
  person,
  onClose,
  onSubmit,
}: {
  card: ProjectCard;
  choices: DelegateChoice[];
  person: PersonId;
  onClose: () => void;
  onSubmit: (picks: AssignPick[]) => void;
}) {
  const firm = useFirm();
  const titleId = useId();
  const [picked, setPicked] = useState<Picked>(() => Object.fromEntries(choices.map((c) => [c.line, c.current])));

  const listOf = (choice: DelegateChoice) => picked[choice.line] ?? choice.current;
  const checks = choices.map((choice) => ({ choice, problem: firm.checkDelegation(card.projectId, listOf(choice), person, choice.line) }));
  // "same" is no change on that line, not a fault: it is simply left out of what is recorded.
  const changed = checks.filter((x) => x.problem !== "same");
  const fault = changed.find((x) => x.problem !== null)?.problem ?? null;
  const ready = changed.length > 0 && !fault;

  return (
    <form
      className="flex max-h-[calc(100dvh-1.5rem-2px)] flex-col gap-4 p-4 sm:p-5"
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSubmit(changed.map(({ choice }) => ({ line: choice.line, people: listOf(choice) })));
      }}
    >
      <header className="grid shrink-0 grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3">
        <ProjectPicture project={card.project} thumbnail={card.picture} />
        <p className="grid min-w-0 gap-0.5">
          <span id={titleId} className="truncate text-17 font-semibold text-ink">
            Assign {card.title}
          </span>
          <span className="truncate text-13 text-ink-soft">{card.stageWords}</span>
        </p>
      </header>

      {/* The admin's four lines are taller than a phone: only the lists scroll, so the project
          above and the two buttons below stay where they are. */}
      <div className="-mx-1 grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain px-1 py-0.5">
        {choices.map((choice) => {
          const now = listOf(choice);
          const onTap = (option: DelegateOption) => setPicked((p) => ({ ...p, [choice.line]: tap(choice, option, p[choice.line] ?? choice.current) }));
          if (choice.mode !== "head-and-many") {
            return <Group key={choice.line} label={choice.title} options={choice.options} picked={now} onTap={onTap} />;
          }
          return (
            <div key={choice.line} className="grid gap-4">
              <Group label="Project Head" options={choice.options.filter((o) => o.slot === "head")} picked={now} onTap={onTap} />
              <Group label={choice.title} options={choice.options.filter((o) => o.slot !== "head")} picked={now} onTap={onTap} />
            </div>
          );
        })}
      </div>

      {/* Under the admin's long sheet a hairline says the lists run on beneath the buttons. */}
      <div className={`grid shrink-0 grid-cols-2 gap-2${choices.length > 1 ? " border-t border-ink/10 pt-3" : ""}`}>
        {/* What stops it, in words. Always here (it takes no room while empty), so it is announced. */}
        <p role="status" aria-live="polite" className="col-span-2 text-13">
          {fault && <span className="late-text">{DELEGATE_PROBLEM_WORDS[fault]}</span>}
        </p>
        <button type="button" className="btn btn-glass min-h-12" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary min-h-12" aria-disabled={ready ? undefined : true}>
          Assign
        </button>
      </div>
    </form>
  );
}

/**
 * The one Assign sheet of the Projects page, opened for a card. It is a modal dialog, so it
 * sits over every card whatever glass they are made of, keeps the focus inside, and closes on
 * Escape or a tap outside. Closed, it holds nothing.
 */
export function AssignDialog({
  card,
  person,
  onClose,
  onSubmit,
}: {
  /** The card being assigned, or null when the sheet is closed. */
  card: ProjectCard | null;
  /** Who assigns: the head of a line, or the admin. */
  person: PersonId;
  onClose: () => void;
  onSubmit: (card: ProjectCard, picks: AssignPick[]) => void;
}) {
  const firm = useFirm();
  const demo = useDemo();
  const ref = useRef<HTMLDialogElement>(null);
  const open = card !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The lines this tab may assign on this project: the head's own, or each of the four for the admin.
  const choices = card ? firm.delegateChoices(person, card.projectId).filter((c) => demo.mayDelegate(card.projectId, person, c.line)) : [];

  return (
    <dialog
      ref={ref}
      className="glass-pop m-auto max-h-[calc(100dvh-1.5rem)] w-[min(27rem,calc(100vw-1.5rem))] max-w-none overflow-hidden p-0 text-ink backdrop:bg-rosewood/45"
      onClose={onClose}
      onClick={(event) => {
        // The form fills the sheet, so a click that lands on the dialog itself is on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {card && <AssignForm key={card.projectId} card={card} choices={choices} person={person} onClose={onClose} onSubmit={(picks) => onSubmit(card, picks)} />}
    </dialog>
  );
}
