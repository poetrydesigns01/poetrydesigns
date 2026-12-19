/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useState } from "react";
import { DrawingRow } from "@/components/drawings/drawing-kit";
import { DrawingItemRow, drawingRowId } from "@/components/inbox/drawing-inbox";
import { InboxRow, InboxSection, WaitingRow, type InboxIconName } from "@/components/inbox/inbox-kit";
import { StatusChip } from "@/components/register/status-chip";
import { Segmented } from "@/components/site/site-kit";
import type { AttentionItem } from "@/lib/desk";
import { useFirm } from "@/lib/demo-store";
import { DRAWING_HREF } from "@/lib/drawing-schedule";
import type { DrawingView } from "@/lib/drawings";
import type { PersonId, ProjectId } from "@/lib/firm-data";
import { datePart, formatShortDate } from "@/lib/format";
import type { ArchitectRequestItem } from "@/lib/inboxes";
import { PROJECT_HREF } from "@/lib/project-routes";
import { ARCHITECT_TASKS_ANCHOR } from "@/lib/staff-routes";
import { Panel } from "./glass-ui";

// Two sections of the architect's Tasks (Poetry, 19 Dec: Drawings and My requests left his rail
// and came in here). "Drawings to do" (#drawings): the drawings to upload (due within five days
// or late, with the site's chases), the flags the Project Manager sent back, the site's questions
// and client design sheets to revise, then what is coming up, what waits on others and every
// other drawing still to upload; each opens the stage at the drawing, or the sheet in the
// project's Drawings tab. "Client requests" (#requests): client changes on site, the client's
// requests for hours or a design change, open and closed, with where each stands; a request
// waiting on him is listed once, as its row on top.

/** Drawings due within this many days count as next. */
const SOON_DAYS = 14;

type Group = { key: string; label: string; rows: DrawingView[] };

/** Started, not late, due within SOON_DAYS. A drawing whose stage has not started waits under Later. */
function isSoon(d: DrawingView): boolean {
  return !d.overdue && !d.correcting && d.clock !== "waiting" && d.daysToTarget <= SOON_DAYS;
}

/** By date: what is late or being corrected, the next two weeks, then later (and not started). */
function byDate(rows: DrawingView[]): Group[] {
  const now = rows.filter((d) => d.correcting || d.overdue);
  const soon = rows.filter((d) => !now.includes(d) && isSoon(d));
  const later = rows.filter((d) => !now.includes(d) && !soon.includes(d));
  return [
    { key: "now", label: "Late or to correct", rows: now },
    { key: "soon", label: "Next two weeks", rows: soon },
    { key: "later", label: "Later", rows: later },
  ].filter((g) => g.rows.length > 0);
}

/** By project, in the order their first drawing falls due. */
function byProject(rows: DrawingView[]): Group[] {
  const groups: Group[] = [];
  for (const d of rows) {
    const g = groups.find((x) => x.key === d.projectId);
    if (g) g.rows.push(d);
    else groups.push({ key: d.projectId, label: d.projectName, rows: [d] });
  }
  return groups;
}

