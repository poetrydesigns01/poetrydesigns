/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useState, type Ref } from "react";
import { Icon, ROW_ACTION } from "@/components/admin/glass-kit";
import type { SpecSheetView } from "@/lib/pricing";
import type { SpecLineStatus } from "@/lib/spec-sheets";
import { ICON_ACTION, LineEditor, LineRow, SectionRow } from "./edit-lines";

// "Specs for this client": the chosen spec's sections, closed, each opening to its lines.
// The BD changes any line for this one client (some swap a material or two); a changed line
// is marked, with the standard words under it, and Reset puts the sheet's words back. The
// changes are kept with the onboarding step and go with the project when it opens.

export type ClientLineChange = { lineId: string; spec: string; status: SpecLineStatus; reason: string };

export function ClientSheet({
  view,
  locked,
  onChange,
  onReset,
  ref,
}: {
  view: SpecSheetView;
  /** The workspace is open: the sheet is a record here. */
  locked: boolean;
  onChange: (change: ClientLineChange) => void;
  onReset: (lineId: string) => void;
  ref?: Ref<HTMLElement>;
}) {
  const ids = useId();
  const [opened, setOpened] = useState<string[]>(() =>
    view.sections.filter((s) => s.lines.some((l) => l.changed)).map((s) => s.id).slice(0, 1),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const toggle = (id: string) => setOpened((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <section ref={ref} aria-labelledby={`${ids}-title`} className="glass-inner grid scroll-mt-4 gap-2 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h3 id={`${ids}-title`} className="text-15 font-semibold">
          Specs for this client
        </h3>
        <span className="flex flex-wrap gap-1.5">
          <span className="glass-chip figure">{view.code}</span>
          {view.changed.length > 0 && <span className="glass-chip chip-progress">{view.changed.length} changed</span>}
        </span>
      </header>
      <ul className="grid">
        {view.sections.map((section) => (
          <SectionRow
            key={section.id}
            no={section.no}
            title={section.title}
            count={section.lines.length}
            changed={section.lines.filter((l) => l.changed).length}
            open={opened.includes(section.id)}
            onToggle={() => toggle(section.id)}
          >
            {section.lines.map((line) => {
              const open = editing === line.id;
              return (
                <LineRow
                  key={line.id}
                  particular={line.particular}
                  spec={line.spec}
                  status={line.status}
                  changed={line.changed}
                  standard={line.standard}
                  note={line.changed ? line.change?.reason : undefined}
                  actions={
                    locked ? null : (
                      <>
                        {line.changed && (
                          <button
                            type="button"
                            className={ROW_ACTION}
                            aria-label={`Reset ${line.particular} to standard`}
                            onClick={() => {
                              onReset(line.id);
                              if (open) setEditing(null);
                            }}
                          >
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          className={open ? ROW_ACTION : ICON_ACTION}
                          aria-expanded={open}
                          aria-label={open ? `Close ${line.particular}` : `Change ${line.particular}`}
                          onClick={() => setEditing(open ? null : line.id)}
                        >
                          {open ? "Close" : <Icon name="pencil" />}
                        </button>
                      </>
                    )
                  }
                  editor={
                    open && !locked ? (
                      <LineEditor
                        label={`Change ${line.particular}`}
                        initial={{ particular: line.particular, spec: line.spec, status: line.status, reason: line.change?.reason ?? "" }}
                        saveWords="Done"
                        onSave={(v) => {
                          const spec = v.spec.trim();
                          const reason = v.reason.trim();
                          if (spec === line.spec && v.status === line.status && reason === (line.change?.reason ?? "")) return "Nothing changed yet.";
                          onChange({ lineId: line.id, spec, status: v.status, reason });
                          setEditing(null);
                          return "";
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    ) : null
                  }
                />
              );
            })}
          </SectionRow>
        ))}
      </ul>
    </section>
  );
}
