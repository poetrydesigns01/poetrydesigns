/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { DropZone } from "@/components/register/drop-zone";
import { Field } from "@/components/register/field";
import { usePause } from "@/components/register/recording-pause";
import { Icon, ROW_ACTION } from "@/components/admin/glass-kit";
import { ClientSheet, type ClientLineChange } from "@/components/specs/edit-client-sheet";
import { SpecCard } from "@/components/specs/spec-card";
import { Chevron } from "@/components/specs/edit-lines";
import { TODAY } from "@/lib/demo-data";
import { useDemo, useFirm, useViewer } from "@/lib/demo-store";
import {
  draftSigned,
  GST_PERCENT,
  partBRack,
  perimeterFromArea,
  WALL_FIXED,
  WALL_RATE,
  wallAmount,
  type EstimateResult,
} from "@/lib/estimate";
import { estimate, type DraftView } from "@/lib/firm";
import type { CategoryId, PersonId, Template } from "@/lib/firm-data";
import { formatDate, formatStampShort, inr } from "@/lib/format";
import type { DraftSpecChange } from "@/lib/pricing-data";
import { specSheetView } from "@/lib/pricing";
import { findLine, SPEC_FOR_CATEGORY, type SpecId, type SpecSheet } from "@/lib/spec-sheets";
import { instalmentName } from "@/lib/words";
import { customerInitials, layoutCode, plotNumber, projectCode } from "@/lib/workflow-plan";
import { StatusChip } from "@/components/register/status-chip";
import { budgetWords, coordinateWords, draftName, parseMaps } from "./bd-words";
import { RateGate, RateHeld } from "./rate-gate";

// The four steps of opening a client's workspace, each a glass form saved after the pause.
// A step counts as done once it holds what the workspace needs: the client and site, the
// estimate, the signed agreement, and the Project Head.

export type StepNo = 1 | 2 | 3 | 4;

export const STEP_NAMES: Record<StepNo, string> = {
  1: "Client and site",
  2: "Estimate",
  3: "Agreement",
  4: "Team",
};

/** What a saved step 1 may also hold for a project already being built. */
type Step1Saved = NonNullable<DraftView["step1"]> & { paidUpTo?: number; usedBefore?: number; usedDuring?: number };
type Step3Saved = NonNullable<DraftView["step3"]> & {
  contractValue?: number;
  signUp?: { amount: number; on: string; reference: string };
};
type Step4Saved = NonNullable<DraftView["step4"]> & { handoff?: string };

export type StepProps = {
  draft: DraftView;
  /** The workspace is open: the steps are a record now and cannot be changed here. */
  locked: boolean;
  /** `stay`: keep this step open after the save (a rate the Business Head must approve first). */
  onSaved: (step: StepNo, stay?: boolean) => void;
  /** The save is the screen's one primary action until every step is done. */
  primary?: boolean;
  /** Opens another step; "specs" lands on step 2's client sheet. */
  onOpen?: (step: StepNo, focus?: "specs") => void;
  /** Where the step was opened to land. */
  focus?: "specs";
};

/** Which steps hold what the workspace needs, as the record counts them. */
export function stepsDone(draft: DraftView): Record<StepNo, boolean> {
  return {
    1: Boolean(draft.step1?.layout && draft.step1?.plotNo),
    2: Boolean(draft.step2),
    3: Boolean(draft.step3?.agreementFile),
    4: Boolean(draft.step4?.head),
  };
}

/** The plot perimeter for the compound wall: step 1's, or worked out from step 2's plot area. */
function perimeterOfDraft(draft: DraftView, plotArea = draft.step2?.plotArea ?? 0): number {
  return draft.step1?.plotPerimeter || perimeterFromArea(plotArea);
}

/**
 * The money in a draft as the estimate works it out, from what step 1 and step 2 hold. `wall`:
 * the compound wall's rack rate as it stands, for a draft not yet signed.
 */
function estimateOf(
  draft: DraftView,
  step2: NonNullable<DraftView["step2"]>,
  templates: Template[],
  perimeter?: number,
  wall?: { rate: number; fixed: number },
) {
  return estimate({
    wall,
    projectId: "kulkarni",
    name: draftName(draft),
    clients: draft.step1?.clients ?? [],
    category: step2.category,
    area: step2.area,
    rate: step2.rate,
    addOns: step2.addOns,
    plotPerimeter: perimeter ?? perimeterOfDraft(draft, step2.plotArea),
    partB: step2.partB,
    issuedOn: TODAY,
    milestones: templateIn(templates, step2.category).milestones,
  });
}

// ---- Saving ----

