/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { withGst } from "@/lib/demo-data";
import { useClientHouse, useFirm } from "@/lib/demo-store";
import { GST_PERCENT } from "@/lib/estimate";
import type { Firm, ProjectView } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { formatDate, hours, inr, isIsoDay } from "@/lib/format";
import type { SpecSheetView } from "@/lib/pricing";
import { tierLabel } from "@/lib/spec-sheets";
import { Watermark } from "./watermark";
import { today } from "@/lib/clock";

// The signed agreement, view only: a short summary first, then the clauses behind tabs with
// her name and today's date written across them. Nothing can be copied out. Everything is read
// from the project as signed: the parties (its clients), the plot and address, the date, the
// area, the rate, the price (before and with GST), the spec, the point of contact, the Project
// Head named at signing (a later change of head does not rewrite it), the advisory hours it
// grants and the payment terms from its own instalments. An area, rate, spec or hours the record
// does not hold is left out, never written as 0. A farmhouse is priced again once its design is
// settled (revised pricing), so its payment clauses say so.

type Page = { title: string; tab: string; clauses: string[] };
type Fact = { label: string; value: string; sub?: string };

/** The agreement as signed: built-up area, rate and price before GST, and the spec it names. */
type Signed = { area: number; rate: number; price: number; signedOn?: string; spec: SpecSheetView | null };

const CHANGES_CLAUSES = [
  "Any work outside this agreement is recommended and priced by the architect, with its effect on the handover date, before it is done.",
  "A change the owners approve becomes a dated addendum to this agreement and changes the price by the amount approved.",
  "Drawings, specifications, finished stages, payments and changes to the payment schedule are approved in the Poetry Designs portal.",
  "Each approval is recorded with the name, the date and the time. No record can be edited or deleted, by the owners or by Poetry Designs.",
];

/** The advisory hours the agreement grants: before construction and during it. */
type Hours = { before: number; during: number };

/** "The owners have 12 hours of advisory time ... before construction and 8 hours during it.", or nothing with no hours. */
function hoursClause(h: Hours | null): string | null {
  if (!h || (!(h.before > 0) && !(h.during > 0))) return null;
  const when =
    h.before > 0 && h.during > 0
      ? `${hours(h.before)} of advisory time with the architects and engineers before construction and ${hours(h.during)} during it`
      : h.before > 0
        ? `${hours(h.before)} of advisory time with the architects and engineers before construction`
        : `${hours(h.during)} of advisory time with the architects and engineers during construction`;
  return `The owners have ${when}. More hours can be bought.`;
}

function changesPage(h: Hours | null): Page {
  const extra = hoursClause(h);
  return { title: "Changes and approvals", tab: "Changes", clauses: [...CHANGES_CLAUSES, ...(extra ? [extra] : [])] };
}

/**
 * The hours as signed: what onboarding set for the house, else its hours less any bought since
 * (the sample's houses). Null when the house has none.
 */
function hoursOf(firm: Firm, p: ProjectView): Hours | null {
  if (p.credits) return { before: p.credits.before, during: p.credits.during };
  const view = firm.credits.find((c) => c.projectId === p.id);
  if (!view) return null;
  const bought = (pool: "before" | "during") => view.added.filter((a) => a.pool === pool).reduce((t, a) => t + a.hours, 0);
  return { before: view.before.granted - bought("before"), during: view.during.granted - bought("during") };
}

