/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { stageChip } from "@/components/admin/admin-data";
import { Icon, Meter } from "@/components/admin/glass-kit";
import { Brand } from "@/components/brand";
import { PersonMenu } from "@/components/register/person-menu";
import { useStaffRole } from "@/components/register/staff-shell";
import { StatusChip } from "@/components/register/status-chip";
import { NotFoundCard } from "@/components/shared/not-found-card";
import { ProjectPicture } from "@/components/shared/project-tile";
import { ProjectWaiting } from "@/components/role-project/project-waiting";
import { useDemo, useFirm, useSeesClientChat, useSeesMoney, useSeesSiteFeed, useStoreReady } from "@/lib/demo-store";
import { instalmentsPaid } from "@/lib/money";
import { templateOf, type ProjectId, type StaffRole } from "@/lib/firm-data";
import { projectTitle } from "@/lib/project-label";
import { PROJECT_HREF, PROJECT_TAB_PATHS } from "@/lib/project-routes";
import { HOME_HREF, HOME_LABEL } from "@/lib/staff-routes";
import { canSeeMoney, seesSiteFeed } from "@/lib/visibility";
import { ProjectChatButton, ProjectChatPanel, rememberProjectTab } from "./chat-panel";
import { useProjectViewer } from "./viewer";

// The project record's frame: a glass header with the project's picture (the uploaded 3D
// elevation, else the house drawn), its name (business development reads its code), category,
// its stage, the specification it is built to (one line under the name, the sheet at
// /materials) and, for the roles that see money, how many instalments are paid ("Sign-up + 4 of
// 10 paid"), then one row of tabs. A tab a role may not open is not drawn. A draft shows how far
// its setting up has gone.
//
// One project structure for every role (Poetry, 19 Dec): a project card opens the project, its
// first tab is Project (the stages down the page, project-stages.tsx), and the way back is
// Projects. Each role's own content appears only inside the project. The tabs by role:
//
//   - site (the Project Manager and the site engineers): Project, Drawings
//   - architect and business development: Project, Drawings, Changes, Estimate, Team, Log
//   - finance: Project, Changes, Estimate, Team, Money, Log
//   - admin: Project, Drawings, Changes, Estimate, Team, Money, Log
//
// The Stages tab and the Specification sheet tab are gone, and no header has a map (the pin
// stays in the record and in BD's draft). An address of a tab that is not the site's (Estimate,
// Money, Log, Team, the old Designs; Changes for a site engineer) shows a plain "Not on your
// screens" card instead, so no money ever reaches a site screen. A stage's own screen
// (/stage/4) and the house's client changes (/changes) open for every role. "Waiting on you
// here" stands beside the name for the site and the architect. The tabs stand in one row of
// equal widths, filled for any count; in a narrow header the row scrolls sideways.
//
// The client chat sits beside every tab from 1280 px for those who are in it (the admin,
// business development, the house's architects); the site gets its photo updates there
// instead, and finance gets neither. Below 1280 px the button opens it as its own screen
// (/updates), which the frame shows with nothing around it.

type TabKey = "overview" | "drawings" | "changes" | "estimate" | "team" | "money" | "log";

type Tab = { key: TabKey; label: string; path: string };

/** What the server titles a project it does not know (app/staff/projects/[id]/layout.tsx). */
const UNKNOWN_TITLE = "Project";

const TAB_PATH: Record<TabKey, string> = {
  overview: PROJECT_TAB_PATHS.overview,
  drawings: PROJECT_TAB_PATHS.drawings,
  changes: PROJECT_TAB_PATHS.changes,
  estimate: PROJECT_TAB_PATHS.estimate,
  team: PROJECT_TAB_PATHS.team,
  money: PROJECT_TAB_PATHS.money,
  log: PROJECT_TAB_PATHS.log,
};

