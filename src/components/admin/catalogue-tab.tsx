/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import { catalogueGroupOf, type CatalogueEdit, type CatalogueUnit, type PersonId } from "@/lib/firm-data";
import { formatStampShort } from "@/lib/format";
import { StatusChip } from "@/components/register/status-chip";
import { Count, Icon, Panel, ROW_ACTION } from "./glass-kit";
import { catalogueRowsOf, catalogueWords, cleanValue, UNITS, type CatalogueRow } from "./admin-data";
import { StruckNote, TwoStepDelete } from "./two-step-delete";
import { unitWords } from "@/lib/words";

// The material catalogue the site engineers pick from: each material with its unit and
// sizes. The admin adds and renames through the pause and deletes in two steps with a
// reason; a deleted line stays, struck, with who deleted it and why.

export function CatalogueTab() {
  const firm = useFirm();
  const rows = useMemo(() => catalogueRowsOf(firm.catalogueAll), [firm.catalogueAll]);
  // A deleted material's name is free again.
  const names = rows.filter((r) => !r.struck).map((r) => r.name);

  return (
    <div className="grid gap-5">
      {/* Two groups (Poetry, 19 Dec): the building materials, then the tools and sundries every stage offers as Add-ons. */}
      {(["Building materials", "Tools and sundries"] as const).map((group) => {
        const mine = rows.filter((row) => catalogueGroupOf(row.id) === group);
        if (mine.length === 0) return null;
        return (
          <Panel key={group} title={group === "Building materials" ? "Materials" : group} aside={<Count n={mine.filter((r) => !r.struck).length} />} strong={group === "Building materials"}>
            <ul className="grid gap-1">
              {mine.map((row) => (
                <CatalogueItemRow key={row.id} row={row} names={names} />
              ))}
            </ul>
          </Panel>
        );
      })}
      <AddMaterial names={names} />
    </div>
  );
}

function CatalogueItemRow({ row, names }: { row: CatalogueRow; names: string[] }) {
  const firm = useFirm();
  const [open, setOpen] = useState(false);
  const live = row.subs.filter((s) => !s.struck);
  const byName = (id: PersonId) => firm.person(id)?.name ?? id;

  if (row.struck) {
    return (
      <li className="glass-row grid gap-1 px-3 py-3 opacity-70">
        <p className="flex flex-wrap items-center gap-2 text-15 text-ink-soft">
          <s>
            {row.name}, in {unitWords(row.unit)}
          </s>
          <StatusChip tone="locked">Deleted</StatusChip>
        </p>
        <StruckNote by={byName(row.struck.by)} at={formatStampShort(row.struck.at)} reason={row.struck.reason} />
      </li>
    );
  }

  return (
    <li className="glass-row grid gap-3 px-3 py-3">
      <div className="grid items-center gap-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
        <p className="flex flex-wrap items-baseline gap-x-2 text-15 font-semibold">
          {row.name} <span className="lettering font-normal text-ink-soft">{unitWords(row.unit)}</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {live.length === 0 && <span className="text-13 text-ink-soft">No sizes</span>}
          {live.map((s) => (
            <span key={s.name} className="glass-chip">
              {s.name}
            </span>
          ))}
          {row.subs
            .filter((sub) => sub.struck)
            .map((sub, i) => (
              <span key={`${sub.name}-${i}`} className="glass-chip chip-locked">
                <s>{sub.name}</s>
                <span className="sr-only"> (deleted)</span>
              </span>
            ))}
        </div>
        <button
          type="button"
          className={`${ROW_ACTION} justify-self-start md:justify-self-end`}
          aria-expanded={open}
          aria-label={open ? `Close changes for ${row.name}` : `Change ${row.name}`}
          onClick={() => setOpen(!open)}
        >
          <Icon name="pencil" />
          {open ? "Close" : "Change"}
        </button>
      </div>
      {open && (
        <div className="glass-inner grid gap-5 p-4">
          <AddSub row={row} />
          <RenameLine
            label={`Rename ${row.name}`}
            current={row.name}
            taken={names}
            words={(to) => catalogueWords.renameItem(row.name, to)}
            edit={(to) => ({ op: "rename-item", itemId: row.id, to })}
          />
          <ul className="grid gap-4">
            {row.subs.map((sub, i) =>
              sub.struck ? (
                <li key={`${sub.name}-${i}`} className="grid gap-1">
                  <p className="text-15 text-ink-soft">
                    <s>{sub.name}</s>
                  </p>
                  <StruckNote
                    by={byName(sub.struck.by)}
                    at={formatStampShort(sub.struck.at)}
                    reason={sub.struck.reason}
                  />
                </li>
              ) : (
                <li
                  key={`${sub.name}-${i}`}
                  className="flex flex-wrap items-start justify-between gap-3 border-t border-ink/10 pt-3"
                >
                  <p className="inline-flex min-h-11 items-center text-15">{sub.name}</p>
                  <div className="flex flex-wrap items-start gap-3">
                    <RenameLine
                      label={`Rename ${sub.name}`}
                      current={sub.name}
                      taken={live.map((s) => s.name)}
                      words={(to) => catalogueWords.renameSub(sub.name, to, row.name)}
                      edit={(to) => ({ op: "rename-sub", itemId: row.id, from: sub.name, to })}
                      compact
                    />
                    <TwoStepDelete
                      question={`Delete ${row.name} ${sub.name}?`}
                      what={catalogueWords.deleteSub(sub.name, row.name)}
                      target={{ kind: "catalogue-sub", itemId: row.id, sub: sub.name }}
                    />
                  </div>
                </li>
              ),
            )}
          </ul>
          <div className="border-t border-ink/10 pt-3">
            <TwoStepDelete
              label={`Delete ${row.name}`}
              question={`Delete ${row.name} and its subcategories from the catalogue?`}
              what={catalogueWords.deleteItem(row.name)}
              target={{ kind: "catalogue-item", itemId: row.id }}
            />
          </div>
        </div>
      )}
    </li>
  );
}

