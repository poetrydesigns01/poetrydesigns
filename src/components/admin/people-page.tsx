/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { InviteCard, InviteStatus } from "@/components/invite/invite-card";
import { Chip, ChipGroup, field } from "@/components/register/chips";
import { Field } from "@/components/register/field";
import { viewerIdOf } from "@/components/register/project-switch";
import { usePause } from "@/components/register/recording-pause";
import { StaffBoard } from "@/components/register/staff-board";
import { StatusChip } from "@/components/register/status-chip";
import { useShowsScores, useShowsSiteScores } from "@/components/score/score-kit";
import { useDemoState } from "@/lib/demo-core";
import { useDemo, useFirm, type NewEvent } from "@/lib/demo-store";
import { inviteStatusWords } from "@/lib/clean-start";
import { postHolderId, SITE_ROLE_WORDS, type Person, type PersonId, type ProjectId, type StaffRole } from "@/lib/firm-data";
import { listWords } from "@/lib/format";
import { lastSignedInWords, sessionWords, SESSIONS_SHOWN } from "@/lib/sign-ins";
import { DEACTIVATE_PROBLEM_WORDS, deactivateProblem, handOverWords, holdingsOf, takersOf, type HoldKind } from "@/lib/leaving";
import { peopleGroupOf, POST_ROLE, POST_TITLES, postsOf, titleOf } from "@/lib/posts";
import { FINANCE_AREA, PEOPLE_GROUPS, type PeopleGroup } from "@/lib/words";
import { peopleOf, ROLE_GROUP, ROLE_TEAM, roleChangeWords, STAFF_ROLES, type PersonView } from "./admin-data";
import { AddPerson } from "./add-person";
import { DeactivateFields } from "./deactivate-fields";
import { Count, Icon, Initials, Panel, ROW_ACTION, Segments } from "./glass-kit";
import { PostsPanel } from "./posts-panel";

// Everyone who uses the portal, filtered by role. Each staff row has one action, "Change":
// role, senior or junior, a project or team, Project Head, deactivation. The accountant's
// work follows the Accountant post (Posts), so there is no separate finance access to give;
// a role change that would leave a post with someone outside its role is refused.
// Every change asks for a reason, waits five seconds, and is logged. Nobody is deleted.
// Deactivate lists what the person holds (houses, posts, open work) and asks who takes each
// part; the one confirm hands it over and switches their sign-in off. The admin cannot
// deactivate herself, and the last active admin cannot be deactivated.
// The site team is the Project Manager and the site engineers under him: each row reads its
// own title, a site engineer says who he reports to, and a new person on that team is a project
// engineer. Staff are grouped as the firm works: business development, architects, site,
// procurement, accounts (the accountant, not under procurement) and admin; then clients. A person with a score shows it as a chip: the drawing score of an architect, the
// delay score of the site team (the admin's screen; never for a junior architect or a project
// engineer signed in on it).

type Action = "role" | "level" | "team" | "head" | "active";

/** The groups People lists, in order: the staff groups, then clients. */
type Group = PeopleGroup | "Clients";
const GROUP_ORDER: Group[] = [...PEOPLE_GROUPS, "Clients"];
const groupOf = (p: Pick<Person, "role" | "access">): Group => (p.role === "client" ? "Clients" : peopleGroupOf(p));

/** The title that goes with a role and seniority, until the person's own is set. */
function titleFor(role: StaffRole, senior: boolean): string {
  switch (role) {
    case "bd":
      return senior ? "Business development" : "Business executive";
    case "architect":
      return senior ? "Senior architect" : "Junior architect";
    case "site":
      // The Project Manager is one person; anyone else on the site team is a site engineer.
      return SITE_ROLE_WORDS.engineer;
    case "finance":
      // The procurement lead is a post (People > Posts), not a title that comes with seniority.
      return senior ? "Procurement, senior" : "Procurement executive";
    case "admin":
      return "Admin";
  }
}

const ROLE_WORD: Record<StaffRole, string> = {
  bd: "Business development",
  architect: "Architect",
  site: SITE_ROLE_WORDS.engineer,
  finance: FINANCE_AREA,
  admin: "Admin",
};

