/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { client, TODAY, withGst } from "@/lib/demo-data";
import { useFirm } from "@/lib/demo-store";
import { GST_PERCENT } from "@/lib/estimate";
import type { ProjectView } from "@/lib/firm";
import { formatDate, inr } from "@/lib/format";
import type { SpecSheetView } from "@/lib/pricing";
import { Watermark } from "./watermark";

// The signed agreement, view only: a short summary first, then the clauses behind tabs with
// her name and today's date written across them. Nothing can be copied out. The area, the
// rate, the price (before and with GST) and the spec are read from the project as signed;
// the parties and the plot are as the deed names them.

type House = "iyer" | "iyer-cottage";

type Page = { title: string; tab: string; clauses: string[] };
type Fact = { label: string; value: string; sub?: string };

/** The agreement as signed: built-up area, rate and price before GST, and the spec it names. */
type Signed = { area: number; rate: number; price: number; signedOn?: string; spec: SpecSheetView | null };

const CHANGES_PAGE: Page = {
  title: "Changes and approvals",
  tab: "Changes",
  clauses: [
    "Any work outside this agreement is recommended and priced by the architect, with its effect on the handover date, before it is done.",
    "A change the owners approve becomes a dated addendum to this agreement and changes the price by the amount approved.",
    "Drawings, specifications, finished stages, payments and changes to the payment schedule are approved in the Poetry Designs portal.",
    "Each approval is recorded with the name, the date and the time. No record can be edited or deleted, by the owners or by Poetry Designs.",
    "The owners have 12 hours of advisory time with the architects and engineers before construction and 8 hours during it. More hours can be bought.",
  ],
};

/** As the deed names them, with the figures it was signed on should the project not be found. */
const DEED: Record<House, { parties: string; plot: string; signed: string; area: number; rate: number }> = {
  iyer: { parties: "Meera & Arjun Iyer", plot: "Plot 504, CFS Layout", signed: "2026-05-25", area: 3200, rate: 2600 },
  "iyer-cottage": { parties: "Meera & Arjun Iyer", plot: "Plot 112, NHF Layout", signed: "2026-10-02", area: 1800, rate: 2400 },
};

function signedOf(house: House, p: ProjectView | undefined, spec: SpecSheetView | null): Signed {
  const deed = DEED[house];
  if (!p || !(p.ratePerSqFt > 0)) return { area: deed.area, rate: deed.rate, price: deed.area * deed.rate, signedOn: deed.signed, spec };
  return {
    area: Math.round(p.originalValue / p.ratePerSqFt),
    rate: p.ratePerSqFt,
    price: p.originalValue,
    signedOn: p.signedOn ?? deed.signed,
    spec,
  };
}

const sqft = (n: number) => `${n.toLocaleString("en-IN")} sq ft`;

/** ", to the ₹2,600 spec (8-inch cement block, CB8H12_2026)". */
const toSpec = (spec: SpecSheetView | null) => (spec ? `, to the ${spec.tierLabel} (${spec.name}, ${spec.code})` : "");

function priceClause(s: Signed): string {
  return `The price is ${inr(s.price)} before GST, ${inr(withGst(s.price).total)} with GST: ${sqft(s.area)} at ${inr(s.rate)} per sq ft. GST is charged at ${GST_PERCENT}% on each payment.`;
}

function summaryOf(house: House, s: Signed): Fact[] {
  const deed = DEED[house];
  return [
    { label: "Parties", value: deed.parties },
    { label: "Plot", value: deed.plot },
    { label: "Area", value: sqft(s.area) },
    { label: "Signed", value: formatDate(s.signedOn ?? deed.signed) },
    ...(s.spec ? [{ label: "Spec", value: s.spec.tierLabel, sub: s.spec.name }] : []),
    { label: "Price", value: `${inr(withGst(s.price).total)} with GST`, sub: `${inr(s.price)} before GST` },
  ];
}

function pagesOf(house: House, s: Signed): Page[] {
  if (house === "iyer") {
    return [
      {
        title: "Parties and property",
        tab: "Parties",
        clauses: [
          "This agreement is made on 25 May 2026 between Poetry Designs, Bengaluru, the builder, and Meera Iyer and Arjun Iyer, the owners.",
          "The property is Plot 504, CFS Layout, Kanakapura Road, Bengaluru 560062.",
          `Poetry Designs will design and build a city villa of ${sqft(s.area)} built-up area on it${toSpec(s.spec)}, as shown in the drawings the owners approve.`,
          "Rohan Menon, client relations, is the owners' point of contact. A Project Head is named for the building work.",
        ],
      },
      {
        title: "Price and payments",
        tab: "Price",
        clauses: [
          priceClause(s),
          "A sign-up advance of 5% is paid on signing. The rest is paid in ten instalments of 15, 15, 10, 10, 10, 8, 8, 8, 8 and 3%, as in the payment schedule the owners approve.",
          "Each instalment falls due in its week of the project schedule. A stage of the building work starts only once its instalment is received.",
          "For each instalment Poetry Designs writes a demand letter the owners' bank can pay against.",
        ],
      },
      CHANGES_PAGE,
    ];
  }
  return [
    {
      title: "Parties and property",
      tab: "Parties",
      clauses: [
        "This agreement is made on 2 October 2026 between Poetry Designs, Bengaluru, the builder, and Meera Iyer and Arjun Iyer, the owners.",
        "The property is Plot 112, NHF Layout, Nandi Hills Road, Chikkaballapur 562101.",
        `Poetry Designs will design and build a farmhouse of ${sqft(s.area)} built-up area on it${toSpec(s.spec)}, as shown in the drawings the owners approve.`,
        "Rohan Menon, client relations, is the owners' point of contact. Lakshmi Narayan is the Project Head.",
      ],
    },
    {
      title: "Price and payments",
      tab: "Price",
      clauses: [
        priceClause(s),
        "A sign-up advance of 5% is paid on signing, so design work can begin.",
        "Once the design is settled, Poetry Designs sends revised pricing: the same rate per sq ft on the final area, with any add-ons. When the owners approve it, it becomes an addendum and replaces this price.",
        "The rest is paid in ten stages, each due once its work is finished and accepted, against a demand letter for the owners' bank.",
      ],
    },
    CHANGES_PAGE,
  ];
}

export function AgreementPages({ house }: { house: House }) {
  const firm = useFirm();
  const signed = signedOf(house, firm.project(house), firm.projectSpec(house));
  const pages = pagesOf(house, signed);
  const facts = summaryOf(house, signed);
  // Tab 0 is the summary; tabs 1 to n are the clause pages.
  const tabCount = pages.length + 1;
  const id = useId();
  const [index, setIndex] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.min(index, tabCount - 1);
  const page = at > 0 ? pages[at - 1] : null;
  const watermark = `${client.name}, ${formatDate(TODAY)}, view only`;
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