/** Adds a subcategory to one material. */
function AddSub({ row }: { row: CatalogueRow }) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const sub = cleanValue(name);
    if (!sub) return setError("Write the size, such as 10 inch.");
    if (row.subs.some((s) => !s.struck && s.name.toLowerCase() === sub.toLowerCase()))
      return setError(`${row.name} already has ${sub}.`);
    setError("");
    pause.start({
      what: `Add ${sub} to ${row.name}`,
      commit: () => {
        demo.record({
          kind: "catalogue.changed",
          change: catalogueWords.addSub(sub, row.name),
          edit: { op: "add-sub", itemId: row.id, sub },
          by: demo.actor("admin"),
        });
        setName("");
      },
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-2">
      <label htmlFor={`${ids}-sub`} className="text-15 font-semibold">
        New size
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={`${ids}-sub`}
          className={`${field} max-w-xs`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-glass min-h-12" aria-disabled={pause.pending ? true : undefined}>
          Add
        </button>
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

/** A rename, through the pause. Opens as a quiet button; then a field and "Rename". */
function RenameLine({
  label,
  current,
  taken,
  words,
  edit,
  compact = false,
}: {
  label: string;
  current: string;
  taken: string[];
  words: (to: string) => string;
  /** The same change for the firm to apply. */
  edit: (to: string) => CatalogueEdit;
  compact?: boolean;
}) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [open, setOpen] = useState(!compact);
  const [name, setName] = useState(current);
  const [error, setError] = useState("");

  if (!open)
    return (
      <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => setOpen(true)}>
        Rename
      </button>
    );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const to = cleanValue(name);
    if (!to || to === current) return setError("Write the new name.");
    if (taken.some((t) => t !== current && t.toLowerCase() === to.toLowerCase()))
      return setError(`${to} is already in the list.`);
    setError("");
    pause.start({
      what: `Rename ${current} to ${to}`,
      commit: () => demo.record({ kind: "catalogue.changed", change: words(to), edit: edit(to), by: demo.actor("admin") }),
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-2">
      <label htmlFor={`${ids}-name`} className="text-15 font-semibold">
        {label}
      </label>
      <div className="flex flex-wrap gap-3">
        <input
          id={`${ids}-name`}
          className={`${field} max-w-xs`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-glass min-h-12" aria-disabled={pause.pending ? true : undefined}>
          Rename
        </button>
      </div>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function AddMaterial({ names }: { names: string[] }) {
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<CatalogueUnit | null>(null);
  const [error, setError] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const material = cleanValue(name);
    if (!material) return setError("Write the material, such as Waterproofing compound.");
    if (!unit) return setError("Choose how it is counted.");
    if (names.some((n) => n.toLowerCase() === material.toLowerCase()))
      return setError(`${material} is already in the catalogue.`);
    setError("");
    pause.start({
      what: `Add ${material} to the catalogue`,
      commit: () => {
        demo.record({
          kind: "catalogue.changed",
          change: catalogueWords.addItem(material, unit),
          edit: { op: "add-item", name: material, unit },
          by: demo.actor("admin"),
        });
        setName("");
        setUnit(null);
      },
    });
  };

  return (
    <form onSubmit={submit} className="glass grid gap-4 p-4 sm:p-5" aria-label="Add a material">
      <h2 className="text-17 font-semibold">New material</h2>
      <div>
        <label htmlFor={`${ids}-material`} className="block text-15 font-semibold">
          Material
        </label>
        <input
          id={`${ids}-material`}
          className={`${field} mt-1.5`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <ChipGroup label="Counted in">
        {UNITS.map((u) => (
          <Chip key={u} pressed={unit === u} onClick={() => setUnit(u)}>
            {u}
          </Chip>
        ))}
      </ChipGroup>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div>
        <button type="submit" className="btn btn-glass min-h-12" aria-disabled={pause.pending ? true : undefined}>
          Add the material
        </button>
      </div>
    </form>
  );
}
