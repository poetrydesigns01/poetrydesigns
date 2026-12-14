/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId } from "react";
import { Chip } from "@/components/register/chips";
import type { PersonId } from "@/lib/firm-data";
import type { HoldKind, Holding } from "@/lib/leaving";

// People > Deactivate: what the person holds, one line a kind (houses by role, posts, open
// work), and who takes each. The sensible person is already picked; the admin changes any of
// them with one tap. A line nobody can take says so, and the change waits until someone can.

function HoldingPicker({
  holding,
  taker,
  missing,
  onPick,
}: {
  holding: Holding;
  taker: PersonId | undefined;
  missing: boolean;
  onPick: (kind: HoldKind, person: PersonId) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2">
      <div>
        <p id={id} className="text-15 font-semibold">
          {holding.label}
        </p>
        <p className="text-13 text-ink-soft">{holding.detail}</p>
      </div>
      {holding.candidates.length === 0 ? (
        <p className="text-15 font-semibold text-brick">Nobody active can take this. Add a person first.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {holding.candidates.map((c) => (
            <Chip key={c.id} pressed={taker === c.id} onClick={() => onPick(holding.kind, c.id)} detail={c.title}>
              {c.name}
            </Chip>
          ))}
        </div>
      )}
      {missing && holding.candidates.length > 0 && (
        <p className="text-15 font-semibold text-brick" role="alert">
          Choose who takes this.
        </p>
      )}
    </div>
  );
}

export function DeactivateFields({
  first,
  holdings,
  takers,
  showMissing,
  onPick,
}: {
  first: string;
  holdings: Holding[];
  /** Who takes each kind now: the admin's pick, else the suggested one. */
  takers: Partial<Record<HoldKind, PersonId>>;
  /** After a try to record: mark the lines with nobody chosen. */
  showMissing: boolean;
  onPick: (kind: HoldKind, person: PersonId) => void;
}) {
  if (holdings.length === 0) return <p className="text-15 text-ink-soft">{first} holds no houses, posts or open work.</p>;
  return (
    <section aria-label={`What ${first} holds`} className="grid gap-4">
      <p className="text-17 font-semibold">Who takes this?</p>
      {holdings.map((h) => (
        <HoldingPicker key={h.kind} holding={h} taker={takers[h.kind]} missing={showMissing && !takers[h.kind]} onPick={onPick} />
      ))}
    </section>
  );
}
