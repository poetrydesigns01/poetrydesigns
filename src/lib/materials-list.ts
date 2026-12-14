/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { CatalogueItem, CatalogueUnit, CategoryId, StageMaterialLine } from "./firm-data";
import { SITE_MATERIAL_WORDS, stagePresets } from "./site-data";

// The materials a stage's Order offers (Poetry, 12 Dec, D18): one list, every material and size,
// each with the stages it usually goes to. Poetry will share its real list: put it in
// POETRY_MATERIALS and it replaces the list built from the catalogue. Until then the list is the
// live catalogue (Setup > Catalogue), its stage hints from the stage presets (site-data.ts) and
// each project type's stage lists (Setup > Stage materials). Pure.

/** One material and size on the list. */
export type MaterialListLine = {
  /** `${material}:${sub}`. */
  key: string;
  /** The catalogue id: what a material request records. */
  material: string;
  /** "Cement", "Jelly (aggregate)": the site's own word first where it has one. */
  name: string;
  /** This line's size or grade. */
  sub: string;
  /** Every size the material has. */
  subs: string[];
  unit: CatalogueUnit;
  /** The stages (1 to 10) it usually goes to, in order; empty when none says. */
  stages: number[];
  /** "Cement, OPC 53 grade": for a dropdown. */
  label: string;
};

/**
 * Poetry's own materials list, when it comes: each material by its catalogue id (a new id needs
 * a catalogue line too, so a request can record it), its name, unit, sizes and the stages it goes
 * to. Empty for now: the list is built from the catalogue.
 */
export const POETRY_MATERIALS: { material: string; name: string; unit: CatalogueUnit; subs: string[]; stages?: number[] }[] = [];

/** The construction stages. */
const STAGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const CATEGORIES: CategoryId[] = ["city-villa", "farmhouse", "eco", "cement-blocks"];

/** What the list is built from: the live catalogue and, for stage hints, the project types' stage lists. */
type ListSource = {
  catalogue: CatalogueItem[];
  stageMaterialsFor?: (category: CategoryId, n: number) => StageMaterialLine[];
};

function nameOf(material: string, name: string): string {
  const site = SITE_MATERIAL_WORDS[material];
  return site ? `${site} (${name.toLowerCase()})` : name;
}

/** The whole list, material by material and size by size, in the catalogue's order. */
export function materialsList(source: ListSource): MaterialListLine[] {
  // Where each material and size goes: the presets and every project type's stage lists.
  const hints = new Map<string, Set<number>>();
  const hint = (material: string, sub: string, n: number) => {
    for (const key of [`${material}:${sub}`, `${material}:*`]) {
      const set = hints.get(key) ?? new Set<number>();
      set.add(n);
      hints.set(key, set);
    }
  };
  for (const n of STAGES) {
    for (const p of stagePresets(n)) hint(p.material, p.sub, n);
    if (source.stageMaterialsFor) for (const c of CATEGORIES) for (const l of source.stageMaterialsFor(c, n)) hint(l.material, l.sub, n);
  }
  const stagesOf = (material: string, sub: string) => [...(hints.get(`${material}:${sub}`) ?? [])].sort((a, b) => a - b);
  const items =
    POETRY_MATERIALS.length > 0
      ? POETRY_MATERIALS.map((m) => ({ id: m.material, name: m.name, unit: m.unit, subs: m.subs, stages: m.stages }))
      : source.catalogue.map((c) => ({ id: c.id, name: c.name, unit: c.unit, subs: c.subs, stages: undefined as number[] | undefined }));
  return items.flatMap((item) =>
    item.subs.map((sub) => ({
      key: `${item.id}:${sub}`,
      material: item.id,
      name: nameOf(item.id, item.name),
      sub,
      subs: [...item.subs],
      unit: item.unit,
      stages: item.stages ? [...item.stages].sort((a, b) => a - b) : stagesOf(item.id, sub),
      label: `${nameOf(item.id, item.name)}, ${sub}`,
    })),
  );
}

/** A stage's Order dropdown: this stage's own list first, then the whole list (`others` leaves out what `stage` has). */
export type StageOrderOptions = { stage: MaterialListLine[]; all: MaterialListLine[]; others: MaterialListLine[] };

/** The options for one stage, given the stage's own list (material and size, in its order). */
export function stageOptions(all: MaterialListLine[], own: { material: string; sub: string }[]): StageOrderOptions {
  const stage = own.flatMap((o) => all.filter((l) => l.material === o.material && l.sub === o.sub));
  const keys = new Set(stage.map((l) => l.key));
  return { stage, all, others: all.filter((l) => !keys.has(l.key)) };
}