/** "Save as draft", the pause, and the receipt of the last save of this step. */
function SaveStep({
  draft,
  step,
  locked,
  check,
  data,
  onSaved,
  primary = true,
}: {
  draft: DraftView;
  step: StepNo;
  locked: boolean;
  primary?: boolean;
  /** An error in words, or "" when the step can be saved. */
  check: () => string;
  data: () => Record<string, unknown>;
  onSaved: (step: StepNo) => void;
}) {
  const demo = useDemo();
  const meId = useViewer("bd").id;
  const pause = usePause();
  const [error, setError] = useState("");
  const last = demo.events.findLast((e) => e.kind === "draft.saved" && e.draftId === draft.id && e.step === step);
  // A seeded step counts as saved once it holds what the record counts (a sign-up filled in
  // from the prospect is not a saved agreement).
  const savedSeed = !last && stepsDone(draft)[step] && draft.startedAt;
  const receipt = last ? last.at : savedSeed ? draft.startedAt : "";
  const waiting = pause.pending !== null;

  if (locked) return null;
  return (
    <div className="grid justify-items-start gap-2 border-t border-ink/10 pt-4">
      {error && (
        <p className="text-15 font-semibold text-brick" role="alert">
          {error}
        </p>
      )}
      <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          className={`btn ${primary ? "btn-primary" : "btn-glass"} w-full sm:w-auto`}
          aria-disabled={waiting}
          onClick={(event) => {
            event.preventDefault();
            if (waiting) return;
            // The agreement waits while the rate is below the sheet and not approved.
            const problem = check() || (step === 3 && draft.rateApproval?.blocked ? draft.rateApproval.gateWords : "");
            setError(problem);
            if (problem) return;
            const payload = data();
            const { saveDraftStep } = demo;
            pause.start({
              what: `${STEP_NAMES[step]} for ${draftName(draft)}`,
              origin: event.currentTarget,
              commit: () => {
                if (saveDraftStep(draft.id, step, payload, meId)) onSaved(step);
              },
            });
          }}
        >
          Save step
        </button>
        {receipt && <StatusChip tone="done">Saved {formatStampShort(receipt)}</StatusChip>}
      </div>
    </div>
  );
}

/**
 * A step's sheet: its title with the sheet's rule, then its fields. Locked, it is a record.
 * An `aside` stands in the right-hand column from 1024 px (above the fields on a phone),
 * outside the fields, so it still opens when the step is locked.
 */
function StepSheet({ step, locked, aside, children }: { step: StepNo; locked: boolean; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  const form = (
    <form
      onSubmit={(event) => event.preventDefault()}
      className={`grid min-w-0 gap-5 ${aside ? "lg:col-start-1 lg:row-start-1" : ""}`}
    >
      <fieldset disabled={locked} className="grid min-w-0 gap-5">
        {children}
      </fieldset>
    </form>
  );
  return (
    <section aria-labelledby={id} className="glass-strong grid gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-17 font-semibold text-ink">
          <span className="figure mr-2 text-ink-soft">{step}</span>
          {STEP_NAMES[step]}
        </h2>
        {locked && <StatusChip tone="locked">Locked</StatusChip>}
      </div>
      {aside ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 lg:col-start-2 lg:row-start-1">{aside}</div>
          {form}
        </div>
      ) : (
        form
      )}
    </section>
  );
}

