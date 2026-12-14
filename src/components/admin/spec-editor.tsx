/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { ICON_ACTION, LineEditor, LineRow, SectionRow, type LineValues } from "@/components/specs/edit-lines";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { FirmEvent, PersonId } from "@/lib/firm-data";
import { formatStampShort, inr } from "@/lib/format";
import { findLine, SPEC_SHEETS, tierLabel, type SpecId, type SpecLine, type SpecSheet } from "@/lib/spec-sheets";
import { Count, Icon, Panel, ROW_ACTION } from "./glass-kit";

// The master spec sheets the business team sells from. The admin picks one of the five,
// sets its rate, changes any line (the item, its spec, and whether it is included, a
// chargeable extra or NT), adds or removes a line, or puts a changed line back to the
// sheet. Each save waits in the pause and is recorded. New clients only: a signed project
// keeps the sheet it signed on.

type SpecEvent = Extract<FirmEvent, { kind: "spec.rate-set" | "spec.line-edited" | "spec.line-added" | "spec.line-removed" }>;

const SPEC_KINDS = new Set<string>(["spec.rate-set", "spec.line-edited", "spec.line-added", "spec.line-removed"]);

function isSpecEvent(e: FirmEvent): e is SpecEvent {
  return SPEC_KINDS.has(e.kind);
}


export function SpecsTab({ initialSpec }: { initialSpec?: SpecId }) {
  const demo = useDemo();
  const firm = useFirm();
  const [chosen, setChosen] = useState<SpecId>(initialSpec ?? "cb6");
  const sheet = firm.spec(chosen);
  const events = demo.events.filter(isSpecEvent).filter((e) => e.specId === chosen);
  const lastRate = events.findLast((e) => e.kind === "spec.rate-set");

  // The spec is chosen in the editor's own header, so the page keeps one row of tabs.
  const option = (s: SpecSheet) => (
    <option key={s.id} value={s.id}>
      {inr(s.rate)} · {s.name}
    </option>
  );
  const chooser = (
    <label className="block min-w-0">
      <span className="sr-only">Spec</span>
      <select
        className={`${field} w-auto min-w-44 max-w-full cursor-pointer font-semibold`}
        value={chosen}
        onChange={(e) => setChosen(e.target.value as SpecId)}
      >
        <optgroup label="Main">{firm.specs.filter((s) => s.id !== "farmhouse").map(option)}</optgroup>
        <optgroup label="Farmhouse">{firm.specs.filter((s) => s.id === "farmhouse").map(option)}</optgroup>
      </select>
    </label>
  );

  return (
    <div className="grid gap-5">
      {/* Keyed by the spec and its last rate change, so a saved rate starts a fresh draft. */}
      <RateEditor key={`${chosen}-${lastRate?.id ?? "seed"}`} sheet={sheet} last={lastRate} chooser={chooser} />
      <LinesPanel key={chosen} sheet={sheet} events={events} />
    </div>
  );
}

/** "Shalini, 2 Dec, 10:30 am". */
function useStamp() {
  const firm = useFirm();
  return (e: { by: PersonId; at: string }) => `${firm.person(e.by)?.first ?? e.by}, ${formatStampShort(e.at)}`;
}

// ---- The rate ----