const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2 October 2026": a deed writes the month in full. */
function longDate(iso: string): string {
  if (!isIsoDay(iso)) return "";
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${day} ${LONG_MONTHS[month - 1]} ${year}`;
}

/** The deed's own words for a project: who, where, what kind of house, and who looks after it. */
type Deed = {
  /** "Meera & Arjun Iyer". */
  parties: string;
  /** "Meera Iyer and Arjun Iyer". */
  partiesInFull: string;
  /** "Plot 504, CFS Layout". */
  plot: string;
  address: string;
  /** "a city villa". */
  kind: string;
  contact: string;
  /** The Project Head named at signing; "" when the deed names none (it says one is named for the building work). */
  head: string;
  farmhouse: boolean;
  /** The sign-up's percent and the ten instalments' percents, as the project's schedule has them. */
  signUpPercent: number;
  percents: number[];
};

/** "Meera & Arjun Iyer" when the owners share a surname, else each name in full. */
function partiesOf(names: string[]): string {
  if (names.length < 2) return names[0] ?? "";
  const last = (n: string) => n.trim().split(/\s+/).pop() ?? "";
  const surname = last(names[0]);
  const shared = names.every((n) => last(n) === surname && n.trim().split(/\s+/).length > 1);
  if (!shared) return names.join(" & ");
  const firsts = names.map((n) => n.trim().split(/\s+/).slice(0, -1).join(" "));
  return `${firsts.join(" & ")} ${surname}`;
}

/** "a city villa", "an eco-friendly home". */
function kindOf(name: string): string {
  const words = name.toLowerCase();
  return `${/^[aeiou]/.test(words) ? "an" : "a"} ${words}`;
}

function signedOf(p: ProjectView, spec: SpecSheetView | null): Signed {
  const rate = p.ratePerSqFt;
  return {
    area: rate > 0 ? Math.round(p.originalValue / rate) : p.builtUpArea,
    rate,
    price: p.originalValue,
    signedOn: p.signedOn,
    spec,
  };
}

/** "15, 15, 10 and 3%". */
function percentWords(percents: number[]): string {
  if (percents.length === 0) return "";
  if (percents.length === 1) return `${percents[0]}%`;
  return `${percents.slice(0, -1).join(", ")} and ${percents[percents.length - 1]}%`;
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const countWords = (n: number) => COUNT_WORDS[n] ?? String(n);

const sqft = (n: number) => `${n.toLocaleString("en-IN")} sq ft`;

/** "₹2,600 spec": the client's rate, else the sheet's own; null when neither is set. */
function tierOf(spec: SpecSheetView): string | null {
  if (spec.rate > 0) return spec.tierLabel;
  return spec.sheetRate > 0 ? tierLabel(spec.sheetRate) : null;
}

/** ", to the ₹2,600 spec (8-inch cement block)", or with no rate ", to the 8-inch cement block spec". The sheet's code is the office's, so the client never reads it (F48). */
function toSpec(spec: SpecSheetView | null): string {
  if (!spec) return "";
  const tier = tierOf(spec);
  return tier ? `, to the ${tier} (${spec.name})` : `, to the ${spec.name} spec`;
}

function priceClause(s: Signed): string {
  const per = s.area > 0 && s.rate > 0 ? `: ${sqft(s.area)} at ${inr(s.rate)} per sq ft` : "";
  return `The price is ${inr(s.price)} before GST, ${inr(withGst(s.price).total)} with GST${per}. GST is charged at ${GST_PERCENT}% on each payment.`;
}

function summaryOf(deed: Deed, s: Signed): Fact[] {
  return [
    { label: "Parties", value: deed.parties },
    { label: "Plot", value: deed.plot },
    ...(s.area > 0 ? [{ label: "Area", value: sqft(s.area) }] : []),
    ...(s.signedOn ? [{ label: "Signed", value: formatDate(s.signedOn) }] : []),
    ...(s.spec ? [{ label: "Spec", value: tierOf(s.spec) ?? s.spec.name, sub: tierOf(s.spec) ? s.spec.name : undefined }] : []),
    { label: "Price", value: `${inr(withGst(s.price).total)} with GST`, sub: `${inr(s.price)} before GST` },
  ];
}

function pagesOf(deed: Deed, s: Signed, h: Hours | null): Page[] {
  const made = s.signedOn && longDate(s.signedOn) ? `This agreement is made on ${longDate(s.signedOn)}` : "This agreement is made";
  const people = [
    deed.contact && `${deed.contact} is the owners' point of contact.`,
    deed.head ? `${deed.head} is the Project Head.` : "A Project Head is named for the building work.",
  ]
    .filter(Boolean)
    .join(" ");
  const changes = changesPage(h);
  const parties: Page = {
    title: "Parties and property",
    tab: "Parties",
    clauses: [
      `${made} between Poetry Designs, Bengaluru, the builder, and ${deed.partiesInFull}, the owners.`,
      `The property is ${[deed.plot, deed.address].filter(Boolean).join(", ")}.`,
      `Poetry Designs will design and build ${deed.kind}${s.area > 0 ? ` of ${sqft(s.area)} built-up area` : ""} on it${toSpec(s.spec)}, as shown in the drawings the owners approve.`,
      people,
    ],
  };
  const stages = countWords(deed.percents.length);
  if (!deed.farmhouse) {
    return [
      parties,
      {
        title: "Price and payments",
        tab: "Price",
        clauses: [
          priceClause(s),
          `A sign-up advance of ${deed.signUpPercent}% is paid on signing. The rest is paid in ${stages} instalments of ${percentWords(deed.percents)}, as in the payment schedule the owners approve.`,
          "Each instalment falls due in its week of the project schedule. A stage of the building work starts only once its instalment is received.",
          "For each instalment Poetry Designs writes a demand letter the owners' bank can pay against.",
        ],
      },
      changes,
    ];
  }
  return [
    parties,
    {
      title: "Price and payments",
      tab: "Price",
      clauses: [
        priceClause(s),
        `A sign-up advance of ${deed.signUpPercent}% is paid on signing, so design work can begin.`,
        "Once the design is settled, Poetry Designs sends revised pricing: the same rate per sq ft on the final area, with any add-ons. When the owners approve it, it becomes an addendum and replaces this price.",
        `The rest is paid in ${stages} stages, each due once its work is finished and accepted, against a demand letter for the owners' bank.`,
      ],
    },
    changes,
  ];
}

