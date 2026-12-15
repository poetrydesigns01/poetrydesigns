/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useScope, viewerIdOf } from "@/components/register/project-switch";
import { StaffBoard } from "@/components/register/staff-board";
import { EmptyCard } from "@/components/shared/empty-card";
import { onboardRowAction } from "@/components/project/onboard-rows";
import { taskActionFor } from "@/components/shared/task-action";
import { useDemo, useFirm, useReadiness } from "@/lib/demo-store";
import { emptyProjects } from "@/lib/empty-words";
import type { Firm, ProjectView } from "@/lib/firm";
import { todayBoard } from "@/lib/today-count";
import { MONEY_IN_HREF } from "@/lib/staff-routes";
import { LIST_WORDS } from "@/lib/words";
import { Icon, type IconName } from "./glass-kit";
import { portfolio, type Portfolio } from "./portfolio";
import { WaitingPanel } from "./today-desk";

// The admin's Today, and nothing else (step 1, D6): what waits on her, urgent first, then the
// firm's queues as plain links to where each is answered. When nothing waits it says "All
// clear" and nothing more. The projects table and the money tiles are gone: the projects are
// on the Projects page (cards, then the profit table), so the admin no longer reads the
// project list four times. The headline reads the signed-in admin's own first name.

export function AdminToday() {
  const firm = useFirm();
  const demo = useDemo();
  const scope = useScope("admin");
  const me = viewerIdOf("admin", demo.session);

  const opened = firm.projects.filter((p) => p.phase !== "draft");
  const live = opened.filter((p) => scope === "all" || p.id === scope);
  // "Generate the plan" for an opened project with none yet, then the exceptions and anything
  // else on her register, urgent first: the rows the rail's Today figure counts.
  const board = todayBoard(firm, "admin", me, scope);
  const ready = useReadiness();

  // No client has signed up yet: the one thing to do is finish setting up, so Today says how far
  // it has got and opens Setup, rather than "All clear" (F68).
  if (opened.length === 0 && board.count === 0) {
    const setupLeft = ready.total - ready.done;
    return (
      <>
        <StaffBoard place="Today" headline={setupLeft > 0 ? `Setup: ${ready.done} of ${ready.total} done` : board.headline} chip={false} />
        <EmptyCard
          {...emptyProjects(firm, "admin", me)}
          {...(setupLeft > 0 ? { action: { label: "Finish setup", href: "/staff/admin/setup" } } : {})}
          className="mt-6"
        />
      </>
    );
  }

  if (board.count === 0) return <StaffBoard place="Today" headline={board.headline} />;

  return (
    <>
      <StaffBoard place="Today" headline={board.headline} state={board.state || undefined} />

      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WaitingPanel items={board.items} scope={scope} title={LIST_WORDS.staff} action={(item) => onboardRowAction(firm, item, me) ?? taskActionFor(firm, item.id, me)} />
        <Queues projects={live} firm={firm} />
      </div>
    </>
  );
}

type Queue = { key: string; words: string; late?: string; icon: IconName; href: string };

/**
 * What waits on other people across the firm, each a link to where it is answered: the one
 * project's tab when only one project has it, else the Projects page, where each card carries
 * its markers. A queue with nothing in it is left out.
 */
function Queues({ projects, firm }: { projects: ProjectView[]; firm: Firm }) {
  const sum = portfolio(projects, firm);
  const each = projects.map((p) => ({ id: p.id, sum: portfolio([p], firm) }));
  // Across several projects, each queue opens its own list (F68): requests on procurement's
  // Requests, instalments on Money in; only approvals, which have no list of their own, open Projects.
  const hrefOf = (n: (s: Portfolio) => number, tab: string, across = "/staff/admin/projects") => {
    const holders = each.filter((x) => n(x.sum) > 0);
    return holders.length === 1 ? `/staff/projects/${holders[0].id}/${tab}` : across;
  };
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const queues = ([
    sum.approvals > 0 && {
      key: "approvals",
      words: `${plural(sum.approvals, "approval", "approvals")} with clients`,
      icon: "check" as const,
      // The client's design sheets sit at the top of the Drawings tab (Poetry, 12 Dec).
      href: hrefOf((s) => s.approvals, "drawings"),
    },
    sum.openRequests > 0 && {
      key: "requests",
      words: `${plural(sum.openRequests, "material request", "material requests")} open`,
      late: sum.lateRequests > 0 ? `${sum.lateRequests} late` : undefined,
      icon: "box" as const,
      href: hrefOf((s) => s.openRequests, "materials", "/staff/finance/requests"),
    },
    sum.dueStages > 0 && {
      key: "payments",
      words: `${plural(sum.dueStages, "instalment", "instalments")} due from clients`,
      late: sum.overdue > 0 ? `${sum.overdue} overdue` : undefined,
      icon: "rupee" as const,
      href: hrefOf((s) => s.dueStages, "money", MONEY_IN_HREF),
    },
  ] as (Queue | false)[]).filter((q): q is Queue => Boolean(q));
  if (queues.length === 0) return null;

  return (
    <nav aria-labelledby="admin-queues" className="grid content-start gap-2">
      <h2 id="admin-queues" className="px-1 text-17 font-semibold text-ink">
        Waiting on others
      </h2>
      <ul className="glass grid gap-1 p-2">
        {queues.map((q) => (
          <li key={q.key}>
            <Link href={q.href} className="glass-row flex min-h-11 items-center gap-3 px-3 py-2 text-15 text-ink">
              <Icon name={q.icon} className="size-4 shrink-0 text-ink-soft" />
              <span className="min-w-0 flex-1">
                {q.words}
                {q.late && <span className="late-text"> · {q.late}</span>}
              </span>
              <Icon name="arrow" className="size-4 shrink-0 text-ink-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
