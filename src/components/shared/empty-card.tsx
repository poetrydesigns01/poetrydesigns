/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import Link from "next/link";
import { Icon } from "@/components/admin/glass-kit";
import type { EmptyIcon, EmptyWork } from "@/lib/empty-words";

// The one empty state every staff screen uses (step 1, D11): a glass card with one icon, one
// sentence, who sends the work (when someone does) and at most one button. Feed it
// emptyProjects() or emptyPlace() from lib/empty-words.ts, or your own words in the same shape.
// It never says "All on track", "All paid" or "All received": that is for a list that has rows.

/** The glass-kit icons the card can show; anything else falls back to the box. */
const ICONS = new Set<EmptyIcon>(["alert", "box", "truck", "clock", "rupee", "users", "file", "check", "hammer", "chart", "pin", "pencil", "plus"]);

export function EmptyCard({
  words,
  from = null,
  action = null,
  icon = "box",
  className = "",
  headingLevel = 2,
}: Partial<Pick<EmptyWork, "from" | "action" | "icon">> & {
  /** One sentence, no full stop needed: "Your first drawings come from Vikram". */
  words: string;
  className?: string;
  /** The sentence is the card's heading; 2 on a page with only a board above it, 3 inside a panel. */
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <section className={`glass grid justify-items-center gap-3 px-4 py-10 text-center ${className}`}>
      <span className="grid size-12 place-items-center rounded-full bg-ink/10 text-ink-soft" aria-hidden="true">
        <Icon name={ICONS.has(icon) ? icon : "box"} className="size-6" />
      </span>
      <Heading className="max-w-sm text-17 font-semibold text-ink">{words}</Heading>
      {from && (
        <p className="text-15 text-ink-soft">
          {from.name} · {from.title}
        </p>
      )}
      {action && (
        <Link href={action.href} className="btn btn-primary min-h-11 px-5 text-15">
          {action.label}
        </Link>
      )}
    </section>
  );
}