type GroupFilter = Group | "all";

/** A group's word on the filter. */
const GROUP_SHORT: Record<Group, string> = {
  "Business development": "BD",
  Architects: "Architects",
  Site: SITE_ROLE_WORDS.team,
  Procurement: "Procurement",
  Accounts: "Accounts",
  Admin: "Admin",
  Clients: "Clients",
};

/** Who is signed in as the admin: the viewer of every score and the sender of every invite. */
function useAdmin(): PersonId {
  const demo = useDemo();
  return viewerIdOf("admin", demo.session);
}

/** A person's score as a chip, for those who have one and a viewer who may see it. */
function ScoreChip({ person }: { person: PersonView }) {
  const firm = useFirm();
  const admin = useAdmin();
  const drawings = useShowsScores(admin);
  const delays = useShowsSiteScores(admin);
  if (!person.active) return null;
  if (person.role === "architect" && drawings) {
    const s = firm.architectScore(person.id);
    // A new architect reads "New" until enough drawings are counted, never "100 of 100".
    if (s.band === "new") return <StatusChip tone={s.tone}>Drawings {s.scoreWords}</StatusChip>;
    return (
      <StatusChip tone={s.tone}>
        Drawings <span className="figure">{s.scoreWords}</span>
        <span className="sr-only"> of 100, {s.bandWords}</span>
      </StatusChip>
    );
  }
  if (person.role === "site" && delays) {
    const s = firm.siteScoreFor(admin, person.id);
    if (!s || s.sites === 0) return null;
    return (
      <StatusChip tone={s.tone}>
        Delays <span className="figure">{s.score}</span>
        <span className="sr-only"> of 100, {s.bandWords}</span>
      </StatusChip>
    );
  }
  return null;
}

