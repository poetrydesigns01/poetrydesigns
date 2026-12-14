/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { ProgrammeStrip } from "@/components/instruments/programme-strip";
import { staffViewerOf, useDemo, useFirm, type DemoSession, type DemoState } from "@/lib/demo-store";
import type { Firm, ProjectView } from "@/lib/firm";
import type { PersonId, ProjectId, StaffRole } from "@/lib/firm-data";
import { projectTitle } from "@/lib/project-label";

// The project chip in the board, just the project's name (its code for business development,
// as on its card on the Projects page); the list it opens shows each project's strip. It
// filters the registers, the counts and the board picture to one project, or shows them all.
// It always says the project whose card was picked. Since Poetry's 12 Dec asks the site's places
// (Today, Tasks, Drawings, My requests) list every house at once and carry no chip; the site's
// scope still names the house picked last, for the screens that look at one site.

/** The person signed in, as a role's screens see them; anyone else sees the role as its post's holder (staffViewerOf). */
export function viewerIdOf(role: StaffRole, session: DemoSession | null = null): PersonId {
  return staffViewerOf(role, session);
}

/**
 * The projects a person holds, in the order the firm lists them: `firm.assignedProjects`
 * (lib/hierarchy.ts), the one list the Projects page, this switch and the scope all read. The
 * head of a line, accounts and the admin hold every opened project; anyone else the ones given
 * to them. Drafts are never in it.
 */
export function projectsFor(role: StaffRole, person: PersonId, firm: Firm): ProjectView[] {
  return firm.assignedProjects(role, person);
}

/**
 * What the registers are filtered to: the project whose card was picked on the Projects page
 * (or in the switch), or all of them. The site is always looked at one project at a time, so
 * it has no "all": it falls back to the first site being built among the person's projects
 * ("all" only when they hold none).
 * Everyone else defaults to all. A scope left over from another person, or a project since
 * given to someone else, falls back the same way.
 */
export function scopeFor(
  role: StaffRole,
  person: PersonId,
  scope: DemoState["scope"],
  firm: Firm,
): ProjectId | "all" {
  const mine = projectsFor(role, person, firm);
  const chosen = scope[role];
  if (role === "site") {
    if (mine.some((p) => p.id === chosen)) return chosen as ProjectId;
    // With no site at all there is nothing to look at: "all", which every site screen reads as none.
    return (mine.find((p) => p.phase === "building") ?? mine[0])?.id ?? "all";
  }
  if (!chosen || chosen === "all") return "all";
  return mine.some((p) => p.id === chosen) ? chosen : "all";
}

/** The scope for a role as the current viewer sees it, for screens and the shell. */
export function useScope(role: StaffRole): ProjectId | "all" {
  const demo = useDemo();
  const firm = useFirm();
  return scopeFor(role, viewerIdOf(role, demo.session), demo.scope, firm);
}

export function ProjectSwitch({ role }: { role: StaffRole }) {
  const demo = useDemo();
  const firm = useFirm();
  const ref = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const person = viewerIdOf(role, demo.session);
  const mine = projectsFor(role, person, firm);
  const scope = scopeFor(role, person, demo.scope, firm);
  const current = scope === "all" ? null : (mine.find((p) => p.id === scope) ?? null);
  const allWords = role === "architect" ? "All my projects" : "All projects";

  // A menu is a passing thing: it is closed when this screen is hidden.
  useLayoutEffect(() => {
    const details = ref.current;
    return () => {
      if (details) details.open = false;
    };
  }, []);

  const close = (focus: boolean) => {
    if (ref.current) ref.current.open = false;
    if (focus) summaryRef.current?.focus();
  };

  const choose = (id: ProjectId | "all") => {
    demo.setScope(role, id);
    close(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key === "Escape" && ref.current?.open) {
      event.stopPropagation();
      close(true);
    }
  };

  // What the project's card called it: the code for business development, the name for the rest.
  const titleOf = (p: ProjectView) => projectTitle(p, role);
  const label = current ? titleOf(current) : `${allWords} (${mine.length})`;
  const short = current ? titleOf(current) : `All (${mine.length})`;

  return (
    <details ref={ref} className="min-w-0 max-lg:static lg:relative" onKeyDown={onKeyDown}>
      <summary
        ref={summaryRef}
        className="btn btn-quiet min-h-11 min-w-0 max-w-full cursor-pointer list-none gap-3 px-3 text-15 font-semibold max-[399px]:px-2! max-[359px]:px-1.5! max-[389px]:text-15! lg:min-h-12 lg:px-4 [&::-webkit-details-marker]:hidden"
        aria-label={`Projects: ${label}. Change`}
      >
        <span className="min-w-0 truncate lg:hidden">{short}</span>
        <span className="hidden min-w-0 truncate lg:inline">{label}</span>
      </summary>
      {/* On a phone the list opens under the board's whole first row, on its edges. */}
      <div className="glass-pop absolute top-full z-40 mt-2 p-1.5 text-ink max-lg:inset-x-0 lg:right-0 lg:w-[min(22rem,calc(100vw-32px))]">
        <p className="lettering px-2.5 pb-1 pt-1.5 text-ink-soft">Projects</p>
        <ul className="grid">
          {role !== "site" && (
            <li>
              <button
                type="button"
                aria-pressed={scope === "all"}
                onClick={() => choose("all")}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 text-left text-17 hover:bg-white/70 aria-pressed:bg-white/80 aria-pressed:font-semibold"
              >
                <span>{allWords}</span>
                <span className="lettering text-ink-soft">{mine.length}</span>
              </button>
            </li>
          )}
          {mine.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={scope === p.id}
                onClick={() => choose(p.id)}
                className="grid min-h-12 w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3 rounded-xl px-2.5 py-1.5 text-left hover:bg-white/70 aria-pressed:bg-white/80 aria-pressed:font-semibold"
              >
                <span aria-hidden="true">
                  <ProgrammeStrip cells={p.strip} size={40} label={p.stageWords} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-17">{titleOf(p)}</span>
                  <span className="lettering block font-normal text-ink-soft">{p.stageWords}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
