/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { StatusChip } from "@/components/register/status-chip";
import { ICON_ACTION, SectionRow } from "@/components/specs/edit-lines";
import { GFC_TAG, GFC_WORDS, GfcChip, isSettingOut } from "@/components/drawings/drawing-forms";
import { useDemo, useFirm } from "@/lib/demo-store";
import {
  DISCIPLINES,
  DRAWING_CATEGORIES,
  DRAWING_STAGES,
  MAX_TIMELINE_DAYS,
  MIN_TIMELINE_DAYS,
  PLOT_BAND_IDS,
  PLOT_BANDS,
  POETRY_DRAWING_SCHEDULE,
  dayWords,
  defaultBandDays,
  drawingStage,
  itemFromRow,
  sheetOf,
  stageLabel,
  validTimelineDays,
  workName,
  type BandDays,
  type DrawingDiscipline,
  type DrawingTemplate,
  type DrawingTemplateItem,
  type PlotBandId,
} from "@/lib/drawing-schedule";
import type { CategoryId, FirmEvent, PersonId } from "@/lib/firm-data";
import { templateOf } from "@/lib/firm-data";
import { formatStampShort } from "@/lib/format";
import { Count, Icon, Panel } from "./glass-kit";

// Each project type's drawing list, by construction stage: the drawings the architects issue
// to site, generated as the architect's drawing tasks when BD opens a project of that type.
// Every list starts as Poetry's stage-wise schedule. Each drawing has a timeline in days for
// each plot-size band (the project's plot area picks the band). The admin picks a project
// type, changes a drawing (name, stage, discipline, when to issue, days per band, site
// warning days), adds or removes one, or sets the list's site warning days. Each save waits
// in the pause and is recorded. Projects already opened keep the list they were opened with.
// The setting-out drawing (S.No 8, or a sheet titled setting out) carries the GFC/GA chip.

type TemplateEvent = Extract<
  FirmEvent,
  {
    kind:
      | "drawing-template.added"
      | "drawing-template.edited"
      | "drawing-template.removed"
      | "drawing-template.moved"
      | "drawing-template.lead-set"
      | "drawing-template.days-set";
  }
>;

function isTemplateEvent(e: FirmEvent): e is TemplateEvent {
  return e.kind.startsWith("drawing-template.");
}


/** A drawing group named by when it is needed: "Before stage 6 · TF block work" (lib stageLabel). */
function groupName(no: number): string {
  return stageLabel(no);
}

/** A quiet row button: words, a 44 px target. */
const ROW_ACTION =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-15 text-ink-soft hover:bg-white/60 hover:text-ink aria-expanded:bg-white/60 aria-expanded:text-ink";

/** Poetry's sheet as each project type's list started (its starting days included), by item id. */
const SHEETS = new Map<CategoryId, Map<string, DrawingTemplateItem>>(
  DRAWING_CATEGORIES.map((c) => [c, new Map(POETRY_DRAWING_SCHEDULE.map((row) => [itemFromRow(row, c).id, itemFromRow(row, c)]))]),
);

function sheetItem(category: CategoryId, itemId: string): DrawingTemplateItem | undefined {
  return SHEETS.get(category)?.get(itemId);
}

function changedFromSheet(category: CategoryId, item: DrawingTemplateItem): "added" | "changed" | null {
  const was = sheetItem(category, item.id);
  if (!was) return "added";
  const same =
    was.title === item.title &&
    was.stage === item.stage &&
    was.discipline === item.discipline &&
    was.when === item.when &&
    was.before === item.before &&
    was.leadDays === item.leadDays &&
    PLOT_BAND_IDS.every((b) => was.days[b] === item.days[b]);
  return same ? null : "changed";
}

type DayTexts = Record<PlotBandId, string>;

function dayTexts(days: BandDays): DayTexts {
  const out = {} as DayTexts;
  for (const b of PLOT_BAND_IDS) out[b] = String(days[b]);
  return out;
}