export function PeoplePage() {
  const demo = useDemo();
  const firm = useFirm();
  const [adding, setAdding] = useState(false);
  const [group, setGroup] = useState<GroupFilter>("all");
  const people = useMemo(() => peopleOf(firm, demo.events), [firm, demo.events]);
  const groups = GROUP_ORDER.filter((g) => people.some((p) => groupOf(p) === g));
  const shown = people
    .filter((p) => group === "all" || groupOf(p) === group)
    .sort((a, b) => GROUP_ORDER.indexOf(groupOf(a)) - GROUP_ORDER.indexOf(groupOf(b)) || Number(b.active) - Number(a.active));
  const active = people.filter((p) => p.active && p.role !== "client").length;
  const clients = people.filter((p) => p.role === "client").length;

  return (
    <>
      <StaffBoard
        place="People"
        headline={`${active} staff, ${clients} ${clients === 1 ? "client" : "clients"}`}
        primary={{ label: adding ? "Close" : "Add person", onClick: () => setAdding((a) => !a) }}
        chip={false}
      />
      <div className="mt-6 grid gap-5">
        {adding && <AddPerson onClose={() => setAdding(false)} />}
        <PostsPanel />
        <Segments<GroupFilter>
          label="Group"
          value={group}
          onChange={setGroup}
          scroll
          options={[
            { id: "all", label: "All", count: people.length },
            ...groups.map((g) => ({ id: g, label: GROUP_SHORT[g], count: people.filter((p) => groupOf(p) === g).length })),
          ]}
        />
        <Panel title={group === "all" ? "Everyone" : group} aside={<Count n={shown.length} />} strong>
          {group === "Clients" && (
            <p className="px-1 pb-3 text-15 text-ink-soft">A client gets a sign-in when her project opens. Send the invite from her row.</p>
          )}
          <ul className="grid gap-1">
            {shown.map((p) => (
              <PersonRow key={p.id} person={p} />
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

/**
 * Whether someone has signed in, from their invite (made in this tab) or, for the sample's
 * clients, the day the record says they first did: "Signed in 4 Dec · Resend" or the chip alone.
 * A new invite for someone who already signs in (a forgotten password) does not undo that.
 */
function SignInStatus({ person }: { person: PersonView }) {
  const firm = useFirm();
  const invite = firm.inviteOf(person.id);
  const on = firm.signedInOn(person.id);
  // Logins tracked (Poetry, 19 Dec): the newest sign-in in this tab's record, for the staff.
  const sessions = person.role === "client" ? [] : firm.signInsOf(person.id);
  if (sessions.length > 0) return <span className="glass-chip chip-done">{lastSignedInWords(sessions, firm.today)}</span>;
  if (invite && (invite.signedInAt || !on)) return <InviteStatus personId={person.id} />;
  if (on) return <span className="glass-chip chip-done">{inviteStatusWords(on)}</span>;
  return person.role === "client" ? <span className="glass-chip chip-waiting">No invite yet</span> : null;
}

/** The last five sign-ins under an opened row, "Wed 17 Dec · 08:21 – 18:04" (logins tracked, 19 Dec). */
function LastSessions({ personId }: { personId: PersonId }) {
  const firm = useFirm();
  const sessions = firm.signInsOf(personId).slice(0, SESSIONS_SHOWN);
  if (sessions.length === 0) return null;
  return (
    <div className="glass-inner grid gap-1 px-4 py-3">
      <p className="lettering text-ink-soft">Last sign-ins</p>
      <ul className="grid gap-0.5 text-13 text-ink">
        {sessions.map((s) => (
          <li key={s.at}>{sessionWords(s)}</li>
        ))}
      </ul>
    </div>
  );
}

/** The invite under a row: made now (after the pause) for someone who has none, then the card. */
function InvitePanel({ person }: { person: PersonView }) {
  const firm = useFirm();
  const demo = useDemo();
  const pause = usePause();
  const make = useRef<HTMLButtonElement>(null);
  if (firm.inviteOf(person.id)) return <InviteCard personId={person.id} />;
  return (
    <div className="glass-inner grid gap-3 p-4">
      <p className="text-15 text-ink">
        {person.first} has no invite link yet. Make one, then send it on WhatsApp or by email.
      </p>
      <div>
        <button
          ref={make}
          type="button"
          className="btn btn-primary min-h-11 px-4 text-15"
          aria-disabled={pause.pending ? true : undefined}
          onClick={() => {
            if (pause.pending) return;
            pause.start({ what: `An invite link for ${person.name}`, origin: make.current, commit: () => demo.inviteLink(person.id) });
          }}
        >
          Make the invite link
        </button>
      </div>
    </div>
  );
}

function PersonRow({ person }: { person: PersonView }) {
  const firm = useFirm();
  const [open, setOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const pause = usePause();
  // A site engineer reports to the Project Manager.
  const reportsTo = person.lead ? firm.person(person.lead) : undefined;
  const rowId = `person:${person.id}`;
  const staff = person.role !== "client";
  const heads = person.projects.filter((p) => p.head);
  const others = person.projects.filter((p) => !p.head);
  // The posts they hold, unless their title already says it.
  const posts = staff ? postsOf(firm, person.id).filter((post) => POST_TITLES[post] !== titleOf(person)) : [];
  // The invite is offered to every client, and to staff who were sent one (added here).
  const invitable = person.active && (!staff || !!firm.inviteOf(person.id));

  const close = () => {
    if (pause.pending?.rowId === rowId) pause.cancel();
    setOpen(false);
  };

  return (
    <li className={`glass-row grid gap-3 px-3 py-3 ${person.active ? "" : "opacity-70"}`} data-row-id={rowId}>
      {/* On a phone the row's buttons sit at the top right of the name, the chips under
          both; from 768 px name, chips and buttons stand in one line. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          <Initials name={person.name} />
          <span className="grid min-w-0">
            <span className="truncate text-15 font-semibold">{person.active ? person.name : <s>{person.name}</s>}</span>
            <span className="truncate text-13 text-ink-soft">
              {staff ? titleOf(person) || ROLE_GROUP[person.role] : person.phone || person.email || ROLE_GROUP.client}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap justify-end gap-1 justify-self-end md:order-last">
          {invitable && (
            <button
              type="button"
              className={ROW_ACTION}
              aria-expanded={inviting}
              aria-label={inviting ? `Close the invite for ${person.name}` : `Invite for ${person.name}`}
              onClick={() => setInviting((v) => !v)}
            >
              <Icon name="users" />
              {inviting ? "Close" : "Invite"}
            </button>
          )}
          {staff && (
            <button
              type="button"
              className={ROW_ACTION}
              aria-expanded={open}
              aria-label={open ? `Close changes for ${person.name}` : `Change ${person.name}`}
              onClick={() => (open ? close() : setOpen(true))}
            >
              <Icon name="pencil" />
              {open ? "Close" : "Change"}
            </button>
          )}
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-1.5 empty:hidden md:col-span-1">
          {!person.active && <StatusChip tone="locked">Deactivated</StatusChip>}
          {posts.map((post) => (
            <span key={post} className="glass-chip chip-progress">
              {POST_TITLES[post]}
            </span>
          ))}
          {staff && <span className="glass-chip">{person.senior ? "Senior" : "Junior"}</span>}
          {staff && reportsTo && <span className="glass-chip">Under {reportsTo.first}</span>}
          <ScoreChip person={person} />
          {person.access.includes("finance") && <StatusChip tone="done">Finance access</StatusChip>}
          {/* One count per kind; the full list is in the Change panel and the tooltip. */}
          {heads.length > 0 && (
            <span className="glass-chip chip-progress" title={heads.map((p) => p.name).join(", ")}>
              Head · {heads.length}
              <span className="sr-only">: {listWords(heads.map((p) => p.name))}</span>
            </span>
          )}
          {others.length === 1 && <span className="glass-chip">{others[0].name}</span>}
          {others.length > 1 && (
            <span className="glass-chip" title={others.map((p) => p.name).join(", ")}>
              {others.length} {staff ? "projects" : "houses"}
              <span className="sr-only">: {listWords(others.map((p) => p.name))}</span>
            </span>
          )}
          {person.onboarded > 0 && <span className="glass-chip">{person.onboarded} onboarded</span>}
          {person.active && <SignInStatus person={person} />}
        </div>
      </div>
      {inviting && invitable && <InvitePanel person={person} />}
      {open && staff && <LastSessions personId={person.id} />}
      {open && staff && <PersonChanges person={person} rowId={rowId} pause={pause} onDone={() => setOpen(false)} />}
    </li>
  );
}

function PersonChanges({
  person,
  rowId,
  pause,
  onDone,
}: {
  person: PersonView;
  rowId: string;
  pause: ReturnType<typeof usePause>;
  onDone: () => void;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const ids = useId();
  const admin = useAdmin();
  const role = person.role as StaffRole;
  const live = firm.projects.filter((p) => p.phase !== "draft");
  // A senior architect on a project's team who is not its head can be made its Project Head.
  const headable =
    role === "architect" && person.senior && person.active
      ? live.filter((p) => p.team.head !== person.id && p.team.architects.includes(person.id))
      : [];
  const teamable = live.filter(
    (p) =>
      p.team.head !== person.id &&
      !p.team.architects.includes(person.id) &&
      !p.team.engineers.includes(person.id) &&
      !p.team.procurement.includes(person.id),
  );

  const actions: { id: Action; label: string }[] = [
    { id: "role", label: "Change role" },
    { id: "level", label: person.senior ? "Mark junior" : "Mark senior" },
    ...(teamable.length > 0 ? [{ id: "team" as const, label: "Add to project or team" }] : []),
    ...(headable.length > 0 ? [{ id: "head" as const, label: "Make Project Head" }] : []),
    { id: "active", label: person.active ? "Deactivate" : "Reactivate" },
  ];

  const [action, setAction] = useState<Action | null>(null);
  const [toRole, setToRole] = useState<StaffRole | null>(null);
  const [team, setTeam] = useState<"Studio" | "Site" | "Procurement">(
    role === "site" ? "Site" : role === "finance" ? "Procurement" : "Studio",
  );
  const [sites, setSites] = useState<ProjectId[]>([]);
  const [head, setHead] = useState<ProjectId | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  // Deactivating: why it cannot be done (yourself, the last admin), else what they hold and who takes it.
  const events = useDemoState().events;
  const leaving = action === "active" && person.active;
  const blocked = leaving ? deactivateProblem(firm, person.id, admin) : null;
  const holdings = useMemo(() => (leaving && !blocked ? holdingsOf(firm, events, person.id) : []), [leaving, blocked, firm, events, person.id]);
  const [picked, setPicked] = useState<Partial<Record<HoldKind, PersonId>>>({});
  const [tried, setTried] = useState(false);
  const takers = takersOf(holdings, picked);
  // One tap usually does it: the person picked also takes every other part still open that they can.
  const pickTaker = (kind: HoldKind, to: PersonId) => {
    const next = { ...picked, [kind]: to };
    for (const h of holdings) {
      if (!takersOf([h], next)[h.kind] && h.candidates.some((c) => c.id === to)) next[h.kind] = to;
    }
    setPicked(next);
    setError("");
  };

  const needsReason = action !== null && action !== "team";
  const toggleSite = (id: ProjectId) =>
    setSites((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  /** The change as one sentence, read back while it is filled in. */
  function readBack(): string {
    switch (action) {
      case "role":
        return toRole ? `Move ${person.name} to ${ROLE_GROUP[toRole]}.` : `Choose ${person.first}'s new role.`;
      case "level":
        return `Mark ${person.name} ${person.senior ? "junior" : "senior"}.`;
      case "team":
        return `Add ${person.name} to ${team}${
          sites.length > 0 ? ` for ${listWords(sites.map((id) => firm.project(id)?.name ?? id))}` : ""
        }.`;
      case "head": {
        const p = head ? firm.project(head) : undefined;
        return p
          ? `Make ${person.name} Project Head of ${p.name} in place of ${firm.person(p.team.head)?.name ?? p.team.head}.`
          : "Choose the project.";
      }
      case "active":
        return person.active
          ? [`Deactivate ${person.name}.`, handOverWords(firm, holdings, takers), "Their entries stay in the record."].filter(Boolean).join(" ")
          : `Reactivate ${person.name}.`;
      default:
        return "";
    }
  }

  function eventOf(why: string): NewEvent | string {
    switch (action) {
      case "role": {
        if (!toRole) return "Choose the new role.";
        // A post needs its role (the Accountant is in finance): hand the post on first.
        const stranded = postsOf(firm, person.id).filter((post) => POST_ROLE[post] !== toRole);
        if (stranded.length > 0)
          return `${person.first} holds the ${listWords(stranded.map((post) => POST_TITLES[post]))} post. Give it to someone else under Posts first.`;
        return {
          kind: "person.changed",
          person: person.id,
          change: roleChangeWords(person.name, person.role, toRole),
          reason: why,
          // Moved onto the site team, he works under the Project Manager.
          patch: {
            role: toRole,
            title: titleFor(toRole, person.senior),
            teams: [ROLE_TEAM[toRole]],
            ...(toRole === "site" ? { lead: postHolderId("projectManager") ?? undefined } : {}),
          },
          by: admin,
        };
      }
      case "level":
        return {
          kind: "person.changed",
          person: person.id,
          change: `Marked ${person.name} ${person.senior ? "junior" : "senior"}.`,
          reason: why,
          patch: { senior: !person.senior },
          by: admin,
        };
      case "team":
        if (sites.length === 0) return "Choose at least one project.";
        return { kind: "member.added", team, personId: person.id, sites, by: admin };
      case "head": {
        const p = head ? firm.project(head) : undefined;
        if (!p) return "Choose the project.";
        return { kind: "head.changed", projectId: p.id, from: p.team.head, to: person.id, reason: why, by: admin };
      }
      case "active":
        return {
          kind: "person.changed",
          person: person.id,
          change: `${person.active ? "Deactivated" : "Reactivated"} ${person.name}.`,
          reason: why,
          patch: { active: !person.active },
          by: admin,
        };
      default:
        return "Choose a change first.";
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pause.pending !== null) return;
    const why = reason.trim();
    if (needsReason && !why) {
      setError("Write the reason. It is kept in the log.");
      return;
    }
    if (leaving) {
      if (blocked) return;
      if (holdings.some((h) => !takers[h.kind])) {
        setTried(true);
        setError(DEACTIVATE_PROBLEM_WORDS.taker);
        return;
      }
      setError("");
      pause.start({
        what: readBack(),
        commit: () => {
          // The hand-over and the deactivation, recorded together.
          const result = demo.deactivatePerson(person.id, { reason: why, takers }, admin);
          if (!result.ok) {
            setError(DEACTIVATE_PROBLEM_WORDS[result.reason]);
            return;
          }
          setAction(null);
          setReason("");
          onDone();
        },
      });
      return;
    }
    const next = eventOf(why);
    if (typeof next === "string") {
      setError(next);
      return;
    }
    setError("");
    pause.start({
      what: readBack(),
      commit: () => {
        demo.record(next);
        setAction(null);
        setReason("");
        onDone();
      },
    });
  };

  const pick = (id: Action) => {
    setAction(id);
    setError("");
  };

  return (
    <form
      onSubmit={submit}
      className="glass-inner grid gap-4 p-4"
      aria-label={`Change ${person.name}`}
    >
      {person.projects.length > 0 && (
        <ul aria-label="Projects" className="flex flex-wrap gap-1.5">
          {person.projects.map((p) => (
            <li key={p.id} className={`glass-chip ${p.head ? "chip-progress" : ""}`}>
              {p.head ? `Head, ${p.name}` : p.name}
            </li>
          ))}
        </ul>
      )}
      <ChipGroup label="What to change">
        {actions.map((a) => (
          <Chip key={a.id} pressed={action === a.id} onClick={() => pick(a.id)}>
            {a.label}
          </Chip>
        ))}
      </ChipGroup>

      {action === "role" && (
        <ChipGroup label="New role">
          {STAFF_ROLES.filter((r) => r !== role).map((r) => (
            <Chip key={r} pressed={toRole === r} onClick={() => setToRole(r)}>
              {ROLE_WORD[r]}
            </Chip>
          ))}
        </ChipGroup>
      )}

      {action === "team" && (
        <>
          <ChipGroup label="Team">
            {(["Studio", "Site", "Procurement"] as const).map((t) => (
              <Chip key={t} pressed={team === t} onClick={() => setTeam(t)}>
                {t}
              </Chip>
            ))}
          </ChipGroup>
          <ChipGroup label="Projects">
            {teamable.map((p) => (
              <Chip key={p.id} pressed={sites.includes(p.id)} onClick={() => toggleSite(p.id)}>
                {p.name}
              </Chip>
            ))}
          </ChipGroup>
        </>
      )}

      {action === "head" && (
        <ChipGroup label="Project Head of">
          {headable.map((p) => (
            <Chip key={p.id} pressed={head === p.id} onClick={() => setHead(p.id)}>
              {p.name}
            </Chip>
          ))}
        </ChipGroup>
      )}

      {action && blocked && (
        <p className="text-17 font-semibold text-brick" role="alert">
          {DEACTIVATE_PROBLEM_WORDS[blocked]}
        </p>
      )}
      {leaving && !blocked && <DeactivateFields first={person.first} holdings={holdings} takers={takers} showMissing={tried} onPick={pickTaker} />}

      {action && !blocked && (
        <>
          <p className="text-17">{readBack()}</p>
          {needsReason && (
            <Field label="Reason" error={error || undefined}>
              <input
                id={`${ids}-reason`}
                className={field}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError("");
                }}
              />
            </Field>
          )}
          {!needsReason && error && (
            <p className="text-15 font-semibold text-brick" role="alert">
              {error}
            </p>
          )}
          <div>
            <button
              type="submit"
              className="btn btn-primary min-h-12 w-full sm:w-auto"
              aria-disabled={pause.pending?.rowId === rowId ? true : undefined}
            >
              Record the change
            </button>
          </div>
        </>
      )}
    </form>
  );
}
