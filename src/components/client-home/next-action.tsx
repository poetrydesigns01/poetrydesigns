/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import Link from "next/link";
import { StatusChip } from "@/components/register/status-chip";
import type { ClientNextKind } from "@/lib/client-next";
import { LIST_WORDS } from "@/lib/words";
import type { NextAction } from "./data";
import { ArrowIcon } from "./icons";

// The one most urgent thing for the client, with one button, and the thing after it as a
// quiet link that names it. While an instalment is due the first row is the next payment, with
// GST. The number beside "Next for you" is every row, the same rows the tab badges count: the one
// shown, the one after it and the rest named under them, each a link to its place. The screen's
// only dark panel.

const KINDS: [ClientNextKind, string, string][] = [
  ["payment", "payment", "payments"],
  ["pricing", "pricing", "pricing"],
  ["schedule", "schedule change", "schedule changes"],
  ["design", "design", "designs"],
  ["fee", "cost", "costs"],
  ["change", "change", "changes"],
  ["site-change", "change on site", "changes on site"],
  ["letter", "letter", "letters"],
];

/** What else waits, by kind, each with the place it opens: "1 design" (Designs), "2 changes" (Changes). */
function moreLinks(rest: NextAction[]): { kind: ClientNextKind; words: string; href: string }[] {
  return KINDS.flatMap(([kind, one, many]) => {
    const of = rest.filter((a) => a.kind === kind);
    return of.length === 0 ? [] : [{ kind, words: `${of.length} ${of.length === 1 ? one : many}`, href: of[0].href }];
  });
}

export function NextActionCard({ actions, count }: { actions: NextAction[]; count: number }) {
  const next = actions[0];
  const then = actions[1];
  const more = moreLinks(actions.slice(2));

  return (
    <section className="glass-dark flex min-w-0 flex-col gap-4 p-5 sm:p-6" aria-labelledby="next-title">
      <p className="flex items-center gap-2">
        <span className="lettering text-lime/75">{LIST_WORDS.client}</span>
        {count > 0 && (
          <span className="figure grid min-w-6 place-items-center rounded-full bg-lime px-1.5 text-13 text-rosewood">
            {count}
            <span className="sr-only">{count === 1 ? " thing" : " things"}</span>
          </span>
        )}
      </p>
      {next ? (
        <>
          <div className="grid gap-1">
            <h2 id="next-title" className="display text-32">
              {next.title}
            </h2>
            <p className="text-17 text-lime/80">{next.subject}</p>
          </div>
          <div>
            <StatusChip tone={next.chip.tone}>{next.chip.words}</StatusChip>
          </div>
          {/* One track that cannot grow past the card, so the "Then" line truncates inside it. */}
          <div className="mt-auto grid grid-cols-[minmax(0,1fr)] gap-2">

            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <Link href={next.href} className="btn btn-primary gap-2">
                {next.cta}
                <ArrowIcon />
              </Link>
              {then && (
                <Link
                  href={then.href}
                  className="group inline-flex min-h-11 min-w-0 items-center gap-2 rounded-xl text-15 text-lime/80 hover:text-lime"
                >
                  <span className="lettering text-lime/60">Then</span>
                  {/* Named, not vague: "Decide on change · Jacuzzi on the terrace". */}
                  <span className="truncate">
                    <span className="font-semibold">{then.title}</span>
                    {then.subject ? ` · ${then.subject}` : ""}
                  </span>
                  <ArrowIcon />
                </Link>
              )}
            </div>
            {more.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-3 text-13 text-lime/70">
                <span className="lettering text-lime/60">Also</span>
                {more.map((m) => (
                  <Link key={m.kind} href={m.href} className="inline-flex min-h-11 items-center underline decoration-lime/40 underline-offset-4 hover:text-lime">
                    {m.words}
                  </Link>
                ))}
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-1">
            <h2 id="next-title" className="display text-32">
              All clear
            </h2>
            <p className="text-17 text-lime/80">Nothing waits on you</p>
          </div>
          <div>
            <StatusChip tone="done">Up to date</StatusChip>
          </div>
          <Link href="/client/updates" className="btn btn-primary mt-auto gap-2 self-start">
            See updates
            <ArrowIcon />
          </Link>
        </>
      )}
    </section>
  );
}