const TAB_LABEL: Record<TabKey, string> = {
  overview: "Project",
  drawings: "Drawings",
  changes: "Changes",
  estimate: "Estimate",
  team: "Team",
  money: "Money",
  log: "Log",
};

/** Each role's tabs, in order (Poetry, 19 Dec). Money is for finance and the admin (seesMoney). */
const ROLE_TABS: Record<StaffRole, TabKey[]> = {
  site: ["overview", "drawings"],
  architect: ["overview", "drawings", "changes", "estimate", "team", "log"],
  bd: ["overview", "drawings", "changes", "estimate", "team", "log"],
  finance: ["overview", "changes", "estimate", "team", "money", "log"],
  admin: ["overview", "drawings", "changes", "estimate", "team", "money", "log"],
};

/** The roles that read what waits on them here beside the project's name. */
function waitsInHeader(role: StaffRole): boolean {
  return role === "site" || role === "architect";
}

/**
 * The tab an address lies under, by the first part after the project's own: older addresses
 * (Stages, Programme, Hours, Designs, Pricing) light the tab that took them over. A stage's
 * screen and the specification sheet (opened from the header's line) light Project.
 */
function tabOfSegment(segment: string, role: StaffRole): TabKey | null {
  switch (segment) {
    case "":
    case "stages":
    case "programme":
    case "hours":
    case "stage":
    case "materials":
      return "overview";
    case "drawings":
    case "designs":
      return "drawings";
    case "changes":
      // The site has no Changes tab: it reaches a change from the stage, on the project screen.
      return role === "site" ? "overview" : "changes";
    case "estimate":
    case "pricing":
      return "estimate";
    case "team":
      return "team";
    case "money":
      return "money";
    case "log":
      return "log";
    default:
      return null;
  }
}

/**
 * The tabs the site may not open by address: each would show money or the office's records. Team
 * since 19 Dec (the site team is on the Project tab). A site engineer neither opens a client
 * change (he sees a held stage only as "On hold"); the house's Project Manager keeps it.
 */
const NOT_FOR_SITE = new Set(["estimate", "pricing", "money", "log", "designs", "team"]);
const NOT_FOR_SITE_ENGINEER = new Set([...NOT_FOR_SITE, "changes"]);
/**
 * The tabs that carry money, closed to whoever may not see it (an architect once Poetry turns
 * ARCHITECTS_SEE_MONEY off). Kept apart from the site's list: Team is not one of them.
 */
const MONEY_SEGMENTS = new Set(["estimate", "pricing", "money", "log", "designs"]);

/** Whether a role may open the Money tab. */
export function seesMoney(role: StaffRole): boolean {
  return role === "finance" || role === "admin";
}