/** Every band's days from the form, or null when one is not a whole number from 1 to 120. */
function daysFrom(texts: DayTexts): BandDays | null {
  const out = {} as BandDays;
  for (const b of PLOT_BAND_IDS) {
    const t = texts[b].trim();
    const n = /^\d{1,3}$/.test(t) ? Number(t) : Number.NaN;
    if (!validTimelineDays(n)) return null;
    out[b] = n;
  }
  return out;
}

const DAYS_ERROR = `Write whole days for each plot size, ${MIN_TIMELINE_DAYS} to ${MAX_TIMELINE_DAYS}.`;

/** Whole days 0 to 120 from a text box; "" is null (use the list's). NaN when not a number. */
function leadFrom(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  return /^\d{1,3}$/.test(t) ? Number(t) : Number.NaN;
}

export function DrawingsTab({ initialCategory }: { initialCategory?: CategoryId }) {
  const demo = useDemo();
  const firm = useFirm();
  const [category, setCategory] = useState<CategoryId>(initialCategory ?? "city-villa");
  const list = firm.drawingTemplate(category);
  const events = demo.events.filter(isTemplateEvent).filter((e) => e.category === category);
  const opened = firm.projects.filter((p) => p.category === category && p.phase !== "draft").length;

  return (
    <div className="grid gap-5">
      <ListHeader
        key={`${category}-${list.leadDays}`}
        list={list}
        category={category}
        onCategory={setCategory}
        opened={opened}
        last={events.at(-1)}
      />
      <StagesPanel key={category} list={list} events={events} />
    </div>
  );
}

/** "Shalini, 2 Dec, 10:30 am". */
function useStamp() {
  const firm = useFirm();
  return (e: { by: PersonId; at: string }) => `${firm.person(e.by)?.first ?? e.by}, ${formatStampShort(e.at)}`;
}

// ---- The project type and its lead days ----

