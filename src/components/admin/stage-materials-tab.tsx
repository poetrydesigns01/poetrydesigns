/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { CatalogueItem, CategoryId, FirmEvent, StageMaterialLine } from "@/lib/firm-data";
import { formatStampShort } from "@/lib/format";
import { SITE_MATERIAL_WORDS } from "@/lib/site-data";
import { useIsAdmin } from "./get-ready";
import { Count, Icon, Panel, ROW_ACTION } from "./glass-kit";
import { unitWords } from "@/lib/words";

// Setup > Stage materials (S9): for each project type, the materials each construction stage
// orders. It is the list the site's order sheet offers when a stage opens. Poetry, 19 Dec: two
// lists a stage, Regular and Add-ons (the small tools and sundries every stage offers: chisel,
// mug, tub, micro cement, from the catalogue's Tools and sundries); a site engineer orders only
// from these, the house's Project Manager anything in the catalogue. A change
// reaches projects opened afterwards; a project already open keeps the list it started with,
// and the tab says so. Every line is a catalogue material and size, so a new material is added
// in Setup > Catalogue first.

type MaterialsEvent = Extract<FirmEvent, { kind: "stage-materials.set" }>;

function isMaterialsEvent(e: FirmEvent): e is MaterialsEvent {
  return e.kind === "stage-materials.set";
}

/** A material as the site reads it: "Jelly (aggregate)", "Cement". */
function materialName(item: Pick<CatalogueItem, "id" | "name"> | undefined, id: string): string {
  if (!item) return id;
  return SITE_MATERIAL_WORDS[id] ? `${SITE_MATERIAL_WORDS[id]} (${item.name.toLowerCase()})` : item.name;
}

const lineKey = (l: Pick<StageMaterialLine, "material" | "sub">) => `${l.material}:${l.sub}`;

