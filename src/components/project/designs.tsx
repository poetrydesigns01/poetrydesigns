/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { dayWords } from "@/components/admin/admin-data";
import { Empty, GlassTable } from "@/components/admin/glass-kit";
import { StatusChip } from "@/components/register/status-chip";
import { useFirm, useSeesMoney } from "@/lib/demo-store";
import type { DesignView } from "@/lib/firm";
import type { ProjectId } from "@/lib/firm-data";
import { formatStampShort } from "@/lib/format";
import type { DesignItemView, DesignStageView, Tone } from "@/lib/portal";

// The client's design sheets, stage by stage as the client sees them: floor plan, 3D elevation,
// final cost estimate. Each item: who prepared it, the version, when the client viewed it, and
// the decision with its date and time, kept as proof. Read only: architects upload from their
// Design drawings page. Since 12 Dec they are the first group ("Design") of the house's
// Drawings tab, and the old Designs address shows that tab.

function stageChip(s: DesignStageView): { words: string; tone: Tone } {
  if (s.locked) return { words: "Locked", tone: "locked" };
  if (s.status === "approved") return { words: "Approved", tone: "done" };
  if (s.total === 0) return { words: "Not started", tone: "locked" };
  return { words: `${s.approved} / ${s.total} approved`, tone: s.approved > 0 ? "progress" : "waiting" };
}

const OLD_WORDS: Record<DesignView["status"], { words: string; tone: Tone }> = {
  awaiting: { words: "Waiting", tone: "waiting" },
  approved: { words: "Approved", tone: "done" },
  "changes-requested": { words: "Modify requested", tone: "late" },
};

/** The client's approvals that are about money (the design-and-cost sheets and revised pricing): never on a site screen. */
const MONEY_ITEMS = new Set(["fa-pre-structure", "fa-post-structure", "fa-estimate"]);

/** The design sheets of a house, each design stage a small table; nothing for a draft. */
export function DesignSheets({ projectId }: { projectId: ProjectId }) {
  const firm = useFirm();
  const seesMoney = useSeesMoney();
  const p = firm.project(projectId);
  if (!p || p.phase === "draft") return null;
  // The Project Manager and the engineers read no money words, so the cost sheets are left out (F68).
  // A group left with nothing once they are out (the approvals, revised pricing) goes too.
  const stages = seesMoney
    ? firm.designStages(projectId)
    : firm.designStages(projectId).flatMap((s) => {
        const items = s.items.filter((item) => !MONEY_ITEMS.has(item.id));
        return items.length === 0 && s.items.length > 0 ? [] : [{ ...s, items }];
      });

  if (stages.every((s) => s.items.length === 0)) {
    const designs = firm.designs.filter((d) => d.projectId === projectId);
    return (
      <GlassTable<DesignView>
        caption="Design drawings"
        rows={designs}
        rowKey={(d) => d.designId}
        empty="No design drawings sent yet."
        chip={(d) => <StatusChip tone={OLD_WORDS[d.status].tone}>{OLD_WORDS[d.status].words}</StatusChip>}
        columns={[
          { label: "Drawing", cell: (d) => d.title },
          { label: "By", cell: (d) => <span className="font-normal">{d.by}</span> },
          { label: "Version", width: "w-24", cell: (d) => <span className="figure font-normal">v{d.version}</span> },
          { label: "Sent", width: "w-28", cell: (d) => <span className="font-normal">{dayWords(d.sentAt)}</span> },
          {
            label: "Status",
            phone: false,
            width: "w-44",
            cell: (d) => <StatusChip tone={OLD_WORDS[d.status].tone}>{OLD_WORDS[d.status].words}</StatusChip>,
          },
        ]}
      />
    );
  }

  return (
    <div className="grid gap-4">
      {stages.map((s, i) => {
        const chip = stageChip(s);
        return (
          <section key={s.stage} aria-label={s.label} className="grid gap-1.5">
            <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2">
              <h3 className="text-15 font-semibold text-ink">{`${i + 1}. ${s.label}`}</h3>
              <StatusChip tone={chip.tone}>{chip.words}</StatusChip>
            </header>
            {s.items.length === 0 ? (
              <Empty>Nothing uploaded yet.</Empty>
            ) : (
              <GlassTable<DesignItemView>
                caption={s.label}
                rows={s.items}
                rowKey={(item) => item.id}
                // The tables stand one above another: fixed widths give them one column grid.
                // Until the tab is 56rem wide (never beside the chat at 1440 px) the rows stay cards.
                wide="@4xl"
                fixed
                chip={(item) => <StatusChip tone={item.tone}>{item.statusWords}</StatusChip>}
                columns={[
                  { label: "Item", cell: (item) => <ItemName item={item} /> },
                  { label: "By", width: "w-36", cell: (item) => <span className="font-normal">{item.preparedByName}</span> },
                  {
                    label: "Version",
                    width: "w-20",
                    cell: (item) => <span className="figure font-normal">{item.version ? `v${item.version}` : "–"}</span>,
                  },
                  {
                    label: "Viewed",
                    width: "w-36",
                    cell: (item) =>
                      item.viewedAt ? (
                        <span className="font-normal">{formatStampShort(item.viewedAt)}</span>
                      ) : item.version ? (
                        <StatusChip tone="waiting">Not viewed</StatusChip>
                      ) : (
                        <span className="font-normal text-ink-soft">–</span>
                      ),
                  },
                  {
                    label: "Status",
                    width: "w-40",
                    phone: false,
                    cell: (item) => <StatusChip tone={item.tone}>{item.statusWords}</StatusChip>,
                  },
                  {
                    label: "Decided",
                    width: "w-36",
                    cell: (item) =>
                      item.decidedAt ? (
                        <span className="font-normal">{formatStampShort(item.decidedAt)}</span>
                      ) : (
                        <span className="font-normal text-ink-soft">–</span>
                      ),
                  },
                ]}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

function ItemName({ item }: { item: DesignItemView }) {
  return (
    <span className="grid min-w-0 gap-0.5">
      <span>{item.title}</span>
      <span className="text-13 font-normal text-ink-soft">{item.sheet}</span>
      {item.status === "modify" && item.comment && (
        <span className="max-w-72 text-13 font-normal italic text-ink-soft">&ldquo;{item.comment}&rdquo;</span>
      )}
    </span>
  );
}
