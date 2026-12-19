/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import type { MouseEvent, ReactNode } from "react";
import { usePause } from "@/components/register/recording-pause";
import { ReceiveButton } from "@/components/site/drawings";
import type { AttentionItem } from "@/lib/desk";
import { useDemo, useFirm } from "@/lib/demo-store";
import type { PersonId } from "@/lib/firm-data";
import type { DrawingInboxItem, DrawingInboxKind } from "@/lib/inboxes";
import { receiveDrawingId } from "@/lib/today-count";
import { InboxIcon, InboxRow, StateChip, type InboxIconName } from "./inbox-kit";

// The drawings that need someone (Poetry, 12 Dec, D14, D15), as inbox rows: late, due within
// five days (the site may chase the architect), to accept (the Project Manager), flagged back,
// questions; for the architect, to upload, flags and questions to answer, design sheets to
// revise. Each row opens the stage screen at the drawing (a design sheet: its row in the project's Drawings tab).

const KIND: Record<DrawingInboxKind, { icon: InboxIconName; words: string }> = {
  late: { icon: "alert", words: "Late" },
  "due-soon": { icon: "clock", words: "Due soon" },
  "to-accept": { icon: "check", words: "To accept" },
  flagged: { icon: "flag", words: "Flagged" },
  query: { icon: "chat", words: "Question" },
  answered: { icon: "chat", words: "Answered" },
  "to-upload": { icon: "upload", words: "To upload" },
  "flag-to-answer": { icon: "flag", words: "Flag" },
  "query-to-answer": { icon: "chat", words: "Question" },
  "design-to-revise": { icon: "pencil", words: "To revise" },
};

/** The Today row an inbox item is the same thing as (so a page lists it once, as a row the badge counts). */
export function drawingRowId(x: DrawingInboxItem): string | null {
  const after = (prefix: string) => (x.id.startsWith(prefix) ? x.id.slice(prefix.length) : null);
  switch (x.kind) {
    case "to-accept": {
      const rest = after("accept:");
      return rest ? `drawing-receive:${rest}` : null;
    }
    case "query":
    case "query-to-answer": {
      const rest = after("query:");
      return rest ? `drawing-query:${rest}` : null;
    }
    case "answered": {
      const rest = after("answer:");
      return rest ? `drawing-answer:${rest}` : null;
    }
    case "flag-to-answer": {
      const rest = after("flag:");
      return rest ? `drawing-flag:${rest}` : null;
    }
    case "to-upload":
      return x.drawingId ? `drawing:${x.drawingId}` : null;
    case "design-to-revise":
      return x.id;
    default:
      return null;
  }
}

/** "Chase": one press, then the pause; the architect sees "Chased by Ravi, 12 Dec" on the drawing. "Chased today" once it was (once a day). */
export function ChaseButton({ drawingId, person }: { drawingId: string; person: PersonId }) {
  const demo = useDemo();
  const firm = useFirm();
  const pause = usePause();
  const d = firm.drawing(drawingId);
  if (!d) return null;
  // Chased once a day (the store refuses a second): a drawing still waited for says so instead.
  if (d.state === "pending" && d.alert && d.chasedAt && d.chasedAt.slice(0, 10) === firm.today) return <StateChip tone="done" icon="check">Chased today</StateChip>;
  if (!firm.canChaseDrawing(d.id, person)) return null;
  const busy = pause.pending !== null;
  const chase = (event: MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const { commentDrawing } = demo;
    pause.start({
      verb: "Sending",
      what: `${d.sheet}, chased`,
      origin: event.currentTarget,
      commit: () => {
        commentDrawing(d.id, "", "chase", person);
      },
    });
  };
  return (
    <button type="button" className="btn btn-glass min-h-11 gap-1.5 px-4 text-15" aria-label={`Chase ${d.byName.split(" ")[0]} for ${d.sheet}`} aria-disabled={busy ? true : undefined} onClick={chase}>
      <InboxIcon name="send" className="size-4.5" />
      Chase
    </button>
  );
}

/** One drawing inbox item: its words, the house and stage, a chip with its kind, and Chase where the site may. */
export function DrawingItemRow({ x, person, waiting = false, action }: { x: DrawingInboxItem; person: PersonId; waiting?: boolean; action?: ReactNode }) {
  const k = KIND[x.kind];
  const sub = [x.projectName, x.n ? `Stage ${x.n}` : null, x.detail].filter(Boolean).join(" · ");
  // Late or due soon: Chase, or "Chased today" once it was (ChaseButton decides; nothing for anyone else).
  const chase = (x.kind === "late" || x.kind === "due-soon") && x.drawingId ? <ChaseButton drawingId={x.drawingId} person={person} /> : null;
  return (
    <InboxRow
      href={x.href}
      icon={k.icon}
      tone={x.tone}
      what={x.what}
      sub={sub}
      chip={
        <StateChip tone={x.tone} icon={k.icon}>
          {k.words}
        </StateChip>
      }
      action={action ?? chase}
      waiting={waiting}
    />
  );
}

/** The button on a drawing row of Today's: Accept for the Project Manager. */
export function drawingRowAction(item: AttentionItem, person: PersonId): ReactNode {
  const drawingId = receiveDrawingId(item);
  return drawingId ? <ReceiveButton drawingId={drawingId} person={person} /> : null;
}