function ListHeader({
  list,
  category,
  onCategory,
  opened,
  last,
}: {
  list: DrawingTemplate;
  category: CategoryId;
  onCategory: (c: CategoryId) => void;
  opened: number;
  last?: TemplateEvent;
}) {
  const demo = useDemo();
  const pause = usePause();
  const stamp = useStamp();
  const ids = useId();
  const [lead, setLead] = useState(String(list.leadDays));
  const [error, setError] = useState("");
  const saveRef = useRef<HTMLButtonElement>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const days = leadFrom(lead);
    if (days === null || Number.isNaN(days) || days > 120) return setError("Write whole days, 0 to 120.");
    if (days === list.leadDays) return setError("Nothing changed yet.");
    setError("");
    pause.start({
      what: `${templateOf(category).name} drawings, site warning ${dayWords(days)} ahead`,
      origin: saveRef.current,
      commit: () => {
        demo.setDrawingLeadDays(category, null, days, demo.actor("admin"));
      },
    });
  };

  return (
    <form onSubmit={submit} className="glass-strong grid gap-4 p-4 sm:p-5" aria-label="Project type">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <label className="block min-w-0">
          <span className="sr-only">Project type</span>
          <select
            className={`${field} w-auto min-w-44 max-w-full cursor-pointer font-semibold`}
            value={category}
            onChange={(e) => onCategory(e.target.value as CategoryId)}
          >
            {DRAWING_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {templateOf(c).name}
              </option>
            ))}
          </select>
        </label>
        <span className="flex flex-wrap gap-1.5">
          <span className="glass-chip">{list.items.length} drawings</span>
          <StatusChip tone="locked">New projects only</StatusChip>
          {last && <StatusChip tone="done">{stamp(last)}</StatusChip>}
        </span>
      </div>

      <p className="text-15 text-ink-soft">
        New {templateOf(category).name.toLowerCase()} projects get these as their architects&rsquo; drawing tasks, with the days for their plot
        size in sq ft. Changes reach projects opened after them{opened > 0 ? `; the ${opened} open now keep theirs.` : "."}
      </p>

      <div className="grid gap-2 sm:max-w-sm">
        <label htmlFor={`${ids}-lead`} className="text-15 font-semibold">
          Site warning, days before the work
        </label>
        <div className="flex flex-wrap gap-3">
          <input
            id={`${ids}-lead`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={`${field} figure max-w-28`}
            value={lead}
            onChange={(e) => {
              setError("");
              setLead(e.target.value.replace(/\D/g, "").slice(0, 3));
            }}
          />
          <button
            ref={saveRef}
            type="submit"
            className="btn btn-glass min-h-12 px-5"
            aria-disabled={leadFrom(lead) === list.leadDays || pause.pending !== null ? true : undefined}
          >
            Save
          </button>
        </div>
        {error && (
          <p className="text-15 font-semibold text-brick" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}

// ---- The list by stage ----

function StagesPanel({ list, events }: { list: DrawingTemplate; events: TemplateEvent[] }) {
  const category = list.category;
  const changedOf = (item: DrawingTemplateItem) => changedFromSheet(category, item);
  const [opened, setOpened] = useState<number[]>([]);
  // The open form: a drawing's id, or "add:<stage>".
  const [editing, setEditing] = useState<string | null>(null);
  const stamp = useStamp();
  const toggle = (no: number) => setOpened((o) => (o.includes(no) ? o.filter((x) => x !== no) : [...o, no]));

  const lastOf = (itemId: string) =>
    events.findLast(
      (e) =>
        (e.kind === "drawing-template.edited" && e.itemId === itemId) ||
        (e.kind === "drawing-template.lead-set" && e.itemId === itemId) ||
        (e.kind === "drawing-template.days-set" && e.itemId === itemId) ||
        (e.kind === "drawing-template.added" && e.item.id === itemId),
    );
  // The latest reason given for a drawing's change (a site warning change carries none).
  const reasonOf = (itemId: string) =>
    events.findLast(
      (e): e is Extract<TemplateEvent, { kind: "drawing-template.edited" | "drawing-template.added" | "drawing-template.days-set" }> =>
        ((e.kind === "drawing-template.edited" && e.itemId === itemId) ||
          (e.kind === "drawing-template.days-set" && e.itemId === itemId) ||
          (e.kind === "drawing-template.added" && e.item.id === itemId)) &&
        !!e.reason,
    )?.reason;
  // Drawings taken off, each under the stage it was in.
  const removed = events
    .filter((e): e is Extract<TemplateEvent, { kind: "drawing-template.removed" }> => e.kind === "drawing-template.removed")
    .filter((e) => !list.items.some((i) => i.id === e.itemId))
    .map((e) => {
      const added = events.find((a): a is Extract<TemplateEvent, { kind: "drawing-template.added" }> => a.kind === "drawing-template.added" && a.item.id === e.itemId);
      const lastStage = events
        .slice(0, events.indexOf(e))
        .findLast(
          (x): x is Extract<TemplateEvent, { kind: "drawing-template.edited" }> =>
            x.kind === "drawing-template.edited" && x.itemId === e.itemId && x.patch.stage !== undefined,
        )?.patch.stage;
      return { event: e, stage: lastStage ?? sheetItem(category, e.itemId)?.stage ?? added?.item.stage ?? 1 };
    });
  const fromSheet = (itemId: string) => sheetItem(category, itemId) !== undefined;
  const changed = list.items.filter((i) => changedOf(i)).length + removed.filter((r) => fromSheet(r.event.itemId)).length;

  return (
    <Panel
      title="By when needed"
      strong
      aside={
        <span className="flex flex-wrap items-center gap-1.5">
          {changed > 0 && <span className="glass-chip chip-progress">{changed} changed</span>}
          <Count n={list.items.length} />
        </span>
      }
    >
      <ul className="grid">
        {DRAWING_STAGES.map((stage) => {
          const items = list.items.filter((i) => i.stage === stage.no);
          const gone = removed.filter((r) => r.stage === stage.no);
          return (
            <SectionRow
              key={stage.no}
              no=""
              title={groupName(stage.no)}
              count={items.length}
              changed={items.filter((i) => changedOf(i)).length + gone.filter((r) => fromSheet(r.event.itemId)).length}
              open={opened.includes(stage.no)}
              onToggle={() => toggle(stage.no)}
            >
              {items.map((item) => {
                const state = changedOf(item);
                const e = state ? lastOf(item.id) : undefined;
                const why = state ? reasonOf(item.id) : undefined;
                return (
                  <DrawingLine
                    key={item.id}
                    list={list}
                    item={item}
                    state={state}
                    note={e ? `${stamp(e)}${why ? `. ${why}` : ""}` : undefined}
                    open={editing === item.id}
                    onOpen={(open) => setEditing(open ? item.id : null)}
                  />
                );
              })}
              {gone.map(({ event }) => (
                <li key={event.id} className="glass-row grid gap-0.5 px-2 py-2 opacity-70">
                  <p className="flex flex-wrap items-center gap-2 text-15 text-ink-soft">
                    <s>{event.title}</s>
                    <StatusChip tone="locked">Removed</StatusChip>
                  </p>
                  <p className="text-13 text-ink-soft">
                    {stamp(event)}. {event.reason}
                  </p>
                </li>
              ))}
              <AddDrawing
                list={list}
                stage={stage.no}
                open={editing === `add:${stage.no}`}
                onOpen={(open) => setEditing(open ? `add:${stage.no}` : null)}
              />
            </SectionRow>
          );
        })}
      </ul>
    </Panel>
  );
}

type Values = { title: string; stage: number; discipline: DrawingDiscipline; when: string; days: DayTexts; lead: string; reason: string };

/** A drawing's days for each plot size, read only: two across on a phone, four on wider screens. */
function BandDaysList({ days, label }: { days: BandDays; label: string }) {
  return (
    <dl aria-label={label} className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 sm:grid-cols-4">
      {PLOT_BANDS.map((b) => (
        <div key={b.id} className="min-w-0">
          <dt className="truncate text-13 text-ink-soft">{b.short}</dt>
          <dd className="figure text-15 text-ink">{dayWords(days[b.id])}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The fields of one drawing: name, stage, discipline, when to issue, days per plot size, site warning days and a reason. */
function DrawingForm({
  label,
  initial,
  listLead,
  saveWords,
  onSave,
  onCancel,
  children,
}: {
  label: string;
  initial: Values;
  listLead: number;
  saveWords: string;
  onSave: (v: Values) => string;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const ids = useId();
  const [v, setV] = useState(initial);
  const [error, setError] = useState("");
  const set = (patch: Partial<Values>) => {
    setError("");
    setV((x) => {
      // A new discipline brings its starting days while the days are still the old discipline's.
      if (patch.discipline && patch.discipline !== x.discipline && !patch.days) {
        const was = dayTexts(defaultBandDays(x.discipline));
        if (PLOT_BAND_IDS.every((b) => x.days[b] === was[b])) return { ...x, ...patch, days: dayTexts(defaultBandDays(patch.discipline)) };
      }
      return { ...x, ...patch };
    });
  };
  return (
    <div role="group" aria-label={label} className="glass-inner grid gap-3 p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 sm:col-span-2">
          <span className="text-15 font-semibold">Drawing</span>
          <input aria-label="Drawing" className={field} autoComplete="off" value={v.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">Needed</span>
          <select aria-label="Needed" className={`${field} cursor-pointer`} value={v.stage} onChange={(e) => set({ stage: Number(e.target.value) })}>
            {DRAWING_STAGES.map((s) => (
              <option key={s.no} value={s.no}>
                {groupName(s.no)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">Discipline</span>
          <select
            aria-label="Discipline"
            className={`${field} cursor-pointer`}
            value={v.discipline}
            onChange={(e) => set({ discipline: e.target.value as DrawingDiscipline })}
          >
            {DISCIPLINES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="grid gap-1.5 sm:col-span-2">
          <legend className="pb-1.5 text-15 font-semibold">Days, by plot size in sq ft</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PLOT_BANDS.map((b) => (
              <label key={b.id} className="grid min-w-0 gap-1">
                <span className="truncate text-13 text-ink-soft">{b.short}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`Days, ${b.label}`}
                  className={`${field} figure`}
                  value={v.days[b.id]}
                  onChange={(e) => set({ days: { ...v.days, [b.id]: e.target.value.replace(/\D/g, "").slice(0, 3) } })}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1.5">
          <span className="text-15 font-semibold">When to issue</span>
          <input aria-label="When to issue" className={field} autoComplete="off" value={v.when} onChange={(e) => set({ when: e.target.value })} />
        </label>
        <div className="grid gap-1.5">
          <label htmlFor={`${ids}-lead`} className="text-15 font-semibold">
            Site warning, days
          </label>
          <input
            id={`${ids}-lead`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={`${listLead}, the list's`}
            className={`${field} figure`}
            value={v.lead}
            onChange={(e) => set({ lead: e.target.value.replace(/\D/g, "").slice(0, 3) })}
          />
        </div>
        <label className="grid gap-1.5 sm:col-span-2">
          <span className="text-15 font-semibold">
            Reason <span className="font-normal text-ink-soft">(optional)</span>
          </span>
          <input aria-label="Reason, optional" className={field} autoComplete="off" value={v.reason} onChange={(e) => set({ reason: e.target.value })} />
        </label>
      </div>
      <p className="text-13 text-ink-soft">Needed before {workName(drawingStage(v.stage).before)}</p>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary min-h-11 px-4 text-15" onClick={() => setError(onSave(v))}>
          {saveWords}
        </button>
        <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={onCancel}>
          Cancel
        </button>
        {children}
      </div>
    </div>
  );
}

/** One drawing on the list: as it reads, and its form when open (save, remove). */
function DrawingLine({
  list,
  item,
  state,
  note,
  open,
  onOpen,
}: {
  list: DrawingTemplate;
  item: DrawingTemplateItem;
  state: "added" | "changed" | null;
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
  const category = list.category;
  const typeName = templateOf(category).name;

  const save = (v: Values): string => {
    if (pause.pending !== null) return "";
    const title = v.title.trim();
    if (!title) return "Write the drawing's name.";
    const days = daysFrom(v.days);
    if (!days) return DAYS_ERROR;
    const lead = leadFrom(v.lead);
    if (Number.isNaN(lead) || (lead !== null && lead > 120)) return "Site warning: whole days, 0 to 120, or leave it empty.";
    const stageMoved = v.stage !== item.stage;
    const patch = {
      ...(title !== item.title ? { title } : {}),
      ...(stageMoved ? { stage: v.stage, before: drawingStage(v.stage).before } : {}),
      ...(v.discipline !== item.discipline ? { discipline: v.discipline } : {}),
      ...(v.when.trim() !== item.when ? { when: v.when.trim() } : {}),
    };
    const leadChanged = lead !== item.leadDays;
    const dayPatch: Partial<BandDays> = {};
    for (const b of PLOT_BAND_IDS) if (days[b] !== item.days[b]) dayPatch[b] = days[b];
    const daysChanged = Object.keys(dayPatch).length > 0;
    if (Object.keys(patch).length === 0 && !leadChanged && !daysChanged) return "Nothing changed yet.";
    pause.start({
      what: `${title}, ${typeName} list`,
      commit: () => {
        if (daysChanged) demo.setDrawingDays(category, item.id, dayPatch, v.reason, demo.actor("admin"));
        if (Object.keys(patch).length > 0) demo.editTemplateDrawing(category, item.id, patch, v.reason, demo.actor("admin"));
        if (leadChanged) demo.setDrawingLeadDays(category, item.id, lead, demo.actor("admin"));
        onOpen(false);
      },
    });
    return "";
  };

  const remove = () => {
    if (pause.pending !== null) return;
    const why = reason.trim();
    if (!why) return setError("Write why it is removed. It is kept in the log.");
    setError("");
    pause.start({
      what: `Remove ${item.title} from the ${typeName} list`,
      commit: () => {
        demo.removeTemplateDrawing(category, item.id, why, demo.actor("admin"));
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

  const lead = item.leadDays ?? list.leadDays;
  return (
    <li className="grid gap-2 px-2 py-1.5">
      <div className="flex items-start gap-3">
        <span className="glass-chip figure mt-0.5 w-16 shrink-0 justify-center">{sheetOf(item)}</span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-15 text-ink">
            {item.title}
            {isSettingOut(item) && <GfcChip tag={GFC_TAG} words={GFC_WORDS} />}
            {state && <span className="glass-chip chip-progress">{state === "added" ? "Added" : "Changed"}</span>}
          </p>
          <p className="text-13 text-ink-soft">
            {item.discipline}
            {item.when ? ` · ${item.when}` : ""}
          </p>
          <BandDaysList days={item.days} label={`${item.title}, days by plot size`} />
          <p className="text-13 text-ink-soft">
            Site warning {dayWords(lead)} before {workName(item.before)}
          </p>
          {note && <p className="text-13 text-ink-soft">{note}</p>}
        </div>
        <button
          type="button"
          className={open ? ROW_ACTION : ICON_ACTION}
          aria-expanded={open}
          aria-label={open ? `Close ${item.title}` : `Change ${item.title}`}
          onClick={() => (open ? close() : onOpen(true))}
        >
          {open ? "Close" : <Icon name="pencil" />}
        </button>
      </div>
      {open &&
        (removing ? (
          <div role="group" aria-label={`Remove ${item.title}`} className="glass-inner grid gap-3 p-3 sm:p-4">
            <p className="text-15 font-semibold">Remove {item.title}?</p>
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
          <DrawingForm
            label={`Change ${item.title}`}
            initial={{
              title: item.title,
              stage: item.stage,
              discipline: item.discipline,
              when: item.when,
              days: dayTexts(item.days),
              lead: item.leadDays === null ? "" : String(item.leadDays),
              reason: "",
            }}
            listLead={list.leadDays}
            saveWords="Save drawing"
            onSave={save}
            onCancel={close}
          >
            <button type="button" className={`${ROW_ACTION} hover:text-brick`} onClick={() => setRemoving(true)}>
              Remove
            </button>
          </DrawingForm>
        ))}
    </li>
  );
}

/** The last row of a stage: "Add a drawing", then its form. */
function AddDrawing({ list, stage, open, onOpen }: { list: DrawingTemplate; stage: number; open: boolean; onOpen: (open: boolean) => void }) {
  const demo = useDemo();
  const pause = usePause();
  const typeName = templateOf(list.category).name;

  const save = (v: Values): string => {
    if (pause.pending !== null) return "";
    const title = v.title.trim();
    if (!title) return "Write the drawing's name.";
    const days = daysFrom(v.days);
    if (!days) return DAYS_ERROR;
    const lead = leadFrom(v.lead);
    if (Number.isNaN(lead) || (lead !== null && lead > 120)) return "Site warning: whole days, 0 to 120, or leave it empty.";
    pause.start({
      what: `Add ${title} to the ${typeName} list`,
      commit: () => {
        demo.addTemplateDrawing(
          list.category,
          { title, stage: v.stage, discipline: v.discipline, when: v.when.trim(), before: drawingStage(v.stage).before, leadDays: lead, days },
          v.reason,
          demo.actor("admin"),
        );
        onOpen(false);
      },
    });
    return "";
  };

  return (
    <li className="px-2 pt-2">
      {open ? (
        <DrawingForm
          label={`New drawing, ${groupName(stage)}`}
          initial={{ title: "", stage, discipline: "Architectural", when: "", days: dayTexts(defaultBandDays("Architectural")), lead: "", reason: "" }}
          listLead={list.leadDays}
          saveWords="Add drawing"
          onSave={save}
          onCancel={() => onOpen(false)}
        />
      ) : (
        <button type="button" className={ROW_ACTION} onClick={() => onOpen(true)}>
          <Icon name="plus" />
          Add a drawing
        </button>
      )}
    </li>
  );
}