/** The deed of a project, from its record. */
function deedOf(p: ProjectView, kindName: string, contact: string, head: string): Deed {
  const rows = [...p.milestones].sort((a, b) => a.n - b.n);
  return {
    parties: partiesOf(p.clients),
    partiesInFull: p.clients.length > 1 ? `${p.clients.slice(0, -1).join(", ")} and ${p.clients[p.clients.length - 1]}` : (p.clients[0] ?? "the owners"),
    plot: [p.plotNo && `Plot ${p.plotNo}`, p.layout && `${p.layout} Layout`].filter(Boolean).join(", "),
    address: p.address,
    kind: kindOf(kindName),
    contact,
    head,
    farmhouse: p.category === "farmhouse",
    signUpPercent: rows.find((m) => m.n === 0)?.percent ?? 5,
    percents: rows.filter((m) => m.n > 0).map((m) => m.percent),
  };
}

/** The agreement of one house (a project id: the house the client is looking at). */
export function AgreementPages({ house }: { house: ProjectId }) {
  const firm = useFirm();
  const p = firm.project(house);
  const id = useId();
  const [index, setIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const viewer = useClientHouse().person?.name ?? "";
  if (!p || p.phase === "draft") return <p className="glass-inner px-4 py-3 text-15 text-ink-soft">The agreement shows here once it is signed.</p>;

  const kindName = firm.templates.find((t) => t.id === p.category)?.name ?? "home";
  // The head as named at signing, never the team as it stands now.
  const headAtSigning = p.headAtSigning ? (firm.person(p.headAtSigning)?.name ?? "") : "";
  const poc = firm.person(firm.advisorOf(p.id));
  // Her contact by his own title, as the team card and the chat name him (F68).
  const deed = deedOf(p, kindName, poc ? `${poc.name}, ${poc.title},` : "", headAtSigning);
  const signed = signedOf(p, firm.projectSpec(p.id));
  const pages = pagesOf(deed, signed, hoursOf(firm, p));
  const facts = summaryOf(deed, signed);
  // Tab 0 is the summary; tabs 1 to n are the clause pages.
  const tabCount = pages.length + 1;
  const at = Math.min(index, tabCount - 1);
  const page = at > 0 ? pages[at - 1] : null;
  const watermark = `${viewer}, ${formatDate(today())}, view only`;
  const labels = ["Summary", ...pages.map((p) => p.tab)];
  const names = ["Summary", ...pages.map((p) => p.title)];

  const go = (next: number) => {
    const wrapped = (next + tabCount) % tabCount;
    setIndex(wrapped);
    tabs.current[wrapped]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(tabCount - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className="grid gap-3">
      <div role="tablist" aria-label="Agreement" className="grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-4 sm:flex sm:flex-wrap" onKeyDown={onKeyDown}>
        {labels.map((label, i) => (
          <button
            key={label}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === at}
            aria-label={names[i]}
            aria-controls={`${id}-panel`}
            tabIndex={i === at ? 0 : -1}
            className={`btn btn-glass min-h-11 px-1! text-15! min-[360px]:text-13! sm:px-4! sm:text-15! ${i === at ? "bg-rosewood text-lime hover:bg-rosewood" : ""}`}
            onClick={() => setIndex(i)}
          >
            {label}
          </button>
        ))}
      </div>

      {page ? (
        <section
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${at}`}
          className="glass-inner relative select-none overflow-hidden bg-paper/70 px-5 py-5 sm:px-7 sm:py-6"
          onCopy={(event) => event.preventDefault()}
        >
          <Watermark text={watermark} />
          <ol className="relative grid max-w-[62ch] list-decimal gap-2.5 pl-5 text-15 marker:text-ink-soft">
            {page.clauses.map((clause) => (
              <li key={clause} className="pl-1">
                {clause}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <dl id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-0`} className="grid grid-cols-2 gap-2">
          {facts.map((fact, i) => (
            <div
              key={fact.label}
              className={`glass-inner min-w-0 px-3 py-2.5 ${i === facts.length - 1 && facts.length % 2 === 1 ? "col-span-2" : ""}`}
            >
              <dt className="lettering text-ink-soft">{fact.label}</dt>
              <dd className="text-15 font-semibold leading-snug">{fact.value}</dd>
              {fact.sub && <dd className="text-13 text-ink-soft">{fact.sub}</dd>}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
