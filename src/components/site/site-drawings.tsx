/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId } from "react";
import { useScope } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { useDemo, useFirm, useViewer } from "@/lib/demo-store";
import type { DrawingStageGroup } from "@/lib/drawings";
import type { PersonId } from "@/lib/firm-data";
import { DrawingRow, GateBlock, MyFlags, PHONE_NOTE } from "./drawings";
import { PanelHead, ProgressBar } from "./site-kit";
import { sitesFor } from "./site-words";
import "./site.css";
import { EmptyCard } from "@/components/shared/empty-card";
import { emptyPlace, emptyProjects } from "@/lib/empty-words";

// One site's drawings, for the Project Manager and its site engineers: the revisions to receive, the work waiting on
// drawings, the flags he raised, then every drawing by construction stage. A link may name
// the site (?project=bhat).

function StageGroup({ group, person }: { group: DrawingStageGroup; person: PersonId }) {
  const id = useId();
  const c = group.counts;
  return (
    <section className="glass-strong p-1.5 sm:p-2" aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pt-2 pb-1.5">
        <h3 id={id} className="text-17 font-semibold text-ink">
          {group.label}
        </h3>
        {c.overdue > 0 ? (
          <StatusChip tone="late">{c.overdue} late</StatusChip>
        ) : group.afterStage !== null && c.done === 0 ? (
          <StatusChip tone="locked">{`After stage ${group.afterStage}`}</StatusChip>
        ) : (
          <StatusChip tone={c.done === c.total ? "done" : "progress"}>
            {c.done}/{c.total} received
          </StatusChip>
        )}
      </div>
      <ul className="grid gap-1.5">
        {group.drawings.map((d) => (
          <DrawingRow key={d.id} d={d} person={person} receive={false} />
        ))}
      </ul>
    </section>
  );
}

export function SiteDrawings() {
  const demo = useDemo();
  const firm = useFirm();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const me = useViewer("site");
  const scope = useScope("site");
  const receiveId = useId();
  const waitId = useId();
  const allId = useId();

  // Every project he holds has a drawing list, a house still in design too; with none picked
  // it is the first site being built.
  const held = firm.assignedProjects("site", me.id);
  const sites = sitesFor(firm, me.id);
  const asked = params.get("project");
  const askedSite = held.find((p) => p.id === asked);

  // A link may name the site: make it the board's project, then drop it from the address
  // (keeping any #drawing) so the board's project pill decides from here on.
  useEffect(() => {
    if (!askedSite) return;
    if (scope !== askedSite.id) demo.setScope("site", askedSite.id);
    router.replace(`${pathname}${window.location.hash}`, { scroll: false });
  }, [askedSite, scope, demo, router, pathname]);

  const project = askedSite ?? held.find((p) => p.id === scope) ?? sites[0];
  const register = project ? firm.projectDrawings(project.id) : null;

  if (!project || !register || register.counts.total === 0) {
    return (
      <div className="site-screen">
        <StaffBoard place="Drawings" headline={project?.name ?? "Drawings"} chip={Boolean(project)} />
        <EmptyCard {...(project ? emptyPlace(firm, "/staff/site/drawings") : emptyProjects(firm, "site", me.id))} />
      </div>
    );
  }

  const mine = firm.siteDrawingsFor(me.id);
  const toReceive = mine.toReceive.filter((d) => d.projectId === project.id);
  const gated = mine.gated.filter((g) => g.projectId === project.id);
  const flags = mine.flags.filter((f) => f.projectId === project.id);
  const c = register.counts;

  return (
    <div className="site-screen">
      <StaffBoard
        place="Drawings"
        headline={project.name}
        state={toReceive.length > 0 ? `${toReceive.length} to receive` : undefined}
        picture={
          <div className="grid w-full gap-2">
            <div className="flex items-end justify-between gap-3">
              <p className="figure text-32 leading-none">
                {c.done}
                <span className="text-17">/{c.total}</span>
              </p>
              <p className="lettering text-lime/75">Received</p>
            </div>
            <ProgressBar value={c.total > 0 ? (c.done / c.total) * 100 : 0} dark label="Drawings received" />
          </div>
        }
      />

      {toReceive.length > 0 && (
        <section className="glass p-2 sm:p-3" aria-labelledby={receiveId}>
          <PanelHead id={receiveId} title="To receive" icon="sheet" count={toReceive.length} />
          <ul className="grid gap-1.5">
            {toReceive.map((d) => (
              <DrawingRow key={d.id} d={d} person={me.id} />
            ))}
          </ul>
          <p className="px-2 pt-2 text-13 text-ink-soft">{PHONE_NOTE}</p>
        </section>
      )}

      {gated.length > 0 && (
        <section className="glass p-2 sm:p-3" aria-labelledby={waitId}>
          <PanelHead id={waitId} title="Waiting on drawings" icon="lock" count={gated.length} />
          <ul className="grid gap-3">
            {gated.map((g) => (
              <li key={g.taskId} className="grid gap-1.5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-15 font-semibold text-ink">
                  {g.title}
                  <span className="text-13 font-normal text-ink-soft">Stage {g.milestone}</span>
                  {g.locked && <StatusChip tone="locked">Locked</StatusChip>}
                </p>
                <GateBlock gate={g.gate} person={me.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <MyFlags id="flags" flags={flags} person={me.id} />

      <section className="grid gap-2" aria-labelledby={allId}>
        <div className="glass px-2 py-1 sm:px-3">
          <PanelHead id={allId} title="All drawings" icon="sheet" count={c.total}>
            {c.overdue > 0 && <StatusChip tone="late">{c.overdue} late</StatusChip>}
          </PanelHead>
          {/* Each drawing's days follow the plot band. */}
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 pb-2 text-13 text-ink-soft">
            {register.bandMissing || register.plotArea === null ? (
              <span className="late-text">Plot area not entered</span>
            ) : (
              <span>
                Plot <span className="figure text-ink">{register.plotArea.toLocaleString("en-IN")}</span> sq ft
              </span>
            )}
            <span className="glass-chip">{`Days for ${register.bandLabel}`}</span>
          </p>
        </div>
        {register.stages
          .filter((s) => s.drawings.length > 0)
          .map((s) => (
            <StageGroup key={s.no} group={s} person={me.id} />
          ))}
      </section>
    </div>
  );
}