function RateEditor({ sheet, last, chooser }: { sheet: SpecSheet; last?: SpecEvent; chooser: ReactNode }) {
  const demo = useDemo();
  const pause = usePause();
  const stamp = useStamp();
  const ids = useId();
  const [rate, setRate] = useState(sheet.rate);
  const [error, setError] = useState("");
  const saveRef = useRef<HTMLButtonElement>(null);
  const received = SPEC_SHEETS[sheet.id].rate;

  const save = (to: number, origin: HTMLElement | null, reason?: string) => {
    if (pause.pending !== null) return;
    if (!(to > 0)) return setError("Write the rate.");
    if (to === sheet.rate) return setError("Nothing changed yet.");
    setError("");
    pause.start({
      what: `${sheet.code} rate, ${inr(to)} per sq ft`,
      origin,
      commit: () => {
        demo.setSpecRate(sheet.id, to, reason, demo.actor("admin"));
      },
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(rate, saveRef.current);
  };

  return (
    <form onSubmit={submit} className="glass-strong grid gap-5 p-4 sm:p-5" aria-label={`${sheet.code} rate`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {chooser}
        <span className="flex flex-wrap gap-1.5">
          <span className="glass-chip figure">{sheet.code}</span>
          <StatusChip tone="locked">New clients only</StatusChip>
          {last && <StatusChip tone="done">{stamp(last)}</StatusChip>}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${ids}-rate`} className="block text-15 font-semibold">
            Rate per sq ft, before GST
          </label>
          <span className="relative mt-1.5 block">
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-17 text-ink-soft">
              ₹
            </span>
            {/* Grouped as the firm writes rupees, 2,300; only digits are kept. */}
            <input
              id={`${ids}-rate`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className={`${field} figure pl-7`}
              value={rate.toLocaleString("en-IN")}
              onChange={(e) => {
                setError("");
                setRate(Number(e.target.value.replace(/\D/g, "").slice(0, 6)) || 0);
              }}
            />
          </span>
        </div>
        <div>
          <p className="text-15 font-semibold">Tier</p>
          <p className="mt-1.5 flex min-h-12 items-center text-17">
            <span className="figure">{tierLabel(rate || sheet.rate)}</span>
            <span className="ml-2 text-15 text-ink-soft">{sheet.name}</span>
          </p>
        </div>
      </div>

      <div className="grid gap-2">
        {error && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            ref={saveRef}
            type="submit"
            className="btn btn-primary min-h-12 w-full sm:w-auto"
            aria-disabled={rate === sheet.rate || pause.pending !== null ? true : undefined}
          >
            Save rate
          </button>
          {sheet.rate !== received && (
            <button
              type="button"
              className="btn btn-glass min-h-12 w-full sm:w-auto"
              onClick={(e) => save(received, e.currentTarget, "Back to the sheet")}
            >
              Back to {inr(received)}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

// ---- The lines ----

function LinesPanel({ sheet, events }: { sheet: SpecSheet; events: SpecEvent[] }) {
  const [opened, setOpened] = useState<string[]>([]);
  // The open form: a line's id, or "add:<section>".
  const [editing, setEditing] = useState<string | null>(null);
  const toggle = (id: string) => setOpened((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const received = SPEC_SHEETS[sheet.id];
  const stamp = useStamp();

  const lineEvent = (lineId: string) =>
    events.findLast((e) => (e.kind === "spec.line-edited" && e.lineId === lineId) || (e.kind === "spec.line-added" && e.line.id === lineId));
  // Lines taken off: each under the section it was in.
  const removed = events
    .filter((e): e is Extract<SpecEvent, { kind: "spec.line-removed" }> => e.kind === "spec.line-removed")
    .filter((e) => !findLine(sheet, e.lineId))
    .map((e) => ({
      event: e,
      sectionId:
        findLine(received, e.lineId)?.section.id ??
        events.find((a): a is Extract<SpecEvent, { kind: "spec.line-added" }> => a.kind === "spec.line-added" && a.line.id === e.lineId)
          ?.sectionId,
    }));

  const stateOf = (line: SpecLine) => {
    const original = findLine(received, line.id)?.line;
    if (!original) return { kind: "added" as const };
    const changed = original.particular !== line.particular || original.spec !== line.spec || original.status !== line.status;
    return changed ? { kind: "changed" as const, original } : { kind: "same" as const };
  };

  const total = sheet.sections.reduce((n, s) => n + s.lines.length, 0);
  const changedCount =
    sheet.sections.reduce((n, s) => n + s.lines.filter((l) => stateOf(l).kind !== "same").length, 0) +
    removed.filter((r) => findLine(received, r.event.lineId)).length;

  return (
    <Panel
      title="Lines"
      strong
      aside={
        <span className="flex flex-wrap items-center gap-1.5">
          {changedCount > 0 && <span className="glass-chip chip-progress">{changedCount} changed</span>}
          <Count n={total} />
        </span>
      }
    >
      <ul className="grid">
        {sheet.sections.map((section) => {
          const gone = removed.filter((r) => r.sectionId === section.id);
          const changed =
            section.lines.filter((l) => stateOf(l).kind !== "same").length +
            gone.filter((r) => findLine(received, r.event.lineId)).length;
          return (
            <SectionRow
              key={section.id}
              no={section.no}
              title={section.title}
              count={section.lines.length}
              changed={changed}
              open={opened.includes(section.id)}
              onToggle={() => toggle(section.id)}
            >
              {section.lines.map((line) => {
                const state = stateOf(line);
                const e = state.kind === "same" ? undefined : lineEvent(line.id);
                return (
                  <MasterLine
                    key={line.id}
                    sheet={sheet}
                    line={line}
                    original={state.kind === "changed" ? state.original : undefined}
                    added={state.kind === "added"}
                    note={e ? `${stamp(e)}${e.reason ? `. ${e.reason}` : ""}` : undefined}
                    open={editing === line.id}
                    onOpen={(open) => setEditing(open ? line.id : null)}
                  />
                );
              })}
              {gone.map(({ event }) => (
                <li key={event.id} className="glass-row grid gap-0.5 px-2 py-2 opacity-70">
                  <p className="flex flex-wrap items-center gap-2 text-15 text-ink-soft">
                    <s>{event.particular}</s>
                    <StatusChip tone="locked">Removed</StatusChip>
                  </p>
                  <p className="text-13 text-ink-soft">
                    {stamp(event)}. {event.reason}
                  </p>
                </li>
              ))}
              <AddLine
                sheet={sheet}
                sectionId={section.id}
                sectionTitle={section.title}
                open={editing === `add:${section.id}`}
                onOpen={(open) => setEditing(open ? `add:${section.id}` : null)}
              />
            </SectionRow>
          );
        })}
      </ul>
    </Panel>
  );
}

/** One master line: as it reads, and its form when open (save, back to the sheet, remove). */
function MasterLine({
  sheet,
  line,
  original,
  added,
  note,
  open,
  onOpen,
}: {
  sheet: SpecSheet;
  line: SpecLine;
  /** The line as received, when it was changed. */
  original?: SpecLine;
  added: boolean;
  note?: string;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const save = (v: LineValues): string => {
    if (pause.pending !== null) return "";
    const particular = v.particular.trim();
    const spec = v.spec.trim();
    if (!particular) return "Write the item.";
    if (particular === line.particular && spec === line.spec && v.status === line.status) return "Nothing changed yet.";
    pause.start({
      what: `${particular} on ${sheet.code}`,
      commit: () => {
        demo.editSpecLine(sheet.id, line.id, { particular, spec, status: v.status }, v.reason, demo.actor("admin"));
        onOpen(false);
      },
    });
    return "";
  };

  const backToSheet = () => {
    if (pause.pending !== null || !original) return;
    pause.start({
      what: `${original.particular} back to the sheet on ${sheet.code}`,
      commit: () => {
        demo.editSpecLine(
          sheet.id,
          line.id,
          { particular: original.particular, spec: original.spec, status: original.status },
          "Back to the sheet",
          demo.actor("admin"),
        );
        onOpen(false);
      },
    });
  };

  const remove = () => {
    if (pause.pending !== null) return;
    const why = reason.trim();
    if (!why) return setError("Write why it is removed. It is kept in the log.");
    setError("");
    pause.start({
      what: `Remove ${line.particular} from ${sheet.code}`,
      commit: () => {
        demo.removeSpecLine(sheet.id, line.id, why, demo.actor("admin"));
        onOpen(false);
      },
    });
  };

  const close = () => {
    setRemoving(false);
    setReason("");
    setError("");
    onOpen(false);
  };

  return (
    <LineRow
      particular={line.particular}
      spec={line.spec}
      status={line.status}
      changed={added || !!original}
      changedWords={added ? "Added" : "Changed"}
      standard={original}
      note={note}
      actions={
        <button
          type="button"
          className={open ? ROW_ACTION : ICON_ACTION}
          aria-expanded={open}
          aria-label={open ? `Close ${line.particular}` : `Change ${line.particular}`}
          onClick={() => (open ? close() : onOpen(true))}
        >
          {open ? "Close" : <Icon name="pencil" />}
        </button>
      }
      editor={
        !open ? null : removing ? (
          <div role="group" aria-label={`Remove ${line.particular}`} className="glass-inner grid gap-3 p-3 sm:p-4">
            <p className="text-15 font-semibold">Remove {line.particular}?</p>
            <label htmlFor={`${ids}-why`} className="text-15 font-semibold">
              Reason
            </label>
            <input
              id={`${ids}-why`}
              className={field}
              autoComplete="off"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError("");
              }}
            />
            {error && (
              <p className="text-15 font-semibold text-brick" role="alert">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-glass min-h-11 px-4 text-15 text-brick" onClick={remove}>
                Remove
              </button>
              <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => setRemoving(false)}>
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <LineEditor
            label={`Change ${line.particular}`}
            initial={{ particular: line.particular, spec: line.spec, status: line.status, reason: "" }}
            withItem
            primary
            saveWords="Save line"
            onSave={save}
            onCancel={close}
          >
            {original && (
              <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={backToSheet}>
                Back to the sheet
              </button>
            )}
            <button type="button" className={`${ROW_ACTION} hover:text-brick`} onClick={() => setRemoving(true)}>
              Remove
            </button>
          </LineEditor>
        )
      }
    />
  );
}

/** The last row of a section: "Add a line", then its form. */
function AddLine({
  sheet,
  sectionId,
  sectionTitle,
  open,
  onOpen,
}: {
  sheet: SpecSheet;
  sectionId: string;
  sectionTitle: string;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const demo = useDemo();
  const pause = usePause();

  const save = (v: LineValues): string => {
    if (pause.pending !== null) return "";
    const particular = v.particular.trim();
    if (!particular) return "Write the item.";
    pause.start({
      what: `Add ${particular} to ${sheet.code}`,
      commit: () => {
        demo.addSpecLine(sheet.id, sectionId, { particular, spec: v.spec.trim(), status: v.status }, v.reason, demo.actor("admin"));
        onOpen(false);
      },
    });
    return "";
  };

  return (
    <li className="px-2 pt-2">
      {open ? (
        <LineEditor
          label={`New line in ${sectionTitle}`}
          initial={{ particular: "", spec: "", status: "included", reason: "" }}
          withItem
          primary
          saveWords="Add line"
          onSave={save}
          onCancel={() => onOpen(false)}
        />
      ) : (
        <button type="button" className={ROW_ACTION} onClick={() => onOpen(true)}>
          <Icon name="plus" />
          Add a line
        </button>
      )}
    </li>
  );
}
