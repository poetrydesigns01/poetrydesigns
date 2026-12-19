/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { InboxSection, placeRows, SummaryBar, WaitingRow } from "@/components/inbox/inbox-kit";
import { InstructionCard } from "@/components/inbox/instruction-card";
import { SendInstruction, type SendAsk } from "@/components/inbox/send-instruction";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { TaskRowAction } from "@/components/shared/task-action";
import { useFirm, useViewer } from "@/lib/demo-store";
import { emptyPlace, emptyProjects } from "@/lib/empty-words";
import type { ProjectId } from "@/lib/firm-data";
import { SITE_PLACE_HREF } from "@/lib/staff-routes";
import { TaskMaterials } from "./task-materials";
import "./site.css";

// The site's Tasks (Poetry, 12 Dec, D13, D14): what the architects (and the Project Manager)
// sent for a stage, and the holds a client's change puts on one. On top, the summary: new, on
// hold, paused, doing, to come (one chip a state). Then one card each, with its state as a word and an
// icon and the buttons its person may press (Start, Pause with a reason, Resume, Done); a hold
// is red until the revised drawing is up, then green ("Work resumes"). Each card opens its
// stage. A Project Manager sees every house he manages and sends his own instructions to his
// engineers ("Send to engineers"; ?send=1&project=&stage= opens it filled). The tasks set to
// him one by one (to hand in, or a junior's to review) follow. Finished ones fold away at the end.
// Poetry, 19 Dec: Tasks takes in the material requests (My requests is gone): "Materials for your
// stage tasks" stands above "Your work", and its rows count on the rail's Tasks badge.

export function SiteTasks() {
  // The address may open the send form, so it is read under its own boundary: the page still
  // draws before it is known.
  return (
    <Suspense fallback={<SiteTasksBody ask={null} />}>
      <SiteTasksFromAddress />
    </Suspense>
  );
}

function SiteTasksFromAddress() {
  const params = useSearchParams();
  const ask: SendAsk | null =
    params.get("send") === "1" ? { projectId: (params.get("project") ?? undefined) as ProjectId | undefined, n: Number(params.get("stage")) || undefined } : null;
  // A new address (the form opened from another link, or closed) starts the page afresh.
  return <SiteTasksBody key={params.toString()} ask={ask} />;
}

function SiteTasksBody({ ask }: { ask: SendAsk | null }) {
  const firm = useFirm();
  const me = useViewer("site");
  const router = useRouter();
  const pathname = usePathname();
  const held = firm.assignedProjects("site", me.id).filter((p) => p.phase !== "draft");
  // The houses he may send to: the ones he manages, with someone on site to send to (a house
  // still in design, or just invited, has nobody yet).
  const houses = held.filter((p) => firm.canSendInstruction(p.id, me.id) && firm.instructionRecipients(p.id, me.id).length > 0);
  const [form, setForm] = useState<SendAsk | null>(ask);
  const sendOpen = form !== null && houses.length > 0;

  if (held.length === 0) {
    return (
      <div className="site-screen">
        <StaffBoard place="Tasks" headline="No tasks yet" chip={false} />
        <EmptyCard {...emptyProjects(firm, "site", me.id)} />
      </div>
    );
  }

  const inbox = firm.tasksInbox(me.id);
  // What waits on him: exactly the rows the rail's Tasks badge counts.
  const rows = placeRows(firm, "site", me.id, [SITE_PLACE_HREF.tasks]);
  const counted = new Set(rows.map((r) => r.id));
  const waiting = (id: string) => counted.has(id) || counted.has(`instruction:${id}`);
  const cards = new Set(inbox.items.flatMap((x) => [x.id, `instruction:${x.id}`]));
  // His own work tasks (to hand in, or a junior's to review), and any row with no card. The
  // material rows are in their own panel.
  const workRows = rows.filter((r) => !cards.has(r.id) && !/^mr(-[a-z-]+)?:/.test(r.id));
  const open = inbox.items.filter((x) => x.open);
  const closed = inbox.items.filter((x) => !x.open);
  const s = inbox.summary;
  const showHouse = held.length > 1;

  const close = () => {
    setForm(null);
    if (ask) router.replace(pathname, { scroll: false });
  };

  const requests = firm.myRequests(me.id);
  const nothing = inbox.items.length === 0 && rows.length === 0 && requests.open.length + requests.closed.length === 0;

  return (
    <div className="site-screen">
      <StaffBoard
        place="Tasks"
        headline={rows.length > 0 ? `${rows.length} waiting on you` : open.length > 0 ? `${open.length} open` : "Nothing new"}
        chip={false}
        primary={houses.length > 0 && !sendOpen ? { label: "Send to engineers", onClick: () => setForm({}) } : undefined}
      />

      <SummaryBar
        label="Summary"
        empty={s.words}
        items={[
          { icon: "plus", value: s.new, words: "new", tone: "waiting" },
          { icon: "stop", value: s.onHold, words: "on hold", tone: "late" },
          { icon: "pause", value: s.paused, words: "paused", tone: "waiting" },
          { icon: "hammer", value: s.doing, words: "doing", tone: "progress" },
          // A change's hold on a stage still to come: holds nothing yet, so not "on hold" (F52).
          { icon: "lock", value: s.toCome, words: "to come", tone: "waiting" },
          // One chip a state, so the chips add up to the cards: a material change is a kind of
          // instruction, already counted under its state, so it has no chip of its own (F68).
        ]}
      />

      {sendOpen && <SendInstruction by={me.id} houses={houses} ask={form} title="Send to engineers" onClose={close} />}

      {nothing ? (
        <EmptyCard {...(houses.length > 0 ? { words: "Instructions from the architects appear here", icon: "check" as const } : emptyPlace(firm, SITE_PLACE_HREF.tasks))} />
      ) : (
        <>
          {open.length > 0 && (
            <section aria-label="Open" className="grid gap-3">
              <ul className="grid gap-3">
                {open.map((x) => (
                  <InstructionCard key={x.id} x={x} me={me.id} waiting={waiting(x.id)} showHouse={showHouse} />
                ))}
              </ul>
            </section>
          )}

          <TaskMaterials person={me.id} />

          {workRows.length > 0 && (
            <InboxSection
              title="Your work"
              icon="pencil"
              count={workRows.length}
              rows={workRows.map((item) => (
                <WaitingRow key={item.id} item={item} action={item.id.startsWith("task:") ? <TaskRowAction itemId={item.id} person={me.id} /> : undefined} />
              ))}
            />
          )}

          {closed.length > 0 && (
            <details className="glass group p-2 sm:p-3">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-2 text-17 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span>Done ({closed.length})</span>
                <svg viewBox="0 0 20 20" className="size-5 text-ink-soft transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
                  <path d="M6.5 8 10 11.5 13.5 8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <ul className="mt-2 grid gap-3">
                {closed.map((x) => (
                  <InstructionCard key={x.id} x={x} me={me.id} showHouse={showHouse} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