export function ProjectFrame({ projectId, children }: { projectId: ProjectId; children: ReactNode }) {
  const firm = useFirm();
  const role = useStaffRole();
  const viewer = useProjectViewer();
  const pathname = usePathname();
  const onChat = pathname.startsWith(PROJECT_HREF.chat(projectId));
  // The server draws the page before it knows who is signed in, so the name waits for the tab's
  // session: business development must never see it flash before the code.
  const ready = useStoreReady();
  // Money and the client chat follow whoever signed in as well as the screen's role, so a site
  // screen never shows them whoever opens it.
  const signedInMoney = useSeesMoney();
  const moneyHere = signedInMoney && canSeeMoney(role);
  const clientChat = useSeesClientChat(projectId);
  const siteFeed = useSeesSiteFeed();
  // The draft lives in business development's area: only BD and the admin are let in there, so
  // only they get the link; everyone else reads who is setting the house up.
  const sessionRole = useDemo().session?.role;
  const opensDraft = ready && (sessionRole === "bd" || sessionRole === "admin");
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
  // The server titles a project it does not know (one added in this tab) "Project": once the tab
  // knows it, the browser tab names it as the page does (its code for business development), and
  // an id no project has reads "Project not found".
  const tabTitle = p ? projectTitle(p, role) : "Project not found";
  useEffect(() => {
    if (tabTitle === UNKNOWN_TITLE) return;
    const swap = () => {
      const now = document.title;
      if (now === UNKNOWN_TITLE || now.startsWith(`${UNKNOWN_TITLE} · `)) document.title = `${tabTitle}${now.slice(UNKNOWN_TITLE.length)}`;
    };
    swap();
    const watch = new MutationObserver(swap);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [tabTitle]);
  // The chat screen goes back to the tab it was opened from.
  useEffect(() => {
    if (!onChat) rememberProjectTab(projectId, pathname);
  }, [projectId, pathname, onChat]);
  // The way back: Projects, whose card opens this record, for every role.
  const home = { label: HOME_LABEL, href: HOME_HREF[role] };
  // An id no project has (one added in another tab, a mistyped link, a sample address after the
  // sample was cleared): a plain card and the way back, never the tabs of nothing.
  if (!p) return <NotFoundCard place="Project" words="This project is not in the portal" back={home} />;

  const base = PROJECT_HREF.project(p.id);
  const tabs: Tab[] = ROLE_TABS[role]
    .filter((key) => key !== "money" || (seesMoney(role) && signedInMoney))
    .filter((key) => signedInMoney || !MONEY_SEGMENTS.has(TAB_PATH[key].replace(/^\//, "").split("/")[0]))
    .map((key) => ({ key, label: TAB_LABEL[key], path: TAB_PATH[key] }));
  // The first part of the address after the project's own: "stage" for /stage/4.
  const segment = pathname.startsWith(`${base}/`) ? pathname.slice(base.length + 1).split("/")[0] : "";
  // Matched against every tab, so a tab this role may not open is never shown as another.
  const activeKey = tabOfSegment(segment, role);
  const active = tabs.find((t) => t.key === activeKey);
  // A site person who opens a tab that is not theirs by its address reads a card, never the tab:
  // by the screen's role and by whoever signed in, so a remembered role never opens them.
  const siteEngineer = role === "site" && !firm.isProjectManager(viewer.id);
  // A site person sees only the houses he is on or manages (Poetry, 19 Dec): another's, opened
  // by its address, is a card too, once the tab knows who is signed in (the admin viewing the
  // site's screens sees every house).
  const notMine = ready && role === "site" && sessionRole !== "admin" && !firm.mayActOnSite(p.id, viewer.id);
  const blocked =
    notMine ||
    (role === "site" && (siteEngineer ? NOT_FOR_SITE_ENGINEER : NOT_FOR_SITE).has(segment)) ||
    (!signedInMoney && MONEY_SEGMENTS.has(segment));
  const draft = p.phase === "draft";
  const title = projectTitle(p, role);
  // The specification the house is built to, one line under its name for every role (19 Dec).
  const sheet = draft ? null : firm.projectSheet(p.id);
  // The panel beside the tabs: the client chat for those in it, the site's photo updates for the
  // site (and the architects and admin, who may read them); finance has neither.
  const side = !draft && !notMine && (clientChat || (siteFeed && seesSiteFeed(role)));
  // On the Project tab the site and the architect read what waits on them here in the head
  // card, beside the name (17 Dec), where the board had room to spare.
  const waitingHere = !draft && waitsInHeader(role) && segment === "" && !blocked;
  // A stage's screen sits one level under the project: its way back is to the project, said once
  // here in the head card (the stage screen has no back link of its own).
  const back = segment === "stage" ? { label: title, href: base } : home;

  // The chat screen: only the chat, which brings its own way back.
  if (onChat && !draft) return <>{children}</>;

  // The draft this project is being set up from (its own, not a fixed one).
  const draftView = firm.draftOfProject(p.id);
  const category = templateOf(p.category).name;
  const stages = draft || !moneyHere ? [] : firm.payments(p.id);
  // The sign-up said apart from the ten instalments: "Sign-up + 4 of 10 paid".
  const paid = instalmentsPaid(stages);

  // How many instalments are paid, for those who see money. Beside "Waiting on you here" it
  // goes under the name, so what waits keeps the right of the board.
  const instalments = !draft && moneyHere && stages.length > 0 && (
    <div className="glass-inner hidden gap-2 p-3 sm:grid">
      <p className="flex items-baseline justify-between gap-3">
        <span className="lettering text-ink-soft">Instalments</span>
        <span className="figure text-15">{paid.words}</span>
      </p>
      <Meter value={(paid.paid + (paid.signUp ? 1 : 0)) / (paid.of + 1)} tone="done" label={`Instalments: ${paid.words}`} />
    </div>
  );

  return (
    // From 1280 px: the record on the left, the chat on the right, held in view.
    <div
      className={
        !side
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
            <Brand designs />
          </p>
          <PersonMenu role={role} variant="button" spread />
        </div>

        {/* Beside the chat, 1280 to 1439 px, the instalments go under the name so the name keeps its line. */}
        {/* Without the instalments (the site's screens), the name has the board to itself. */}
        {/* "Waiting on you here" stands beside the name whenever the card itself has the room
            (a container query, so the rail and the chat panel beside it both count), and under
            it when not; with nothing waiting it is not drawn and the name has the card. */}
        <header className="glass @container mt-2 p-4 sm:mt-3 sm:p-5 lg:mt-4">
          <div
            className={`grid gap-x-6 gap-y-2 ${
              waitingHere
                ? "@min-[34rem]:items-center @min-[34rem]:has-[>section]:grid-cols-[minmax(15.5rem,1fr)_minmax(16rem,1fr)] @min-[48rem]:has-[>section]:grid-cols-[minmax(17rem,1fr)_minmax(15rem,0.85fr)]"
                : stages.length > 0
                  ? "lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] lg:items-end xl:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)] xl:max-[1439px]:grid-cols-1"
                  : ""
            }`}
          >
            {/* The way back and, below 1280 px, the chat, across the top of the board. */}
            <div className="col-span-full flex items-center justify-between gap-2">
              <Link href={back.href} className="link inline-flex min-h-11 min-w-0 items-center gap-1.5 text-15 text-ink-soft">
                <Icon name="arrow" className="size-4 rotate-180" />
                <span className="truncate">{back.label}</span>
              </Link>

              {side && <ProjectChatButton projectId={p.id} />}
            </div>
            <div className="grid min-w-0 gap-2">
              <div className="flex items-center gap-3">
                <ProjectPicture
                  project={p}
                  thumbnail={firm.thumbnail(p.id)}
                  className={`w-16 shrink-0 sm:w-24 ${waitingHere ? "@min-[34rem]:@max-[48rem]:w-16!" : ""}`}
                />
                <h1
                  className={`display min-w-0 flex-1 text-balance break-words text-22 text-ink lg:text-32 ${
                    waitingHere ? "@min-[34rem]:@max-[48rem]:text-[1.625rem]" : ""
                  } ${ready ? "" : "invisible"}`}
                >
                  {title}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {ready && p.code && title !== p.code && <span className="glass-chip">{p.code}</span>}
                <span className="glass-chip">{category}</span>
                <StatusChip tone={draft ? "locked" : p.phase === "handed-over" ? "done" : "progress"}>
                  {draft ? "Draft" : stageChip(p)}
                </StatusChip>
              </div>
              {sheet?.specName && (
                <Link href={PROJECT_HREF.sheet(p.id)} className="link inline-flex min-h-9 items-center gap-1.5 self-start text-13 text-ink-soft">
                  <Icon name="file" className="size-3.5" />
                  Specification · {sheet.specName}
                  {sheet.specCode ? ` · ${sheet.specCode}` : ""}
                </Link>
              )}
              {waitingHere && instalments}
            </div>

            {!waitingHere && instalments}
            {waitingHere && <ProjectWaiting projectId={p.id} role={role} />}
          </div>
        </header>


        {draft ? (
          <>
            <section aria-label="Set up" className="glass mt-5 grid gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-17 font-semibold">Being set up</h2>
                {draftView && <StatusChip tone="waiting">{`${draftView.stepsDone} of 4 steps`}</StatusChip>}
              </div>
              {draftView && <Meter value={draftView.stepsDone / 4} tone="progress" label="Set-up steps done" />}
              {opensDraft ? (
                <p>
                  <Link href={draftView ? `/staff/bd/onboard/${draftView.id}` : "/staff/bd/onboard"} className="btn btn-glass min-h-11 px-4 text-15">
                    Open the draft
                  </Link>
                </p>
              ) : (
                <p className="text-15 text-ink-soft">Business development is setting this house up.</p>
              )}
            </section>
            {/* The tab still renders, out of sight, so the route keeps its page segment. */}
            <div hidden>{children}</div>
          </>
        ) : (
          <>
            {/* One row of equal-width tabs for every role and any count (19 Dec): each tab takes an
                equal share, so the row is always filled. Below about 40rem of nav (a container
                query, so the chat panel beside it counts) each tab keeps a minimum width and the
                row scrolls sideways. */}
            <nav aria-label="Project record" className="glass @container mt-4 rounded-3xl p-1">
              <ul className="project-tabs flex gap-0.5 overflow-x-auto overscroll-x-contain @max-[40rem]:snap-x">
                {tabs.map((t) => (
                  <li key={t.key} className="flex min-w-[6.5rem] flex-1 basis-0 snap-start @min-[40rem]:min-w-0">
                    <Link
                      href={`${base}${t.path}`}
                      aria-current={t === active ? "page" : undefined}
                      className="inline-flex min-h-11 w-full items-center justify-center whitespace-nowrap rounded-full px-2 text-15 text-ink hover:bg-white/60 aria-[current=page]:bg-rosewood aria-[current=page]:font-semibold aria-[current=page]:text-lime"
                    >
                      {t.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-5">{blocked ? (
              notMine ? (
                <NotOnYourScreens back={home} words="This house is not one of yours." />
              ) : (
                <NotOnYourScreens back={{ label: "Project", href: base }} />
              )
            ) : (
              children
            )}</div>
          </>
        )}
      </div>
      {side && <ProjectChatPanel projectId={p.id} />}
    </div>
  );
}

/**
 * What the site reads at the address of a tab that is not theirs (Estimate, Money, Log, Team):
 * one plain card and the way back to the project, never the tab underneath.
 */
function NotOnYourScreens({ back, words = "The office keeps this part of the project." }: { back: { label: string; href: string }; words?: string }) {
  return (
    <section className="glass grid justify-items-center gap-3 px-4 py-10 text-center" role="status">
      <span className="grid size-12 place-items-center rounded-full bg-ink/10 text-ink-soft" aria-hidden="true">
        <Icon name="lock" className="size-6" />
      </span>
      <h2 className="max-w-sm text-17 font-semibold text-ink">Not on your screens</h2>
      <p className="max-w-sm text-15 text-ink-soft">{words}</p>
      <Link href={back.href} className="btn btn-primary min-h-11 px-5 text-15">
        {back.label}
      </Link>
    </section>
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
/**
 * A tab that holds money (Estimate, Money): drawn only for whoever signed in may see money. The
 * frame already keeps the site out of these tabs; this holds even if a screen is reached another
 * way. The way back is the role's own Projects.
 */
export function MoneyOnly({ children }: { children: ReactNode }) {
  const sees = useSeesMoney();
  const role = useStaffRole();
  if (!sees) return <NotOnYourScreens back={{ label: HOME_LABEL, href: HOME_HREF[role] }} />;
  return <>{children}</>;
}
