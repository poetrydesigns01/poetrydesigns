/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { stageChip } from "@/components/admin/admin-data";
import { Icon, Meter } from "@/components/admin/glass-kit";
import { Brand } from "@/components/brand";
import { PersonMenu } from "@/components/register/person-menu";
import { todayPlace, useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { ProjectPicture } from "@/components/shared/project-tile";
import { projectOfDraft } from "@/lib/firm";
import { useFirm, useStoreReady } from "@/lib/demo-store";
import { instalmentsPaid } from "@/lib/money";
import { templateOf, type ProjectId, type StaffRole } from "@/lib/firm-data";
import { projectTitle } from "@/lib/project-label";
import { PROJECT_HREF, PROJECT_TAB_PATHS } from "@/lib/project-routes";
import { ProjectChatButton, ProjectChatPanel, rememberProjectTab } from "./chat-panel";

// The project record's frame: a glass header with the project's picture (the uploaded 3D
// elevation, else the house drawn), its name (business development reads its code), category,
// its stage and how many instalments are paid ("Sign-up + 4 of 10 paid"), then the row of tabs as glass pills. A
// tab a role may not open is not drawn. A draft shows how far its setting up has gone.
//
// The shared chat with the client sits beside every tab from 1280 px; below that the Chat
// button opens it as its own screen (/updates), which the frame shows with nothing around it.
// Revised pricing is part of the Estimate tab, and the client's requests sit inside each stage
// on the Stages tab (Poetry, 4 Dec).

type Tab = { label: string; path: string; roles?: StaffRole[] };

const TABS: Tab[] = [
  { label: "Overview", path: PROJECT_TAB_PATHS.overview },
  { label: "Stages", path: PROJECT_TAB_PATHS.stages },
  { label: "Designs", path: PROJECT_TAB_PATHS.designs },
  { label: "Drawings", path: PROJECT_TAB_PATHS.drawings },
  { label: "Materials", path: PROJECT_TAB_PATHS.materials },
  { label: "Estimate", path: PROJECT_TAB_PATHS.estimate },
  { label: "Team", path: PROJECT_TAB_PATHS.team },
  { label: "Money", path: PROJECT_TAB_PATHS.money, roles: ["finance", "admin"] },
  { label: "Log", path: PROJECT_TAB_PATHS.log },
];

/** Whether a role may open the Money tab. */
export function seesMoney(role: StaffRole): boolean {
  return role === "finance" || role === "admin";
}

export function ProjectFrame({ projectId, children }: { projectId: ProjectId; children: ReactNode }) {
  const firm = useFirm();
  const role = useStaffRole();
  const pathname = usePathname();
  const onChat = pathname.startsWith(PROJECT_HREF.chat(projectId));
  const navRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);
  // The server draws the page before it knows who is signed in, so the name waits for the tab's
  // session: business development must never see it flash before the code.
  const ready = useStoreReady();
  const p = firm.project(projectId);
  const name = p?.name ?? "";
  const code = p?.code ?? "";
  const byCode = projectTitle({ name, code }, role) !== name;
  // The browser tab too reads the code for business development. Its title comes from the
  // server (the project's name), and Next sets it again on each tab, so it is swapped whenever
  // the page writes it.
  useEffect(() => {
    if (!byCode || !name) return;
    const swap = () => {
      if (document.title.includes(name)) document.title = document.title.split(name).join(code);
    };
    swap();
    const watch = new MutationObserver(swap);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      watch.disconnect();
      if (document.title.includes(code)) document.title = document.title.split(code).join(name);
    };
  }, [byCode, name, code]);
  // The chat screen goes back to the tab it was opened from.
  useEffect(() => {
    if (!onChat) rememberProjectTab(projectId, pathname);
  }, [projectId, pathname, onChat]);
  // On a phone the open tab may sit past the edge of the scrolling row: bring it into view.
  useEffect(() => {
    const nav = navRef.current;
    const tab = activeRef.current;
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    const left = tab.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft;
    const right = left + tab.offsetWidth;
    if (left < nav.scrollLeft || right > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = Math.max(0, left - (nav.clientWidth - tab.offsetWidth) / 2);
    }
  }, [pathname]);
  if (!p) return null;

  const base = PROJECT_HREF.project(p.id);
  const tabs = TABS.filter((t) => !t.roles || t.roles.includes(role));
  // Matched against every tab, so a tab this role may not open is never shown as another.
  const active = TABS.find((t) => t.path !== "" && pathname.startsWith(`${base}${t.path}`)) ?? TABS[0];
  // The way back is the role's Today, where the project's rows are.
  const home = todayPlace(role);
  const draft = p.phase === "draft";
  const title = projectTitle(p, role);

  // The chat screen: only the chat, which brings its own way back.
  if (onChat && !draft) return <>{children}</>;

  // The draft this project is being set up from (its own, not a fixed one).
  const draftView = firm.drafts.find((d) => projectOfDraft(d.id) === p.id);
  const category = templateOf(p.category).name;
  const stages = draft ? [] : firm.payments(p.id);
  // The sign-up said apart from the ten instalments: "Sign-up + 4 of 10 paid".
  const paid = instalmentsPaid(stages);

  return (
    // From 1280 px: the record on the left, the chat on the right, held in view.
    <div
      className={
        draft
          ? undefined
          : "project-chat-layout xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start xl:gap-5 min-[1440px]:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]"
      }
    >
      <div className="min-w-0">
        {/* A phone has no rail: the wordmark and the person menu head the page, on the same
            rosewood strip that opens every other staff page, so moving from Today to a
            project keeps one header. */}
        <div className="glass glass-dark on-dark relative z-20 mt-3 flex items-center justify-between gap-2 px-4 pt-3 pb-2 lg:hidden">
          <p className="flex min-w-0">
            <Brand />
          </p>
          <PersonMenu role={role} variant="button" spread />
        </div>

        {/* Beside the chat, 1280 to 1439 px, the instalments go under the name so the name keeps its line. */}
        <header className="glass mt-2 grid gap-x-6 gap-y-2 p-4 sm:mt-3 sm:p-5 lg:mt-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] lg:items-end xl:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)] xl:max-[1439px]:grid-cols-1">
          {/* The way back and, below 1280 px, the chat, across the top of the board. */}
          <div className="col-span-full flex items-center justify-between gap-2">
            <Link href={home.href} className="link inline-flex min-h-11 min-w-0 items-center gap-1.5 text-15 text-ink-soft">
              <Icon name="arrow" className="size-4 rotate-180" />
              {home.label}
            </Link>
            {!draft && <ProjectChatButton projectId={p.id} />}
          </div>
          <div className="grid min-w-0 gap-2">
            <div className="flex items-center gap-3">
              <ProjectPicture project={p} thumbnail={firm.thumbnail(p.id)} className="w-16 shrink-0 sm:w-24" />
              <h1 className={`display min-w-0 flex-1 text-balance break-words text-22 text-ink lg:text-32 ${ready ? "" : "invisible"}`}>{title}</h1>
              {/* On a phone the map is one round button beside the name, not a line of its own. */}
              <a
                href={p.maps}
                target="_blank"
                rel="noreferrer"
                aria-label={`${title} on the map`}
                className="glass-inner grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-white/70 sm:hidden"
              >
                <Icon name="pin" className="size-5" />
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {ready && p.code && title !== p.code && <span className="glass-chip">{p.code}</span>}
              <span className="glass-chip">{category}</span>
              <StatusChip tone={draft ? "locked" : p.phase === "handed-over" ? "done" : "progress"}>
                {draft ? "Draft" : stageChip(p)}
              </StatusChip>
              <a
                href={p.maps}
                target="_blank"
                rel="noreferrer"
                className="link hidden min-h-11 items-center gap-1 px-1 text-13 text-ink-soft sm:inline-flex"
              >
                <Icon name="pin" className="size-3.5" />
                Map
              </a>
            </div>
          </div>

          {!draft && stages.length > 0 && (
            <div className="glass-inner hidden gap-2 p-3 sm:grid">
              <p className="flex items-baseline justify-between gap-3">
                <span className="lettering text-ink-soft">Instalments</span>
                <span className="figure text-15">{paid.words}</span>
              </p>
              <Meter value={(paid.paid + (paid.signUp ? 1 : 0)) / (paid.of + 1)} tone="done" label={`Instalments: ${paid.words}`} />
            </div>
          )}
        </header>

        {draft ? (
          <>
            <section aria-label="Set up" className="glass mt-5 grid gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-17 font-semibold">Being set up</h2>
                {draftView && <StatusChip tone="waiting">{`${draftView.stepsDone} of 4 steps`}</StatusChip>}
              </div>
              {draftView && <Meter value={draftView.stepsDone / 4} tone="progress" label="Set-up steps done" />}
              <p>
                <Link href={draftView ? `/staff/bd/onboard/${draftView.id}` : "/staff/bd/onboard"} className="btn btn-glass min-h-11 px-4 text-15">
                  Open the draft
                </Link>
              </p>
            </section>
            {/* The tab still renders, out of sight, so the route keeps its page segment. */}
            <div hidden>{children}</div>
          </>
        ) : (
          <>
            {/* A phone scrolls the row sideways inside itself; from 768 px the pills wrap. Beside the
                chat (1280 to 1439 px) the pills sit closer, so all nine keep one line. */}
            <nav
              ref={navRef}
              aria-label="Project record"
              className="glass mt-4 overflow-x-auto rounded-3xl p-1 [scrollbar-width:none] md:overflow-visible [&::-webkit-scrollbar]:hidden"
            >
              <ul className="flex min-w-max gap-1 md:min-w-0 md:flex-wrap xl:gap-0.5 min-[1440px]:gap-1">
                {tabs.map((t) => (
                  <li key={t.label}>
                    <Link
                      ref={t === active ? activeRef : undefined}
                      href={`${base}${t.path}`}
                      aria-current={t === active ? "page" : undefined}
                      className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-15 text-ink xl:px-2 min-[1440px]:px-3 hover:bg-white/60 aria-[current=page]:bg-rosewood aria-[current=page]:font-semibold aria-[current=page]:text-lime"
                    >
                      {t.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-5">{children}</div>
          </>
        )}
      </div>
      {!draft && <ProjectChatPanel projectId={p.id} />}
    </div>
  );
}

/** What a role that may not see the money reads on the Money tab. */
export function NotForRole({ children }: { children: string }) {
  return (
    <p className="glass flex items-center gap-2 p-4 text-15 text-ink-soft">
      <Icon name="lock" />
      {children}
    </p>
  );
}