/** The drawings to do: `rows` are his drawing rows of Today (the ones the rail counts). */
export function DrawingsToDo({ me, scope, rows: waiting }: { me: PersonId; scope: ProjectId | "all"; rows: AttentionItem[] }) {
  const firm = useFirm();
  const [order, setOrder] = useState<"date" | "project">("date");
  const inScope = (projectId: string) => scope === "all" || projectId === scope;
  const inbox = firm.drawingsInbox(me);
  // The site's chase rides on the drawing's own row ("Chased by Ravi, 12 Dec"), a flag's too.
  const rows = waiting.map((row) => {
    const chased = inbox.items.find((x) => drawingRowId(x) === row.id)?.chasedWords;
    return chased && !row.detail?.includes(chased) ? { ...row, detail: [row.detail, chased].filter(Boolean).join(" · ") } : row;
  });
  const counted = new Set(rows.map((r) => r.id));
  const more = inbox.items.filter((x) => {
    const id = drawingRowId(x);
    return inScope(x.projectId) && (!id || !counted.has(id));
  });
  // Every other drawing of his still to upload (one listed above is not listed again), and his
  // uploads the Project Manager has still to accept (one being corrected is his, above).
  const forYou = (d: DrawingView) => counted.has(`drawing:${d.id}`) || (!!d.openFlag && counted.has(`drawing-flag:${d.openFlag.id}`));
  const toUpload = firm.drawingTasksFor(me).filter((d) => inScope(d.projectId) && !forYou(d));
  const withOthers = firm
    .drawingsBy(me)
    .filter((d) => inScope(d.projectId) && d.state === "uploaded" && !d.correcting)
    .sort((a, b) => (a.uploadedAt ?? "").localeCompare(b.uploadedAt ?? ""));
  const groups = order === "date" ? byDate(toUpload) : byProject(toUpload);
  const houses = firm.assignedProjects("architect", me).filter((p) => inScope(p.id) && firm.projectDrawings(p.id) !== null);

  return (
    <section id={ARCHITECT_TASKS_ANCHOR.drawings} aria-label="Drawings to do" className="grid scroll-mt-28 gap-4">
      <InboxSection
        title="Drawings to do"
        icon="upload"
        count={rows.length}
        empty="No drawing is late, due or flagged"
        rows={rows.map((item) => (
          <WaitingRow key={item.id} item={item} />
        ))}
      />

      {more.length > 0 && (
        <InboxSection
          title="Drawings coming up"
          icon="clock"
          count={more.length}
          limit={6}
          rows={more.map((x) => (
            <DrawingItemRow key={x.id} x={x} person={me} />
          ))}
        />
      )}

      {withOthers.length > 0 && (
        <Panel id="drawings-with-pm" title={`Waiting on others (${withOthers.length})`}>
          <ul className="grid grid-cols-1 gap-1">
            {withOthers.map((d) => (
              <DrawingRow key={d.id} d={d} me={me} showProject href={DRAWING_HREF.drawing(d.projectId, d.id)} />
            ))}
          </ul>
        </Panel>
      )}

      {toUpload.length > 0 && (
        <Panel
          id="drawings-to-upload"
          title={`Still to upload (${toUpload.length})`}
          aside={
            toUpload.length > 1 ? (
              <div role="group" aria-label="Order" className="glass-inner flex gap-1 rounded-full p-1">
                {(["date", "project"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={order === o}
                    onClick={() => setOrder(o)}
                    className="inline-flex min-h-11 items-center rounded-full px-3.5 text-15 text-ink hover:bg-white/60 aria-pressed:bg-rosewood aria-pressed:font-semibold aria-pressed:text-lime"
                  >
                    {o === "date" ? "By date" : "By project"}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          <div className="grid gap-3">
            {groups.map((g) => (
              <section key={g.key} aria-label={g.label} className="grid gap-1">
                <h3 className="lettering px-1 text-ink-soft">{g.label}</h3>
                <ul className="grid grid-cols-1 gap-1">
                  {g.rows.map((d) => (
                    <DrawingRow key={d.id} d={d} me={me} showProject={order === "date"} href={DRAWING_HREF.drawing(d.projectId, d.id)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Panel>
      )}

      {houses.length > 0 && (
        <nav aria-label="Every drawing, by project" className="glass grid gap-1 p-2 sm:p-3">
          <h2 className="px-1 pb-1 text-17 font-semibold text-ink">Every drawing and design sheet</h2>
          <ul className="flex flex-wrap gap-2">
            {houses.map((p) => (
              <li key={p.id}>
                <Link href={PROJECT_HREF.drawings(p.id)} className="btn btn-glass min-h-11 px-4 text-15">
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}

const KIND: Record<ArchitectRequestItem["kind"], { icon: InboxIconName; words: string }> = {
  change: { icon: "user", words: "Client change" },
  "client-request": { icon: "user", words: "Client request" },
  flag: { icon: "flag", words: "Flag" },
  query: { icon: "chat", words: "Question" },
};

/** Whether a waiting row is this request (a change's review, cost, revise or message rows; a client request's row). */
function rowIsItem(row: AttentionItem, x: ArchitectRequestItem): boolean {
  if (x.kind === "change") {
    const id = x.id.slice("change:".length);
    return row.id.startsWith(`change:${id}:`) || row.id.startsWith(`change-msg:${id}:`);
  }
  return row.id === x.id;
}

type Filter = "open" | "closed";

/** The client requests: `rows` are his request rows of Today (the ones the rail counts); then the rest, open or closed. */
export function ClientRequests({ me, scope, rows }: { me: PersonId; scope: ProjectId | "all"; rows: AttentionItem[] }) {
  const firm = useFirm();
  const [filter, setFilter] = useState<Filter>("open");
  const inScope = (x: ArchitectRequestItem) => scope === "all" || x.projectId === scope;
  // The flags and questions on his drawings are under Drawings to do; here, what the client asked.
  const client = (x: ArchitectRequestItem) => x.kind === "change" || x.kind === "client-request";
  const mine = firm.architectRequests(me);
  // A request with a waiting row is listed once, as the row.
  const open = mine.open.filter((x) => client(x) && inScope(x) && !rows.some((r) => rowIsItem(r, x)));
  const closed = mine.closed.filter((x) => client(x) && inScope(x));
  const lists: Record<Filter, ArchitectRequestItem[]> = { open, closed };
  const shown = lists[filter];

  return (
    <section id={ARCHITECT_TASKS_ANCHOR.requests} aria-label="Client requests" className="grid scroll-mt-28 gap-3">
      <InboxSection
        title="Client requests"
        icon="check"
        count={rows.length}
        empty={open.length + closed.length === 0 ? "Client changes and requests appear here" : "Nothing waiting on you"}
        rows={rows.map((item) => (
          <WaitingRow key={item.id} item={item} />
        ))}
      />
      {open.length + closed.length > 0 && (
        <>
          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "open", label: "Open", count: open.length },
              { id: "closed", label: "Closed", count: closed.length },
            ]}
          />
          <section aria-label={filter === "open" ? "Open" : "Closed"} className="glass p-2 sm:p-3">
            {shown.length === 0 ? (
              <p className="px-2 py-2 text-15 text-ink-soft">{filter === "open" ? "Nothing else open" : "Nothing closed yet"}</p>
            ) : (
              <ul className="grid gap-1">
                {shown.map((x) => (
                  <InboxRow
                    key={x.id}
                    href={x.href}
                    icon={KIND[x.kind].icon}
                    tone={x.open ? x.tone : "done"}
                    what={x.title}
                    sub={[KIND[x.kind].words, x.projectName, x.detail, formatShortDate(datePart(x.since))].filter(Boolean).join(" · ")}
                    chip={<StatusChip tone={x.tone}>{x.statusWords}</StatusChip>}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