/** The sign-up and ten instalments: each share before GST (from 640 px) and with GST, which is what is billed. */
function ScheduleTable({ rows }: { rows: EstimateResult["schedule"] }) {
  return (
    <table className="w-full border-collapse text-15">
      <caption className="sr-only">Sign-up and ten instalments on Part A, before and with GST</caption>
      <thead>
        <tr>
          <th scope="col" className="w-full pb-1 text-left">
            <span className="sr-only">Payment</span>
          </th>
          <th scope="col" className="pb-1 text-right">
            <span className="sr-only">Share</span>
          </th>
          <th scope="col" className="lettering hidden pb-1 pl-3 text-right font-semibold text-ink-soft sm:table-cell">
            Before GST
          </th>
          <th scope="col" className="lettering pb-1 pl-3 text-right font-semibold text-ink">
            With GST
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.n} className="border-t border-ink/10 align-baseline">
            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
              {row.n === 0 ? "Sign-up" : `${row.n}. ${row.name}`}
            </th>
            <td className="py-1.5 text-right text-ink-soft">{row.percent}%</td>
            <td className="figure hidden whitespace-nowrap py-1.5 pl-3 text-right text-ink-soft sm:table-cell">{inr(row.amount)}</td>
            <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-17">{inr(row.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The contract value, before GST and with GST side by side: built-up area × rate, add-ons on top. */
function ContractHero({ area, rate, value }: { area: number; rate: number; value: EstimateResult["partA"] }) {
  const id = useId();
  // A crore and more takes a size down on the narrowest phones, so both figures keep one line.
  const size = value.total >= 1e7 ? "text-17 min-[400px]:text-22 lg:text-32" : "text-22 lg:text-32";
  return (
    <section aria-labelledby={id} className="glass-dark grid gap-3 p-4 sm:p-5" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={id} className="lettering text-lime/75">
          Contract value
        </h3>
        <p className="figure text-13 text-lime/75">
          {area.toLocaleString("en-IN")} sq ft × {inr(rate)}
          {value.addOns > 0 ? ` + ${inr(value.addOns)} add-ons` : ""}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="glass-inner min-w-0 px-3 py-2.5">
          <dt className="lettering text-lime/75">Before GST</dt>
          <dd className={`figure whitespace-nowrap ${size}`}>{inr(value.amount)}</dd>
        </div>
        <div className="glass-inner min-w-0 px-3 py-2.5">
          <dt className="lettering text-lime/75">With GST</dt>
          <dd className={`figure whitespace-nowrap ${size}`}>{inr(value.total)}</dd>
        </div>
      </dl>
      <p className="text-13 text-lime/75">
        GST {GST_PERCENT}%, {inr(value.gst)}. Payments are billed with GST.
      </p>
    </section>
  );
}

function NumberInput({
  value,
  onChange,
  unit,
  step = 1,
  id,
  wide = false,
  rupees = false,
}: {
  value: number;
  onChange: (n: number) => void;
  unit?: string;
  step?: number;
  id?: string;
  /** Fill the column, as the fields beside it do, instead of a short box. */
  wide?: boolean;
  /** An amount in rupees: a ₹ inside the field, so it reads as money like the figures around it. */
  rupees?: boolean;
}) {
  return (
    <span className="relative flex items-center gap-2">
      {rupees && (
        <span aria-hidden="true" className="pointer-events-none absolute left-3 text-17 text-ink-soft">
          ₹
        </span>
      )}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        className={`${field}${wide ? " w-full" : " max-w-44"}${rupees ? " pl-8!" : ""}`}
        value={value}
        onChange={(event) => onChange(Math.max(0, Number(event.target.value) || 0))}
      />
      {unit && <span className="whitespace-nowrap text-15 text-ink">{unit}</span>}
    </span>
  );
}

// ---- Step 1, client and site ----

export function StepClient({ draft, locked, onSaved, primary }: StepProps) {
  const saved = draft.step1 as Step1Saved | undefined;
  const ids = useId();
  // A prospect's sign-up starts with the name the header shows ("Kumar home").
  const [name, setName] = useState(
    draft.step1?.name ?? (draft.id === "kulkarni" ? "Kulkarni Eco Home" : draft.fromProspect ? draftName(draft) : ""),
  );
  const [owners, setOwners] = useState<[string, string]>([saved?.clients[0] ?? "", saved?.clients[1] ?? ""]);
  const [email, setEmail] = useState(saved?.email ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [address, setAddress] = useState(saved?.address ?? "");
  const [layout, setLayout] = useState(saved?.layout ?? "");
  const [plotNo, setPlotNo] = useState(saved?.plotNo ?? "");
  const [maps, setMaps] = useState(saved?.maps ?? "");
  const [perimeter, setPerimeter] = useState(saved?.plotPerimeter ?? 0);
  const [underWay, setUnderWay] = useState(saved?.underWay ?? false);
  const [paidUpTo, setPaidUpTo] = useState(saved?.paidUpTo ?? 0);
  const [usedBefore, setUsedBefore] = useState(saved?.usedBefore ?? 12);
  const [usedDuring, setUsedDuring] = useState(saved?.usedDuring ?? 0);
  const pin = parseMaps(maps);
  const firm = useFirm();
  const milestones = templateIn(firm.templates, draft.step2?.category ?? "city-villa").milestones;

  const mapsError = maps.trim() && !pin ? "No pin in this link" : "";
  const layoutError = layout && layout.length < 2 ? "Layout: 2 to 6 letters or digits" : "";
  const plotError = plotNo && !/\d/.test(plotNo) ? "Plot no. needs a number" : "";
  // The project code as it will be: layout, plot number, the owner's initials.
  const initials = customerInitials(owners[0]);
  const code = layoutError || plotError ? "" : projectCode(layout, plotNo, owners[0]);

  const check = () => {
    if (!name.trim()) return "Name the project";
    if (!owners[0].trim()) return "Add the owner";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Add the email";
    if (phone.replace(/\D/g, "").length < 10) return "Phone needs 10 digits";
    if (!address.trim()) return "Add the address";
    if (!layout) return "Add the layout";
    if (layoutError) return layoutError;
    if (!plotNo) return "Add the plot no.";
    if (plotError) return plotError;
    if (!pin) return "Paste a Maps pin link";
    if (!(perimeter > 0)) return "Add the plot perimeter";
    return "";
  };

  return (
    <StepSheet step={1} locked={locked}>
      <Field label="Project name">
        <input type="text" className={field} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Owner">
          <input
            type="text"
            className={field}
            autoComplete="off"
            value={owners[0]}
            onChange={(e) => setOwners([e.target.value, owners[1]])}
          />
        </Field>
        <Field label="Second owner">
          <input
            type="text"
            className={field}
            autoComplete="off"
            value={owners[1]}
            onChange={(e) => setOwners([owners[0], e.target.value])}
          />
        </Field>
        <Field label="Email">
          <input type="email" className={field} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Phone">
          <input type="tel" className={field} autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-[9rem_9rem_minmax(0,1fr)]">
        <Field label="Layout">
          <input
            type="text"
            className={`${field} figure uppercase`}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={6}
            placeholder="CFS"
            value={layout}
            onChange={(e) => setLayout(layoutCode(e.target.value))}
          />
        </Field>
        <Field label="Plot no.">
          <input
            type="text"
            className={`${field} figure uppercase`}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            placeholder="501"
            value={plotNo}
            onChange={(e) => setPlotNo(plotNumber(e.target.value))}
          />
        </Field>
        <div className="col-span-2 flex flex-col sm:col-span-1" aria-live="polite">
          <span className="block text-15 font-semibold">Project code</span>
          <span className="mt-auto flex min-h-12 items-center pt-1.5">
            {layoutError || plotError ? (
              <span className="text-15 font-semibold text-brick">{layoutError || plotError}</span>
            ) : initials ? (
              <span className={`glass-chip figure text-15 ${code ? "chip-done" : ""}`}>
                {code || `${layout || "···"}_${plotNo || "···"}_${initials}`}
              </span>
            ) : (
              <span className="text-15 text-ink-soft">From the owner&rsquo;s name</span>
            )}
          </span>
        </div>
      </div>
      <Field label="Site address">
        <textarea
          rows={2}
          className={`${field} py-2`}
          placeholder="Road, area, PIN"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Field label="Maps pin link" error={mapsError || undefined}>
          <input
            type="url"
            inputMode="url"
            className={field}
            value={maps}
            aria-describedby={`${ids}-pin`}
            onChange={(e) => setMaps(e.target.value)}
          />
        </Field>
        <Field label="Plot perimeter">
          <NumberInput value={perimeter} onChange={setPerimeter} unit="ft" />
        </Field>
      </div>
      <p id={`${ids}-pin`} className="-mt-3 text-15 text-ink-soft" aria-live="polite">
        {pin ? coordinateWords(pin.lat, pin.lng) : ""}
      </p>

      <div className="grid gap-4">
        <div>
          <Chip pressed={underWay} onClick={() => setUnderWay(!underWay)}>
            Already being built
          </Chip>
        </div>
        {underWay && (
          <div className="glass-inner grid gap-5 p-3 sm:grid-cols-3">
            <Field label="Paid up to">
              <select className={field} value={paidUpTo} onChange={(e) => setPaidUpTo(Number(e.target.value))}>
                <option value={-1}>Nothing paid yet</option>
                <option value={0}>{instalmentName(0)}</option>
                {milestones
                  .filter((m) => m.n > 0)
                  .map((m) => (
                    <option key={m.n} value={m.n}>
                      {instalmentName(m.n)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Hours used, before">
              <NumberInput value={usedBefore} onChange={setUsedBefore} step={0.5} />
            </Field>
            <Field label="Hours used, during">
              <NumberInput value={usedDuring} onChange={setUsedDuring} step={0.5} />
            </Field>
          </div>
        )}
      </div>

      <SaveStep
        draft={draft}
        step={1}
        locked={locked}
        primary={primary}
        check={check}
        onSaved={onSaved}
        data={() => ({
          name: name.trim(),
          clients: owners.map((o) => o.trim()).filter(Boolean),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          layout,
          plotNo,
          maps: maps.trim(),
          lat: pin?.lat ?? 0,
          lng: pin?.lng ?? 0,
          plotPerimeter: perimeter,
          underWay,
          ...(underWay ? { paidUpTo, usedBefore, usedDuring } : {}),
        })}
      />
    </StepSheet>
  );
}

// ---- Step 2, category and estimate ----

/** A Part B row; the compound wall (`computed`) carries the rate per ft and fixed sum it is priced at. */
type PartBRow = { id: string; name: string; formula: string; on: boolean; amount: number; computed: boolean; rate?: number; fixed?: number };

/** A category's template as the admin left it, or the first one if it has gone. */
function templateIn(templates: Template[], id: CategoryId): Template {
  return templates.find((t) => t.id === id) ?? templates[0];
}

/**
 * Part B as step 2 starts it. Not signed yet (`rack` given), the compound wall is at the rack
 * rate as it stands and a new sump at its rack figure; signed, both keep what was saved.
 */
function partBRows(
  template: Template,
  saved: NonNullable<DraftView["step2"]> | undefined,
  rack: { wall: { rate: number; fixed: number }; sump: number } | null,
): PartBRow[] {
  return template.partB.map((item) => {
    const kept = saved?.partB.find((p) => p.id === item.id);
    const usual = item.id === "compound" || item.id === "sump";
    const computed = item.id === "compound";
    const wall = computed ? (rack?.wall ?? { rate: kept?.rate ?? WALL_RATE, fixed: kept?.fixed ?? WALL_FIXED }) : null;
    return {
      id: item.id,
      name: item.name,
      formula: item.formula,
      on: saved ? Boolean(kept) : usual,
      amount: kept?.amount ?? (item.id === "sump" && rack ? rack.sump : (item.fixed ?? 0)),
      computed,
      ...(wall ? { rate: wall.rate, fixed: wall.fixed } : {}),
    };
  });
}

/**
 * The five specs to choose from: the four main ones (cement and eco block, 6 and 8 inch) and,
 * on its own row, the farmhouse. Each reads by its rate, then its name and code.
 */
function SpecPicker({ specs, value, onChoose }: { specs: SpecSheet[]; value: SpecId | null; onChoose: (id: SpecId) => void }) {
  const id = useId();
  const chip = (s: SpecSheet) => (
    <Chip key={s.id} pressed={value === s.id} onClick={() => onChoose(s.id)} detail={s.code}>
      <span className="figure block">{inr(s.rate)}</span>
      <span className="block text-15">{s.name}</span>
    </Chip>
  );
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="text-15 font-semibold">
        Spec
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">{specs.filter((s) => s.id !== "farmhouse").map(chip)}</div>
      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">{specs.filter((s) => s.id === "farmhouse").map(chip)}</div>
    </div>
  );
}

export function StepEstimate({ draft, locked, onSaved, primary, focus }: StepProps) {
  const saved = draft.step2;
  const ids = useId();
  const firm = useFirm();
  const { templates } = firm;
  const templateOf = (id: CategoryId) => templateIn(templates, id);
  // A saved step keeps its spec; a converted prospect's enquiry suggests one; otherwise BD picks.
  const startSpec: SpecId | null = saved?.specId ?? (saved ? SPEC_FOR_CATEGORY[saved.category] : (draft.fromProspect?.specId ?? null));
  const startCategory: CategoryId =
    saved?.category ?? (startSpec ? firm.spec(startSpec).category : (draft.fromProspect?.category ?? "city-villa"));
  const [specId, setSpecId] = useState<SpecId | null>(startSpec);
  const [plotArea, setPlotArea] = useState(saved?.plotArea ?? draft.fromProspect?.plotArea ?? 0);
  const [area, setArea] = useState(saved?.area ?? 0);
  const [rate, setRate] = useState(saved?.rate ?? (startSpec ? firm.specDefaults(startSpec).rate : 0));
  const [overrides, setOverrides] = useState<DraftSpecChange[]>(() => (saved?.lineOverrides ?? []).map((c) => ({ ...c })));
  const [addOns, setAddOns] = useState(saved?.addOns ?? []);
  // Not signed yet, the compound wall and a new sump are at Poetry's rack rates as they stand.
  const rack = draftSigned(draft) ? null : partBRack(firm);
  const [partB, setPartB] = useState<PartBRow[]>(() => partBRows(templateOf(startCategory), saved, rack));
  const [showSchedule, setShowSchedule] = useState(false);
  const specsRef = useRef<HTMLElement>(null);
  const sheet = specId ? firm.spec(specId) : null;
  // The spec sets the milestone template the project follows.
  const category: CategoryId = sheet?.category ?? startCategory;
  const perimeter = perimeterOfDraft(draft, plotArea);
  const fromPlot = !draft.step1?.plotPerimeter && perimeter > 0;
  // The client's sheet with the lines changed here, before they are saved.
  const view = sheet ? specSheetView(sheet, rate, overrides) : null;

  // Opened from the agreement's spec: land on the client's sheet.
  useEffect(() => {
    if (focus === "specs") specsRef.current?.scrollIntoView({ block: "start" });
  }, [focus]);

  const step2 = {
    category,
    specId: specId ?? undefined,
    plotArea,
    area,
    rate,
    addOns: addOns.filter((a) => a.name.trim() && a.amount > 0),
    // The compound wall is saved with its amount and the rate per ft and fixed sum it is priced at.
    partB: partB
      .filter((p) => p.on && (p.computed || p.amount > 0))
      .map((p) =>
        p.computed
          ? {
              id: p.id,
              name: p.name,
              amount: (p.rate ?? 0) > 0 && (p.fixed ?? 0) > 0 ? wallAmount(perimeter, p.rate, p.fixed) : 0,
              rate: p.rate,
              fixed: p.fixed,
            }
          : { id: p.id, name: p.name, amount: p.amount },
      ),
    // Only the lines that differ from the sheet, so a reset line goes back to the standard.
    lineOverrides: (view?.changed ?? []).map(
      (l): DraftSpecChange => ({
        lineId: l.id,
        spec: l.spec,
        ...(l.standard && l.status !== l.standard.status ? { status: l.status } : {}),
        ...(l.change?.reason ? { reason: l.change.reason } : {}),
      }),
    ),
  };
  const result = estimateOf(draft, step2, templates, perimeter, rack?.wall);
  const wall = result.partB.items.find((item) => item.name === partB.find((p) => p.computed)?.name);
  // A rate below the sheet that is not approved keeps step 2 open after the save, where it is asked.
  const me = useViewer("bd");
  // The Business Head's save approves it as his own when the draft is his or the save sets the rate.
  const atRate = draft.rateApproval?.steps.findLast((s) => s.specId === specId && s.rate === rate);
  const ownApproval =
    firm.isBusinessHead(me.id) && (draft.by === firm.businessHead || saved?.specId !== specId || saved?.rate !== rate);
  const rateWaits = !!sheet && rate > 0 && rate < sheet.rate && atRate?.kind !== "approved" && !ownApproval;

  const check = () => {
    if (!specId) return "Choose the spec";
    if (!(plotArea > 0)) return "Add the plot area";
    if (!(area > 0)) return "Add the built-up area";
    if (!(rate > 0)) return "Add the rate";
    if (addOns.some((a) => (a.name.trim() === "") !== (a.amount === 0))) return "Complete or remove each add-on";
    const wallOn = partB.find((p) => p.on && p.computed);
    if (wallOn && !(perimeter > 0)) return "Add the plot perimeter in step 1";
    if (wallOn && !((wallOn.rate ?? 0) > 0 && (wallOn.fixed ?? 0) > 0)) return "No rack rate for the compound wall yet. Take it off for now";
    const sump = partB.find((p) => p.on && p.id === "sump");
    if (sump && !(sump.amount > 0)) return "Enter the sump figure, or take it off";
    return "";
  };

  const choose = (id: SpecId) => {
    if (id === specId) return;
    // Choosing a spec loads its rate (still editable) and keeps the lines it shares.
    const next = firm.spec(id);
    setSpecId(id);
    setRate(firm.specDefaults(id).rate);
    setOverrides((list) => list.filter((c) => findLine(next, c.lineId)));
  };

  const changeLine = (c: ClientLineChange) => {
    const found = sheet ? findLine(sheet, c.lineId) : undefined;
    if (!found) return;
    const standard = c.spec === found.line.spec && c.status === found.line.status;
    setOverrides((list) => {
      const rest = list.filter((o) => o.lineId !== c.lineId);
      if (standard) return rest;
      return [
        ...rest,
        {
          lineId: c.lineId,
          spec: c.spec,
          ...(c.status !== found.line.status ? { status: c.status } : {}),
          ...(c.reason ? { reason: c.reason } : {}),
        },
      ];
    });
  };
  const resetLine = (lineId: string) => setOverrides((list) => list.filter((o) => o.lineId !== lineId));

  return (
    <StepSheet step={2} locked={locked}>
      <SpecPicker specs={firm.specs} value={specId} onChoose={choose} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Plot area" hint={draft.fromProspect ? "From the enquiry" : undefined}>
          <NumberInput value={plotArea} onChange={setPlotArea} unit="sq ft" step={100} wide />
        </Field>
        <Field
          label="Built-up area"
          hint={
            draft.fromProspect
              ? [
                  draft.fromProspect.bedrooms > 0 ? `${draft.fromProspect.bedrooms} BHK` : "",
                  draft.fromProspect.budget > 0 ? budgetWords(draft.fromProspect.budget) : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || undefined
              : undefined
          }
        >
          <NumberInput value={area} onChange={setArea} unit="sq ft" step={50} wide />
        </Field>
        <Field label="Rate per sq ft" hint={sheet ? `Sheet ${inr(sheet.rate)}` : undefined}>
          <NumberInput value={rate} onChange={setRate} step={50} wide rupees />
        </Field>
      </div>
      {/* A rate below the sheet waits for the Business Head before the agreement. */}
      <RateGate
        draft={draft}
        specId={specId}
        rate={rate}
        sheetRate={sheet?.rate ?? null}
        locked={locked}
        check={check}
        payload={() => step2}
      />

      {result.contract.amount > 0 ? (
        <ContractHero area={area} rate={rate} value={result.partA} />
      ) : (
        <p className="glass-inner px-4 py-3 text-15 text-ink-soft">{specId ? "Add the built-up area" : "Choose the spec"}</p>
      )}

      {view && <ClientSheet ref={specsRef} view={view} locked={locked} onChange={changeLine} onReset={resetLine} />}

      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-1 text-15 font-semibold">Add-ons</legend>
        {addOns.length === 0 && <p className="text-15 text-ink-soft">None</p>}
        {addOns.map((addOn, i) => (
          <div key={i} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
            <label className="block">
              <span className="block text-15 text-ink-soft">Add-on {i + 1}</span>
              <input
                type="text"
                className={`${field} mt-1`}
                value={addOn.name}
                onChange={(e) => setAddOns(addOns.map((a, j) => (j === i ? { ...a, name: e.target.value } : a)))}
              />
            </label>
            <label className="block">
              <span className="block text-15 text-ink-soft">Amount before GST</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                className={`${field} mt-1`}
                value={addOn.amount}
                onChange={(e) =>
                  setAddOns(addOns.map((a, j) => (j === i ? { ...a, amount: Math.max(0, Number(e.target.value) || 0) } : a)))
                }
              />
            </label>
            <button type="button" className="btn btn-glass min-h-12" onClick={() => setAddOns(addOns.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
        <div>
          <button type="button" className="btn btn-glass min-h-11 px-4 text-15" onClick={() => setAddOns([...addOns, { name: "", amount: 0 }])}>
            Add an add-on
          </button>
        </div>
      </fieldset>

      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-1 text-15 font-semibold">Part B</legend>
        <ul className="grid gap-4">
          {partB.map((row, i) => {
            const set = (patch: Partial<PartBRow>) => setPartB(partB.map((p, j) => (j === i ? { ...p, ...patch } : p)));
            return (
              <li key={row.id} className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <Chip pressed={row.on} onClick={() => set({ on: !row.on })} detail={row.computed ? undefined : row.formula}>
                  {row.name}
                </Chip>
                {row.computed ? (
                  <p className="text-15 text-ink-soft">
                    {row.on && wall ? (
                      <>
                        {wall.formula}
                        {fromPlot ? " (from the plot area)" : ""}, <span className="figure text-17 text-ink">{inr(wall.amount)}</span>
                      </>
                    ) : (
                      row.formula
                    )}
                  </p>
                ) : (
                  <label className="block">
                    <span className="sr-only">{row.name}, amount before GST</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={5000}
                      disabled={!row.on}
                      className={`${field} disabled:opacity-60`}
                      value={row.amount}
                      onChange={(e) => set({ amount: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>

      <section aria-labelledby={`${ids}-sum`} className="glass-inner grid gap-2 p-4">
        <h3 id={`${ids}-sum`} className="text-15 font-semibold">
          Estimate
        </h3>
        <table className="w-full border-collapse text-15">
          <caption className="sr-only">Part A, Part B and the total, before and with GST</caption>
          <thead>
            <tr>
              <th scope="col" className="w-full pb-1 text-left">
                <span className="sr-only">Part</span>
              </th>
              <th scope="col" className="lettering pb-1 pl-3 text-right font-semibold text-ink-soft">
                Before GST
              </th>
              <th scope="col" className="lettering pb-1 pl-3 text-right font-semibold text-ink">
                With GST
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-ink/10 align-baseline">
              <th scope="row" className="py-1.5 text-left font-normal">
                Part A
              </th>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-ink-soft">{inr(result.partA.amount)}</td>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-17">{inr(result.partA.total)}</td>
            </tr>
            <tr className="border-t border-ink/10 align-baseline">
              <th scope="row" className="py-1.5 text-left font-normal">
                Part B
              </th>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-ink-soft">{inr(result.partB.amount)}</td>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-17">{inr(result.partB.total)}</td>
            </tr>
            <tr className="border-t border-ink/10 align-baseline">
              <th scope="row" className="py-1.5 text-left font-semibold">
                Total
              </th>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-ink-soft">{inr(result.grand.amount)}</td>
              <td className="figure whitespace-nowrap py-1.5 pl-3 text-right text-22">{inr(result.grand.total)}</td>
            </tr>
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <StatusChip tone="waiting">Valid until {formatDate(result.validUntil)}</StatusChip>
          {draft.id === "kulkarni" && (
            <Link href="/staff/bd/estimate/kulkarni" className="btn btn-glass min-h-11 px-4 text-15">
              Estimate sheet
            </Link>
          )}
        </div>
      </section>

      {result.contract.amount > 0 && (
        <section aria-labelledby={`${ids}-pay`} className="glass-inner grid gap-2 px-3 py-1.5">
          <h3 id={`${ids}-pay`}>
            <button
              type="button"
              aria-expanded={showSchedule}
              aria-controls={showSchedule ? `${ids}-rows` : undefined}
              onClick={() => setShowSchedule(!showSchedule)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left"
            >
              <span className="flex-1 text-15 font-semibold">Payment schedule</span>
              <span className="text-15 text-ink-soft">Sign-up</span>
              <span className="figure text-17">{inr(result.schedule[0]?.total ?? 0)}</span>
              <Chevron open={showSchedule} />
            </button>
          </h3>
          {showSchedule && (
            <div id={`${ids}-rows`} className="pb-2">
              <ScheduleTable rows={result.schedule} />
            </div>
          )}
        </section>
      )}

      <SaveStep
        draft={draft}
        step={2}
        locked={locked}
        primary={primary}
        check={check}
        onSaved={(step) => onSaved(step, rateWaits)}
        data={() => step2}
      />
    </StepSheet>
  );
}

// ---- Step 3, agreement and schedule ----

/**
 * The client's spec by its tier, in the agreement's right-hand column: the card opens the
 * whole sheet; "Change lines" goes back to step 2's client sheet.
 */
function AgreementSpec({ draft, locked, onOpen }: { draft: DraftView; locked: boolean; onOpen?: StepProps["onOpen"] }) {
  const specId = draft.step2?.specId;
  if (!specId) return null;
  return (
    <div className="grid gap-1">
      <SpecCard specId={specId} draftId={draft.id} />
      {!locked && onOpen && (
        <button type="button" className={`${ROW_ACTION} justify-self-start`} onClick={() => onOpen(2, "specs")}>
          <Icon name="pencil" />
          Change lines
        </button>
      )}
    </div>
  );
}

export function StepAgreement({ draft, locked, onSaved, primary, onOpen }: StepProps) {
  const saved = draft.step3 as Step3Saved | undefined;
  const surname = (draft.step1?.clients[0] ?? "Client").split(" ").slice(-1)[0];
  const [files, setFiles] = useState<string[]>(saved?.agreementFile ? [saved.agreementFile] : []);
  const [signedOn, setSignedOn] = useState(saved?.signedOn ?? TODAY);
  const { templates } = useFirm();
  const step2 = draft.step2;
  const result = step2 ? estimateOf(draft, step2, templates) : null;
  const value = result?.partA.amount ?? 0;
  const [signUpAmount, setSignUpAmount] = useState(saved?.signUp?.amount ?? result?.schedule[0]?.total ?? 0);
  const [signUpOn, setSignUpOn] = useState(saved?.signUp?.on ?? TODAY);
  const [reference, setReference] = useState(saved?.signUp?.reference ?? "");

  const check = () => {
    if (!result) return "Save step 2 first";
    if (files.length === 0) return "Choose the signed agreement";
    // A draft agreement is the usual slip: the workspace must open on the signed one.
    if (files.some((f) => /unsigned/i.test(f))) return "That is the unsigned draft";
    if (!signedOn) return "Add the signed date";
    return "";
  };

  return (
    <StepSheet step={3} locked={locked} aside={step2?.specId ? <AgreementSpec draft={draft} locked={locked} onOpen={onOpen} /> : undefined}>
      <RateHeld draft={draft} onOpen={onOpen ? () => onOpen(2) : undefined} />
      <DropZone
        label="Signed agreement (PDF)"
        accept="pdf"
        samples={[`${surname} agreement signed.pdf`, `${surname} agreement, unsigned draft.pdf`]}
        chosen={files}
        onChoose={setFiles}
      />
      {/* The same three columns as the sign-up row below, so the fields share their edges. */}
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Signed on">
          <input type="date" className={field} value={signedOn} max={TODAY} onChange={(e) => setSignedOn(e.target.value)} />
        </Field>
        {result ? (
          <div role="group" aria-label="Contract value" className="grid grid-cols-2 gap-5 sm:col-span-2">
            <div className="min-w-0">
              <p className="text-15 font-semibold">Contract value</p>
              <p className="figure mt-1.5 text-22">{inr(result.contract.amount)}</p>
              <p className="text-15 text-ink-soft">Before GST</p>
            </div>
            <div className="min-w-0">
              <p className="text-15 font-semibold">With GST</p>
              <p className="figure mt-1.5 text-22">{inr(result.contract.total)}</p>
              <p className="text-15 text-ink-soft">
                GST {GST_PERCENT}%, {inr(result.contract.gst)}
              </p>
            </div>
          </div>
        ) : (
          <div className="sm:col-span-2">
            <p className="text-15 font-semibold">Contract value</p>
            <p className="mt-1.5 text-15 text-ink-soft">From step 2</p>
          </div>
        )}
      </div>

      <fieldset className="grid min-w-0 gap-5 sm:grid-cols-3">
        <legend className="mb-3 text-15 font-semibold">Sign-up received</legend>
        <Field label="Amount with GST">
          <NumberInput value={signUpAmount} onChange={setSignUpAmount} step={1000} wide rupees />
        </Field>
        <Field label="Received on">
          <input type="date" className={field} value={signUpOn} max={TODAY} onChange={(e) => setSignUpOn(e.target.value)} />
        </Field>
        <Field label="UTR or cheque">
          <input type="text" className={field} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </fieldset>

      {result && (
        <section aria-label="Payment schedule" className="glass-inner grid gap-2 p-3">
          <p className="text-15 font-semibold">Payment schedule</p>
          <ScheduleTable rows={result.schedule} />
        </section>
      )}

      <SaveStep
        draft={draft}
        step={3}
        locked={locked}
        primary={primary}
        check={check}
        onSaved={onSaved}
        data={() => ({
          agreementFile: files[0],
          signedOn,
          contractValue: value,
          signUp: { amount: signUpAmount, on: signUpOn, reference: reference.trim() },
        })}
      />
    </StepSheet>
  );
}

// ---- Step 4, team and hours ----

export function StepTeam({ draft, locked, onSaved, primary }: StepProps) {
  const firm = useFirm();
  const saved = draft.step4 as Step4Saved | undefined;
  const seedTeam = draft.id === "kulkarni" ? firm.projects.find((p) => p.id === "kulkarni")?.team : undefined;
  const staff = (role: string, seniorOnly = false) =>
    firm.people.filter((p) => p.role === role && p.active && (!seniorOnly || p.senior));
  // Who buys for a site: the procurement team, less anyone given the accounts (the
  // accountant sits in the team but records money; she does not raise POs).
  const buyers = staff("finance").filter((p) => p.teams.includes("Procurement") && !p.access.includes("finance"));

  // One BD person per client: a prospect's sign-up keeps the advisor who held the enquiry.
  const [poc, setPoc] = useState<PersonId | "">(saved?.poc ?? seedTeam?.poc ?? (draft.fromProspect ? draft.by : ""));
  const [head, setHead] = useState<PersonId | "">(saved?.head ?? seedTeam?.head ?? "");
  const [architects, setArchitects] = useState<PersonId[]>(saved?.architects ?? seedTeam?.architects ?? []);
  const [engineer, setEngineer] = useState<PersonId | "">(saved?.engineers?.[0] ?? seedTeam?.engineers[0] ?? "");
  const [procurement, setProcurement] = useState<PersonId | "">(saved?.procurement?.[0] ?? seedTeam?.procurement[0] ?? "");
  const [before, setBefore] = useState(saved?.credits?.before ?? 12);
  const [during, setDuring] = useState(saved?.credits?.during ?? 8);
  const [handoff, setHandoff] = useState(saved?.handoff ?? "");

  const check = () => {
    if (!poc) return "Choose the point of contact";
    if (!head) return "Choose the Project Head";
    if (!procurement) return "Choose procurement";
    return "";
  };

  const select = (value: string, set: (v: PersonId | "") => void, options: { id: PersonId; name: string; title: string }[], none: string) => (
    <select className={field} value={value} onChange={(e) => set(e.target.value as PersonId | "")}>
      <option value="">{none}</option>
      {options.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
  // The chosen person's title, under the label, so the select itself only has to hold a name.
  const titleOf = (id: string, otherwise?: string) => (id ? firm.person(id as PersonId)?.title : undefined) ?? otherwise;

  return (
    <StepSheet step={4} locked={locked}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Point of contact" hint={titleOf(poc)}>
          {select(poc, setPoc, staff("bd"), "Choose a person")}
        </Field>
        <Field label="Project Head" hint={titleOf(head, "Senior architects only")}>
          {select(head, setHead, staff("architect", true), "Choose a person")}
        </Field>
        <Field label="Site engineer" hint={titleOf(engineer)}>
          {select(engineer, setEngineer, staff("site"), "Not chosen yet")}
        </Field>
        <Field label="Procurement" hint={titleOf(procurement)}>
          {select(procurement, setProcurement, buyers, "Choose a person")}
        </Field>
      </div>
      <ChipGroup label="Architects">
        {staff("architect").map((p) => (
          <Chip
            key={p.id}
            pressed={architects.includes(p.id)}
            onClick={() => setArchitects(architects.includes(p.id) ? architects.filter((a) => a !== p.id) : [...architects, p.id])}
          >
            {p.name}
          </Chip>
        ))}
      </ChipGroup>
      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-1 text-15 font-semibold">Advisory hours</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Before construction">
            <NumberInput value={before} onChange={setBefore} unit="hours" step={0.5} />
          </Field>
          <Field label="During construction">
            <NumberInput value={during} onChange={setDuring} unit="hours" step={0.5} />
          </Field>
        </div>
      </fieldset>
      <Field label="Hand-off note">
        <textarea rows={3} className={`${field} py-2`} value={handoff} onChange={(e) => setHandoff(e.target.value)} />
      </Field>
      <SaveStep
        draft={draft}
        step={4}
        locked={locked}
        primary={primary}
        check={check}
        onSaved={onSaved}
        data={() => ({
          poc: poc || undefined,
          head: head || undefined,
          architects,
          engineers: engineer ? [engineer] : [],
          procurement: procurement ? [procurement] : [],
          credits: { before, during },
          handoff: handoff.trim(),
        })}
      />
    </StepSheet>
  );
}