export function StageMaterialsTab({ initialCategory }: { initialCategory?: CategoryId }) {
  const firm = useFirm();
  const demo = useDemo();
  const [category, setCategory] = useState<CategoryId>(initialCategory ?? firm.templates[0]?.id ?? "city-villa");
  const [open, setOpen] = useState<number | null>(null);
  const stages = firm.workflow.stages.filter((s) => s.milestone !== null);
  const events = demo.events.filter(isMaterialsEvent).filter((e) => e.category === category);
  const typeName = firm.templates.find((t) => t.id === category)?.name ?? "Project type";

  const chooser = (
    <label className="block">
      <span className="sr-only">Project type</span>
      <select
        className={`${field} w-auto min-w-44 cursor-pointer font-semibold`}
        value={category}
        onChange={(e) => {
          setCategory(e.target.value as CategoryId);
          setOpen(null);
        }}
      >
        {firm.templates.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="grid gap-5">
      <Panel title={`${typeName} stage materials`} aside={chooser} strong>
        <p className="px-1 pb-3 text-15 text-ink-soft">
          What the Project Manager&apos;s order list offers when each stage opens. Changes apply to new projects only. Projects
          already open keep the list they started with.
        </p>
        <ul className="grid gap-1">
          {stages.map((s) => {
            const n = s.milestone ?? 0;
            const last = events.filter((e) => e.n === n).at(-1);
            return (
              <StageRow
                // A saved list starts a fresh editor.
                key={`${category}-${n}-${last?.id ?? "start"}`}
                category={category}
                n={n}
                title={s.name}
                work={s.short}
                last={last}
                open={open === n}
                onOpen={(on) => setOpen(on ? n : null)}
              />
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

function StageRow({
  category,
  n,
  title,
  work,
  last,
  open,
  onOpen,
}: {
  category: CategoryId;
  n: number;
  title: string;
  work: string;
  last?: MaterialsEvent;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const firm = useFirm();
  const admin = useIsAdmin();
  const lines = firm.stageMaterialsFor(category, n);
  const item = (id: string) => firm.catalogue.find((c) => c.id === id);
  const editorId = useId();
  return (
    <li className="glass-row grid gap-3 px-3 py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
        <div className="grid min-w-0 gap-0.5">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-15 font-semibold text-ink">{title}</span>
            <Count n={lines.length} />
            <span className="sr-only">materials</span>
          </p>
          <p className="text-13 text-ink-soft">{work}</p>
        </div>
        {admin && (
          <button
            type="button"
            className={ROW_ACTION}
            aria-expanded={open}
            aria-controls={open ? editorId : undefined}
            aria-label={open ? `Close ${title} materials` : `Change ${title} materials`}
            onClick={() => onOpen(!open)}
          >
            <Icon name="pencil" />
            {open ? "Close" : "Change"}
          </button>
        )}
      </div>
      {!open &&
        (lines.length > 0 ? (
          (["regular", "addon"] as const).map((section) => {
            const mine = lines.filter((l) => (l.section ?? "regular") === section);
            return (
              <div key={section} className="grid gap-1">
                <p className="lettering text-ink-soft">{section === "regular" ? "Regular" : "Add-ons"}</p>
                {mine.length > 0 ? (
                  <ul aria-label={`${title} ${section === "regular" ? "regular materials" : "add-ons"}`} className="flex flex-wrap gap-1.5">
                    {mine.map((l) => (
                      <li key={lineKey(l)} className="glass-chip">
                        {materialName(item(l.material), l.material)}, {l.sub}
                        <span className="text-ink-soft"> · {unitWords(l.unit)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-13 text-ink-soft">None</p>
                )}
              </div>
            );
          })
        ) : (
          <p className="text-15 text-ink-soft">Nothing listed. Only the Project Manager can order for this stage.</p>
        ))}
      {!open && last && (
        <p className="text-13 text-ink-soft">
          Changed by {firm.person(last.by)?.first ?? "the admin"}, {formatStampShort(last.at)}
          {last.reason ? `: ${last.reason}` : ""}
        </p>
      )}
      {open && <MaterialsEditor id={editorId} category={category} n={n} title={title} start={lines} onDone={() => onOpen(false)} />}
    </li>
  );
}

function MaterialsEditor({
  id,
  category,
  n,
  title,
  start,
  onDone,
}: {
  id: string;
  category: CategoryId;
  n: number;
  title: string;
  start: StageMaterialLine[];
  onDone: () => void;
}) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const ids = useId();
  const saveRef = useRef<HTMLButtonElement>(null);
  const catalogue = firm.catalogue;
  const [lines, setLines] = useState<StageMaterialLine[]>(start.map((l) => ({ ...l, section: l.section ?? "regular" })));
  const [section, setSection] = useState<"regular" | "addon">("regular");
  const [material, setMaterial] = useState("");
  const [sub, setSub] = useState("");
  const [reason, setReason] = useState("");
  const [addError, setAddError] = useState("");
  const [error, setError] = useState("");
  const chosen = catalogue.find((c) => c.id === material);
  const typeName = firm.templates.find((t) => t.id === category)?.name ?? "";

  const setSize = (i: number, size: string) => {
    setLines((list) => list.map((l, k) => (k === i ? { ...l, sub: size } : l)));
    setError("");
  };

  const add = () => {
    if (!chosen) {
      setAddError("Choose a material.");
      return;
    }
    const size = sub || chosen.usual || chosen.subs[0] || "";
    if (!size) {
      setAddError("This material has no sizes yet. Add one in Setup > Catalogue.");
      return;
    }
    if (lines.some((l) => l.material === chosen.id && l.sub === size)) {
      setAddError("That material and size is already on the list.");
      return;
    }
    setLines((list) => [...list, { material: chosen.id, sub: size, unit: chosen.unit, section }]);
    setMaterial("");
    setSub("");
    setAddError("");
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending) return;
    const keys = lines.map(lineKey);
    if (new Set(keys).size !== keys.length) {
      setError("A material and size is on the list twice. Remove one.");
      return;
    }
    const same =
      keys.length === start.length && keys.every((k, i) => k === lineKey(start[i]) && (lines[i].section ?? "regular") === (start[i].section ?? "regular"));
    if (same) {
      setError("Nothing has changed yet.");
      return;
    }
    setError("");
    pause.start({
      what: `${typeName} ${title} materials`,
      origin: saveRef.current,
      commit: () => {
        if (demo.setStageMaterials(category, n, lines, undefined, reason)) onDone();
        else setError("Could not save. Only the admin can change stage materials, and every line must be in the catalogue.");
      },
    });
  };

  return (
    <form id={id} onSubmit={submit} aria-label={`${title} materials`} className="glass-inner grid gap-4 p-4">
      {lines.length > 0 ? (
        <ul className="grid gap-2">
          {lines.map((l, i) => {
            const item = catalogue.find((c) => c.id === l.material);
            const name = materialName(item, l.material);
            return (
              <li key={`${lineKey(l)}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
                <p className="col-span-2 self-center text-15 font-semibold text-ink sm:col-span-1">
                  {name}
                  <span className="font-normal text-ink-soft">
                    {" "}
                    · {unitWords(l.unit)} · {l.section === "addon" ? "Add-on" : "Regular"}
                  </span>
                </p>
                <label className="block min-w-0">
                  <span className="sr-only">Size of {name}</span>
                  <select className={`${field} cursor-pointer`} value={l.sub} onChange={(e) => setSize(i, e.target.value)}>
                    {(item?.subs.includes(l.sub) ? item.subs : [l.sub, ...(item?.subs ?? [])]).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={`${ROW_ACTION} min-h-12`}
                  onClick={() => setLines((list) => list.filter((_, k) => k !== i))}
                  aria-label={`Remove ${name}, ${l.sub}`}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-15 text-ink-soft">No materials on this stage. Add one below, or save it empty.</p>
      )}

      <fieldset className="grid gap-3 border-t border-ink/10 pt-4">
        <legend className="text-15 font-semibold text-ink">Add a material</legend>
        <div className="grid items-end gap-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]">
          <Field label="List" htmlFor={`${ids}-section`}>
            <select id={`${ids}-section`} className={`${field} cursor-pointer`} value={section} onChange={(e) => setSection(e.target.value === "addon" ? "addon" : "regular")}>
              <option value="regular">Regular</option>
              <option value="addon">Add-ons</option>
            </select>
          </Field>
          <Field label="Material" htmlFor={`${ids}-material`} error={addError || undefined}>
            <select
              id={`${ids}-material`}
              className={`${field} cursor-pointer`}
              value={material}
              onChange={(e) => {
                setMaterial(e.target.value);
                setSub("");
                setAddError("");
              }}
            >
              <option value="">Choose</option>
              {catalogue.map((c) => (
                <option key={c.id} value={c.id}>
                  {materialName(c, c.id)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Size" htmlFor={`${ids}-sub`}>
            <select
              id={`${ids}-sub`}
              className={`${field} cursor-pointer`}
              value={sub || chosen?.usual || chosen?.subs[0] || ""}
              onChange={(e) => setSub(e.target.value)}
              disabled={!chosen}
            >
              {!chosen && <option value="">Choose a material first</option>}
              {chosen?.subs.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <button type="button" className="btn btn-glass min-h-12 px-4 text-15" onClick={add}>
            Add to the list
          </button>
        </div>
      </fieldset>

      <Field label="Reason" hint="Optional. Kept in the record.">
        <input id={`${ids}-reason`} className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <p className="text-13 text-ink-soft">New {typeName} projects get this list. Projects already open keep theirs.</p>
      <div className="flex flex-wrap gap-2">
        <button ref={saveRef} type="submit" className="btn btn-primary min-h-12 px-5" aria-disabled={pause.pending ? true : undefined}>
          Save {title.toLowerCase()}
        </button>
        <button type="button" className="btn btn-glass min-h-12 px-5" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
