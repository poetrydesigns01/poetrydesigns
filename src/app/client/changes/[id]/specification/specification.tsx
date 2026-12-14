/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { projectionFor } from "@/components/client-home/data";
import { BackIcon, LockIcon } from "@/components/craft/glass-icons";
import { SpecDecision } from "@/components/changes/spec-decision";
import { useTabTitle } from "@/components/shared/tab-title";
import { Watermark } from "@/components/changes/watermark";
import { useClientHouse, useProjection, useStoreReady } from "@/lib/demo-store";
import { formatDate } from "@/lib/format";
import { today } from "@/lib/clock";

// The revised specification that came with a change: the decision strip, then one sheet,
// view only, with her name and today's date across it. It opens here and is never handed over.
// The architect's recommended changes are in the older projection, which holds the sample's
// first house only; on any other house, or for an id it does not know, one plain card says so.

const OPEN = ["terrace-jacuzzi", "living-glazing", "study-room"];

export function Specification({ id }: { id: string }) {
  const projection = useProjection();
  const house = useClientHouse();
  const ready = useStoreReady();
  const change = projectionFor(house.projectId, projection) && OPEN.includes(id) ? projection.changes.find((c) => c.id === id) : undefined;
  // Named by its own title, the way the page heads it ("Terrace jacuzzi specification, revised").
  useTabTitle(change?.revisedSpec.title);

  const back = (
    <Link href="/client/changes" className="btn btn-glass min-h-11 gap-1 justify-self-start pl-3 pr-4 text-15">
      <BackIcon size={17} />
      Changes
    </Link>
  );

  if (!ready) return null;
  if (!change) {
    return (
      <div className="mx-auto grid max-w-4xl gap-4 px-4 py-6 sm:px-6 lg:py-10">
        <header className="grid gap-3 px-1">{back}</header>
        <section className="glass grid gap-2 p-5 sm:p-6" aria-labelledby="spec-missing">
          <h1 id="spec-missing" className="display text-22 text-ink">
            Specification not found
          </h1>
          <p className="text-17 text-ink">This change is not on your home. Your changes are listed in Changes.</p>
        </section>
      </div>
    );
  }

  const { revisedSpec: spec } = change;
  const watermark = `${house.person?.name ?? ""}, ${formatDate(today())}, view only`;

  return (
    <div className="mx-auto grid max-w-4xl gap-4 px-4 py-6 sm:px-6 lg:py-10">
      <header className="grid gap-3 px-1">
        {back}
        <h1 className="display text-32 text-ink">{spec.title}</h1>
      </header>

      <SpecDecision changeId={change.id} />

      <section
        aria-label={`Sheet ${spec.sheet}`}
        className="glass-strong relative isolate select-none overflow-hidden p-2 print:hidden sm:p-3"
      >
        <div className="relative flex flex-wrap items-center justify-between gap-2 px-3 pb-1 pt-2">
          <p className="lettering text-ink-soft">
            Sheet {spec.sheet} · {formatDate(change.raisedOn)}
          </p>
          <span className="glass-chip chip-locked">View only</span>
        </div>
        <dl className="relative">
          {spec.rows.map(([item, value]) => (
            <div key={item} className="glass-row grid gap-x-6 gap-y-0.5 px-3 py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <dt className="text-15 font-semibold">{item}</dt>
              <dd className="text-15">{value}</dd>
            </div>
          ))}
        </dl>
        <Watermark text={watermark} />
      </section>
      <p className="hidden print:block">
        <LockIcon size={14} /> View only
      </p>
    </div>
  );
}
