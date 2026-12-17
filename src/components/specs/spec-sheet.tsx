/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { dayWords } from "@/components/admin/admin-data";
import { Empty, Icon, Panel, Segments } from "@/components/admin/glass-kit";
import { CLIENT_PAGE, PageHead } from "@/components/client-home/page-frame";
import { draftName } from "@/components/bd/bd-words";
import { BackIcon } from "@/components/craft/glass-icons";
import { useProjectViewer } from "@/components/project/viewer";
import { PaperSheet } from "@/components/register/paper-sheet";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { useClientHouse, useDemo, useFirm } from "@/lib/demo-store";
import { HouseFacts, SpecSections } from "./house-sheet";
import { type DraftId, type PersonId, type ProjectId } from "@/lib/firm-data";
import { inr } from "@/lib/format";
import { specSheetView, type SpecLineView, type SpecSheetView } from "@/lib/pricing";
import type { SpecId, SpecLineStatus } from "@/lib/spec-sheets";

// One client's spec sheet, every section and line as Poetry's sheet has it: what is
// included, what is a chargeable extra and what is not tendered. Lines changed for this
// client say so, and a tap shows the standard line. On an A4 sheet that prints alone (with
// every line and every standard written out); on screen a switch narrows it to the changes
// or the extras. On a project, BD, the Project Head and the admin change a line for this
// client here, with a reason that goes in the log.

/** Where a client reads her own sheet. */
const CLIENT_SPEC_HREF = "/client/record/spec";

const STATUS_WORDS: Record<SpecLineStatus, string> = {
  included: "Included",
  extra: "Chargeable extra",
  nt: "Not tendered",
};

/** A line's status as a chip: only an extra or an NT item carries one; included goes without. */
function LineStatusChip({ status }: { status: SpecLineStatus }) {
  if (status === "extra") return <StatusChip tone="waiting">{STATUS_WORDS.extra}</StatusChip>;
  if (status === "nt") return <StatusChip tone="locked">{STATUS_WORDS.nt}</StatusChip>;
  return null;
}

/**
 * The sheet a card or page shows: the project's (as signed, with its client's changes) or the
 * draft's, else the master sheet for `specId` at its own rate.
 */
export function useSpecView({
  specId,
  projectId,
  draftId,
}: {
  specId?: SpecId | null;
  projectId?: ProjectId;
  draftId?: DraftId;
}): SpecSheetView | null {
  const firm = useFirm();
  const own = projectId ? firm.projectSpec(projectId) : draftId ? firm.draftSpec(draftId) : null;
  if (own && (!specId || own.specId === specId)) return own;
  if (!specId) return null;
  const master = firm.spec(specId);
  return specSheetView(master, master.rate);
}

/** Where a sheet opens from a card: the client's own page, a project's, or a draft's. */
export function specHref(pathname: string, { projectId, draftId }: { projectId?: ProjectId; draftId?: DraftId }): string | null {
  if (draftId) return `/staff/bd/onboard/${draftId}/spec`;
  if (!projectId) return null;
  if (pathname.startsWith("/client")) return CLIENT_SPEC_HREF;
  return `/staff/projects/${projectId}/estimate/spec`;
}

// ---- Pages ----

/** The client's page: the sheet of the house she is looking at (useClientHouse, as /client/record). */
export function ClientSpecSheet() {
  const firm = useFirm();
  const { project } = useClientHouse();
  const sheet = project ? firm.projectSpec(project.id) : null;
  return (
    <div className={CLIENT_PAGE}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/client/record" className="btn btn-glass min-h-11 gap-1 pl-3 pr-4 text-15">
          <BackIcon size={17} />
          Agreement
        </Link>
        {sheet && <PrintButton />}
      </div>
      <PageHead title="Spec sheet" />
      {sheet && project ? (
        <SheetLayout sheet={sheet} forName={project.name} audience="client" />
      ) : (
        <p className="glass p-4 text-15">Your spec sheet is not ready yet.</p>
      )}
    </div>
  );
}

/**
 * A project's sheet in its record, for any staff role; BD, the Project Head and the admin can
 * change lines. `moneyFree` (the site's screens) shows the house's facts and the sheet without a
 * rate, a price or an extra charge instead, and nothing to change.
 */
export function ProjectSpecSheet({ projectId, moneyFree = false }: { projectId: ProjectId; moneyFree?: boolean }) {
  const firm = useFirm();
  const viewer = useProjectViewer();
  const p = firm.project(projectId);
  const sheet = firm.projectSpec(projectId);
  if (!p) return null;
  if (moneyFree)
    return (
      <div className="@container grid gap-5">
        <HouseFacts projectId={projectId} />
        <SpecSections projectId={projectId} moneyFree />
      </div>
    );
  const canEdit = firm.canChangeSpec(projectId, viewer.id);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/staff/projects/${projectId}/estimate`} className="btn btn-glass min-h-11 gap-1 pl-3 pr-4 text-15">
          <BackIcon size={17} />
          Estimate
        </Link>
        {sheet && <PrintButton />}
      </div>
      {sheet ? (
        <SheetLayout
          sheet={sheet}
          forName={p.name}
          audience="staff"
          edit={canEdit ? { projectId, projectName: p.name, by: viewer.id } : undefined}
        />
      ) : (
        <Panel title="Spec sheet">
          <Empty>No spec chosen yet.</Empty>
        </Panel>
      )}
    </div>
  );
}

/** A draft's sheet in onboarding: the master as it stands, with the lines changed in step 2. */
export function DraftSpecSheet({ draftId }: { draftId: DraftId }) {
  const firm = useFirm();
  const draft = firm.drafts.find((d) => d.id === draftId);
  // Until step 2 is saved, a converted lead's draft shows the spec step 2 starts from (the enquiry's).
  const sheet = useSpecView({ draftId, specId: draft && !draft.step2 ? draft.prefill?.step2.specId : undefined });
  // The name the draft's own page and tab give it ("Bhandari home").
  const name = draft ? draftName(draft) : (firm.project(draftId)?.name ?? "New project");
  const back = { label: name, href: `/staff/bd/onboard/${draftId}` };
  return (
    <>
      <StaffBoard
        place="Onboarding"
        headline={sheet ? `${name}, ${sheet.tierLabel}` : `${name}, spec`}
        state={sheet ? `${sheet.code} · ${sheet.name}` : "Choose a spec in step 2"}
        primary={sheet ? { label: "Print", onClick: () => window.print() } : undefined}
        chip={false}
        back={back}
      />
      <div className="mt-6">
        {sheet ? (
          <SheetLayout sheet={sheet} forName={name} audience="staff" />
        ) : (
          <Panel title="Spec sheet">
            <Empty>No spec chosen yet.</Empty>
          </Panel>
        )}
      </div>
    </>
  );
}

function PrintButton() {
  return (
    <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => window.print()}>
      Print
    </button>
  );
}

// ---- The sheet with its switch ----

type Show = "all" | "changed" | "extra" | "nt";

type Edit = { projectId: ProjectId; projectName: string; by: PersonId };

const matches = (line: SpecLineView, show: Show) =>
  show === "all" || (show === "changed" ? line.changed : line.status === show);

function SheetLayout({
  sheet,
  forName,
  audience,
  edit,
}: {
  sheet: SpecSheetView;
  forName: string;
  audience: "client" | "staff";
  edit?: Edit;
}) {
  const ids = useId();
  const [show, setShow] = useState<Show>("all");
  const lines = sheet.sections.flatMap((s) => s.lines);
  const count = (s: Show) => lines.filter((l) => matches(l, s)).length;
  const client = audience === "client";
  // A switch left on "Changed" after the last change was put back would show nothing.
  const at: Show = show === "changed" && sheet.changed.length === 0 ? "all" : show;
  const options: { id: Show; label: string; count: number }[] = [
    { id: "all", label: "All", count: lines.length },
    ...(sheet.changed.length > 0 ? [{ id: "changed" as const, label: "Changed", count: sheet.changed.length }] : []),
    { id: "extra", label: "Extras", count: count("extra") },
    { id: "nt", label: "Not tendered", count: count("nt") },
  ];

  return (
    // The paper keeps its A4 width; the aside takes the rest of the row, out to the page's right
    // edge (where the Print button above ends), so its switch has the room for one line.
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,210mm)_minmax(16rem,1fr)]">
      <aside className="no-print grid w-full min-w-0 max-w-[210mm] gap-3 xl:sticky xl:top-6 xl:col-start-2 xl:row-start-1 xl:max-w-none" aria-label="Show">
        {/* Stacked above the paper, the switch is as wide as its choices; beside it, the column. */}
        <div className="flex min-w-0 xl:block">
          <Segments label="Show" value={at} options={options} onChange={setShow} scroll />
        </div>

        {sheet.changed.length > 0 && (
          <section aria-labelledby={`${ids}-changed`} className="glass grid gap-3 p-4">
            <h2 id={`${ids}-changed`} className="lettering text-ink-soft">
              {client ? "Changed for you" : "Changed for this client"}
            </h2>
            <ul className="grid gap-3">
              {sheet.changed.map((line) => (
                <li key={line.id} className="grid gap-0.5">
                  <span className="text-15 font-semibold">{line.particular}</span>
                  <span className="text-15">{line.spec}</span>
                  {line.standard && <span className="text-13 text-ink-soft">Standard: {line.standard.spec || "–"}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
      <div className="min-w-0 xl:col-start-1 xl:row-start-1">
        <SheetPaper sheet={sheet} forName={forName} audience={audience} show={at} edit={edit} />
      </div>
    </div>
  );
}

// ---- The paper ----

function SheetPaper({
  sheet,
  forName,
  audience,
  show,
  edit,
}: {
  sheet: SpecSheetView;
  forName: string;
  audience: "client" | "staff";
  show: Show;
  edit?: Edit;
}) {
  const ids = useId();
  const [editing, setEditing] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  // The pause belongs to the sheet, which stays: the editor closes as its pause starts, and a
  // pause owned by a component that goes away would record at once.
  const pause = usePause();
  const staff = audience === "staff";

  return (
    <PaperSheet title={`${sheet.tierLabel}, ${forName}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-ink/10 pb-3 print:border-ink">
        <p className="display text-22">Poetry Designs</p>
        {staff && <p className="lettering text-ink-soft">{sheet.code}</p>}
      </header>

      <p className="lettering mt-6 text-ink-soft">{sheet.title}</p>
      <h2 className="display mt-1 text-32 text-ink">{sheet.tierLabel}</h2>
      <p className="mt-1 text-17">
        {sheet.name} · {forName}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-15 text-ink-soft">
        <span>{inr(sheet.rate)} per sq ft before GST</span>
        {staff && sheet.sheetRate !== sheet.rate && <span className="glass-chip">Sheet {inr(sheet.sheetRate)}</span>}
      </p>

      <div className="@container">
        {sheet.sections.map((section) => {
          const anyShown = section.lines.some((l) => matches(l, show));
          return (
            <section
              key={section.id}
              aria-labelledby={`${ids}-${section.id}`}
              className={`mt-8 ${anyShown ? "" : "hidden print:block"}`}
            >
              <h3
                id={`${ids}-${section.id}`}
                className="flex items-baseline gap-3 border-b border-ink/10 pb-1.5 text-17 font-semibold print:border-ink"
              >
                <span className="figure text-ink-soft">{section.no}</span>
                <span className="min-w-0">{section.title}</span>
              </h3>
              {section.note && (
                <>
                  <details className="no-print group mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-15 text-ink-soft">
                      <Icon name="arrow" className="size-3.5 transition-transform duration-150 group-open:rotate-90" />
                      Design options
                    </summary>
                    <p className="max-w-[68ch] pb-2 text-15">{section.note}</p>
                  </details>
                  <p className="mt-2 hidden text-13 print:block">{section.note}</p>
                </>
              )}
              <ul className="divide-y divide-ink/10">
                {section.lines.map((line) => (
                  <Line
                    key={line.id}
                    line={line}
                    audience={audience}
                    shown={matches(line, show)}
                    edit={edit}
                    editing={editing === line.id}
                    onEdit={(el) => {
                      trigger.current = el;
                      setEditing((now) => (now === line.id ? null : line.id));
                    }}
                    onClose={() => setEditing(null)}
                    origin={trigger}
                    pause={pause}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mt-10 grid gap-2 border-t border-ink/10 pt-4 text-15 text-ink-soft print:border-ink">
        {sheet.notes.map((note) => (
          <p key={note} className="max-w-[72ch]">
            {note}
          </p>
        ))}
      </div>
      <p className="mt-6 text-13 text-ink-soft">{sheet.footer}</p>
    </PaperSheet>
  );
}

// ---- One line ----

const LINE_COLS = "grid-cols-[minmax(0,1fr)_auto] @lg:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]";
const LINE_COLS_EDIT = "grid-cols-[minmax(0,1fr)_auto] @lg:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto_2.75rem]";

function Line({
  line,
  audience,
  shown,
  edit,
  editing,
  onEdit,
  onClose,
  origin,
  pause,
}: {
  line: SpecLineView;
  audience: "client" | "staff";
  shown: boolean;
  edit?: Edit;
  editing: boolean;
  onEdit: (trigger: HTMLElement) => void;
  onClose: () => void;
  origin: { current: HTMLElement | null };
  pause: Pause;
}) {
  const firm = useFirm();
  const [compare, setCompare] = useState(false);
  const client = audience === "client";
  const standard = line.standard;
  const who = line.change?.by ? firm.people.find((p) => p.id === line.change?.by)?.name.split(" ")[0] : undefined;
  const when = line.change?.at ? dayWords(line.change.at) : undefined;

  return (
    <li className={`gap-x-4 gap-y-1 py-2.5 ${edit ? LINE_COLS_EDIT : LINE_COLS} ${shown ? "grid" : "hidden print:grid"}`}>
      {/* On a phone: the item and its chips, then the spec (and the pencil). From 512 px of sheet,
          one row. A line the sheet leaves without a spec (the design work) runs across both columns. */}
      <span className={`col-start-1 row-start-1 text-15 font-semibold ${line.spec ? "" : "@lg:col-span-2"}`}>{line.particular}</span>
      {line.spec && <span className="col-start-1 row-start-2 text-15 @lg:col-start-2 @lg:row-start-1">{line.spec}</span>}
      <span className={`col-start-2 row-start-1 flex flex-col items-end gap-1.5 self-start @lg:col-start-3 @lg:row-end-auto @lg:flex-row @lg:flex-wrap @lg:items-center @lg:justify-end ${edit ? "" : "row-end-3"}`}>
        {line.changed && (
          <button
            type="button"
            aria-expanded={compare}
            onClick={() => setCompare((c) => !c)}
            className="-my-2.5 inline-flex min-h-11 cursor-pointer items-center print:my-0 print:min-h-0"
          >
            <span className="glass-chip chip-progress">{client ? "Changed for you" : "Changed"}</span>
            <span className="sr-only">, show the standard line</span>
          </button>
        )}
        <LineStatusChip status={line.status} />
      </span>
      {edit && (
        <button
          type="button"
          aria-label={`Change ${line.particular} for this client`}
          aria-expanded={editing}
          onClick={(event) => onEdit(event.currentTarget)}
          className="no-print col-start-2 row-start-2 grid size-11 cursor-pointer place-items-center justify-self-end rounded-full text-ink-soft hover:bg-white/60 hover:text-ink aria-expanded:bg-white/60 aria-expanded:text-ink -my-2.5 @lg:col-start-4 @lg:row-start-1 @lg:-my-1.5"
        >
          <Icon name="pencil" />
        </button>
      )}
      {standard && (
        <p className={`col-span-full glass-inner gap-0.5 px-3 py-2 ${compare ? "grid" : "hidden print:grid"}`}>
          <span className="text-15">
            <span className="lettering text-ink-soft">Standard </span>
            {standard.particular !== line.particular && <span className="font-semibold">{standard.particular}: </span>}
            {standard.spec || "–"}
            {standard.status !== line.status && ` · ${STATUS_WORDS[standard.status]}`}
          </span>
          {!client && line.change?.reason && (
            <span className="text-13 text-ink-soft">
              {[who, when].filter(Boolean).join(", ")}
              {who || when ? ": " : ""}
              {line.change.reason}
            </span>
          )}
        </p>
      )}
      {edit && editing && <LineEditor line={line} edit={edit} onClose={onClose} origin={origin} pause={pause} />}
    </li>
  );
}

// ---- Changing a line for this client ----

type Pause = ReturnType<typeof usePause>;

function LineEditor({
  line,
  edit,
  onClose,
  origin,
  pause,
}: {
  line: SpecLineView;
  edit: Edit;
  onClose: () => void;
  origin: { current: HTMLElement | null };
  pause: Pause;
}) {
  const demo = useDemo();
  const ids = useId();
  const [spec, setSpec] = useState(line.spec);
  const [status, setStatus] = useState<SpecLineStatus>(line.status);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const busy = pause.pending !== null;

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const next = spec.trim();
    const why = reason.trim();
    if (!next || !why) return setNote(!next ? "Write the spec." : "Say why.");
    if (next === line.spec && status === line.status) return setNote("Nothing has changed yet.");
    pause.start({
      what: `${line.particular}, changed for ${edit.projectName}`,
      origin: origin.current,
      commit: () => {
        demo.changeProjectSpecLine(edit.projectId, line.id, { spec: next, status }, why, edit.by);
      },
    });
    onClose();
  };

  const reset = () => {
    if (busy) return;
    const why = reason.trim();
    if (!why) return setNote("Say why.");
    pause.start({
      what: `${line.particular}, back to the standard for ${edit.projectName}`,
      origin: origin.current,
      commit: () => {
        demo.resetProjectSpecLine(edit.projectId, line.id, why, edit.by);
      },
    });
    onClose();
  };

  return (
    <form onSubmit={save} className="no-print col-span-full glass-inner mt-1 grid gap-3 p-3 @lg:grid-cols-[minmax(0,1fr)_12rem]">
      <Field label="Spec for this client" htmlFor={`${ids}-spec`} wide>
        <textarea
          id={`${ids}-spec`}
          rows={2}
          required
          className="glass-field w-full px-3 py-2 text-15 text-ink"
          value={spec}
          onChange={(e) => setSpec(e.target.value)}
        />
      </Field>
      <Field label="Status" htmlFor={`${ids}-status`}>
        <select
          id={`${ids}-status`}
          className="glass-field min-h-11 w-full cursor-pointer px-2 text-15 text-ink"
          value={status}
          onChange={(e) => setStatus(e.target.value as SpecLineStatus)}
        >
          {(Object.keys(STATUS_WORDS) as SpecLineStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_WORDS[s]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Why" htmlFor={`${ids}-why`}>
        <input
          id={`${ids}-why`}
          required
          className="glass-field min-h-11 w-full px-3 text-15 text-ink"
          placeholder="Client's choice"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2 @lg:col-span-2">
        <button type="submit" className="btn btn-primary min-h-11 px-4 text-15" aria-disabled={busy ? true : undefined}>
          Save for this client
        </button>
        {line.changed && (
          <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={reset} aria-disabled={busy ? true : undefined}>
            Back to standard
          </button>
        )}
        <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={onClose}>
          Cancel
        </button>
        {note && (
          <p role="status" className="text-13 text-ink-soft">
            {note}
          </p>
        )}
      </div>
    </form>
  );
}

function Field({ label, htmlFor, wide = false, children }: { label: string; htmlFor: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${wide ? "@lg:row-span-2" : ""}`}>
      <label htmlFor={htmlFor} className="lettering text-ink-soft">
        {label}
      </label>
      {children}
    </div>
  );
}
