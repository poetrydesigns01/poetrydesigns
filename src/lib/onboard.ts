/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import { isClientOfHouse } from "./client-match";
import {
  CLIENT_DETAIL_WORDS,
  DOCUMENTS_WE_NEED,
  documentItem,
  fileSizeWords,
  isImageType,
  MEETING_MODE_WORDS,
  needsDesignMeeting,
  slotWords,
  type DocumentItem,
} from "./client-start";
import { today } from "./clock";
import type { InviteView, ProjectView } from "./firm";
import type {
  ClientDetailField,
  ClientDocumentFile,
  FirmEvent,
  MeetingMode,
  Person,
  PersonId,
  ProjectId,
  StaffRole,
  TeamField,
  TeamPick,
} from "./firm-data";
import { datePart, daysBetween, formatShortDate, listWords } from "./format";

// Getting a new client started, worked out from the record (the five onboarding changes): a team
// the portal suggested when the workspace opened before step 4 (until the Head Architect or the
// admin confirms it), clients who have not signed in two days after their invite or the last
// reminder, a client's details checked or changed, her first design meeting, and the documents
// she sent. Pure: the firm derivation hands in what it has worked out and spreads the answer.

// ---- Views ----

/** A team the portal suggested when the workspace opened without step 4. */
export type TeamSuggestionView = {
  projectId: ProjectId;
  projectName: string;
  openedAt: string;
  openedBy: PersonId;
  /** The team and hours as suggested (the project's team now: firm.project(id).team). */
  team: TeamPick;
  credits: { before: number; during: number };
  /** Why each was picked, by field: "Fewest projects: 2". */
  reasons: Partial<Record<TeamField, string>>;
  /** "suggested" until the Head Architect (or the admin) confirms or changes it. */
  state: "suggested" | "confirmed";
  confirmedAt?: string;
  confirmedBy?: PersonId;
  /** What the confirmation changed; empty when confirmed as it was. */
  changed: TeamField[];
  /** The Today row's id: "team-confirm:<projectId>". */
  rowId: string;
};

/** A client who has not signed in, from an invite made in this tab. */
export type SignInNudgeView = {
  /** The Today row's id: "signin:<personId>:<projectId>". */
  rowId: string;
  personId: PersonId;
  name: string;
  first: string;
  phone: string;
  email: string;
  token: string;
  /** "/invite/<token>": with the site's origin, inviteUrl() (clean-start.ts). */
  link: string;
  signInId: string;
  projectId: ProjectId;
  projectName: string;
  invitedAt: string;
  invitedDays: number;
  /** "Invited today", "Invited 1 day ago", "Invited 3 days ago". */
  invitedWords: string;
  /** The invite, or the last reminder or resend: the two days count from here. */
  lastAt: string;
  remindedAt?: string;
  /** The project's point of contact (BD), who gets the row with the admin. */
  poc: PersonId;
  /** Two days or more since `lastAt`: the row shows. */
  due: boolean;
};

/** A client's own details on a house: what the "Check your details" task shows. */
export type ClientDetailsView = {
  projectId: ProjectId;
  personId: PersonId;
  name: string;
  phone: string;
  email: string;
  /** The house's site address. */
  address: string;
  state: "to-check" | "confirmed" | "changed";
  done: boolean;
  /** When she last confirmed or changed them. */
  at?: string;
};

/** One line on the staff project page: "Phone updated by the client, 12 Dec", or "Details confirmed by Pooja, 12 Dec". */
export type ClientDetailNote = {
  kind: "changed" | "confirmed";
  personId: PersonId;
  first: string;
  field?: ClientDetailField;
  from?: string;
  to?: string;
  at: string;
  words: string;
};

/** A house's first design meeting, as the client asked for it and the office answered. */
export type MeetingView = {
  id: string;
  projectId: ProjectId;
  projectName: string;
  /** The client who asked. */
  clientId: PersonId;
  clientFirst: string;
  /** "2026-12-15T11:00". */
  slot: string;
  /** "Tue 15 Dec, 11:00". */
  slotWords: string;
  day: string;
  mode: MeetingMode;
  /** "At the office", "Video call". */
  modeWords: string;
  state: "requested" | "confirmed";
  requestedAt: string;
  confirmedAt?: string;
  confirmedBy?: PersonId;
  /** Confirmed by picking another time. */
  moved: boolean;
  /** Who picked the other time (the client reads "Moved by Vikram"). */
  movedBy?: PersonId;
  movedByFirst?: string;
  /** Its day has gone by: the client's home lets a confirmed meeting go then. */
  past: boolean;
  /** Still only requested and its day has gone by: it can no longer be confirmed, only moved. */
  lapsed: boolean;
  /**
   * Still only requested and the house no longer has a first meeting to hold (it left design):
   * nobody confirms or moves it, the client is not asked to pick another time, and no row asks.
   */
  closed: boolean;
  /** Who confirms: the Project Head, else the point of contact (the admin may too). */
  decider: PersonId;
  deciderFirst: string;
  /** "Requested Tue 15 Dec, 11:00 · waiting for Nisha", or "Confirmed Tue 15 Dec, 11:00". */
  clientWords: string;
  /** "Asked for Tue 15 Dec, 11:00 · At the office", or "Confirmed Tue 15 Dec, 11:00 · Video call". */
  staffWords: string;
  /** The Today row's id: "meeting:<meetingId>". */
  rowId: string;
};

/** One file a client sent, with when and the words a row needs. */
export type ClientDocumentView = ClientDocumentFile & {
  docId: string;
  at: string;
  by: PersonId;
  /** "2.4 MB". */
  sizeWords: string;
  /** "12 Dec". */
  dayWords: string;
  isImage: boolean;
};

/** One document of the list on a house, with its files. */
export type DocumentItemView = {
  item: DocumentItem;
  files: ClientDocumentView[];
  received: boolean;
  /** As many files as it takes (item.max): no more may be added. */
  full: boolean;
};

/** A house's documents: received and still needed. Only its own clients and its staff see it. */
export type ProjectDocumentsView = {
  projectId: ProjectId;
  items: DocumentItemView[];
  /** Items with at least one file. */
  received: DocumentItemView[];
  /** Required items with no file yet. */
  stillNeeded: DocumentItemView[];
  requiredCount: number;
  requiredDone: number;
  /** Every required item has a file. */
  complete: boolean;
  /** The last file's day, or undefined. */
  lastAt?: string;
};

export type OnboardApi = {
  /** The suggested team of a project opened without step 4, confirmed or not; null for any other project. */
  teamSuggestion: (projectId: ProjectId) => TeamSuggestionView | null;
  /** Suggested teams nobody has confirmed yet: the Head Architect's "Confirm the team" rows. */
  teamsToConfirm: TeamSuggestionView[];
  /** Clients invited in this tab who have not signed in (due or not), newest invite first. */
  signInWaits: SignInNudgeView[];
  /** Those of signInWaits whose two days have passed: the point of contact's and the admin's rows. */
  signInNudges: SignInNudgeView[];
  /** A client's details on a house; null when she is not its client. */
  clientDetails: (projectId: ProjectId, personId: PersonId) => ClientDetailsView | null;
  /** What clients confirmed or changed on a house, newest first, for the staff project page. */
  clientDetailNotes: (projectId: ProjectId) => ClientDetailNote[];
  /** The house's first design meeting (the latest asked for), or null. */
  designMeeting: (projectId: ProjectId) => MeetingView | null;
  /** Meetings asked for and not yet confirmed: the Project Head's (else the point of contact's) rows. */
  meetingsToConfirm: MeetingView[];
  /** A house's documents as `viewer` may see them; null when the viewer is neither its client nor its staff. */
  documentsFor: (projectId: ProjectId, viewer: PersonId) => ProjectDocumentsView | null;
  /** Whether a person may see a house's own records: its client, its staff, or the admin. */
  canSeeHouse: (projectId: ProjectId, personId: PersonId) => boolean;
};

export type OnboardInput = {
  events: FirmEvent[];
  people: Person[];
  projects: ProjectView[];
  invites: InviteView[];
  assignedProjects: (role: StaffRole | "client", person: PersonId) => ProjectView[];
};

/** Days after the invite (or the last reminder) before the "hasn't signed in" row shows. */
export const SIGN_IN_NUDGE_DAYS = 2;

/** "Invited today", "Invited 1 day ago", "Invited 3 days ago". */
export function invitedWords(days: number): string {
  return days <= 0 ? "Invited today" : days === 1 ? "Invited 1 day ago" : `Invited ${days} days ago`;
}

// ---- Today rows' ids ----

/** The person and project a "hasn't signed in" row is for (`signin:<personId>:<projectId>`), or null. */
export function signInNudgeKey(item: { id: string }): { personId: PersonId; projectId: ProjectId } | null {
  const m = /^signin:([^:]+):(.+)$/.exec(item.id);
  return m ? { personId: m[1], projectId: m[2] } : null;
}

/** The meeting a "Confirm ... design meeting" row is for (`meeting:<meetingId>`), or null. */
export function meetingRowId(item: { id: string }): string | null {
  return item.id.startsWith("meeting:") ? item.id.slice("meeting:".length) || null : null;
}

type Ev<K extends FirmEvent["kind"]> = Extract<FirmEvent, { kind: K }>;

// ---- The derivation ----

export function deriveOnboarding(input: OnboardInput): OnboardApi {
  const { events, people, projects, invites, assignedProjects } = input;
  const of = <K extends FirmEvent["kind"]>(kind: K) => events.filter((e): e is Ev<K> => e.kind === kind);
  const personOf = (id: PersonId) => people.find((p) => p.id === id);
  const firstOf = (id: PersonId) => personOf(id)?.first ?? "";
  const projectOf = (id: ProjectId) => projects.find((p) => p.id === id);
  const day = today();

  // ---- Suggested teams ----
  const suggestions: TeamSuggestionView[] = [];
  for (const e of of("workspace.opened")) {
    if (!e.suggested) continue;
    const confirm = events.find((x): x is Ev<"team.confirmed"> => x.kind === "team.confirmed" && x.projectId === e.projectId && x.at >= e.at);
    suggestions.push({
      projectId: e.projectId,
      projectName: projectOf(e.projectId)?.name ?? e.name ?? e.projectId,
      openedAt: e.at,
      openedBy: e.by,
      team: e.suggested.team,
      credits: e.suggested.credits,
      reasons: e.suggested.reasons,
      state: confirm ? "confirmed" : "suggested",
      confirmedAt: confirm?.at,
      confirmedBy: confirm?.by,
      changed: confirm?.changed ?? [],
      rowId: `team-confirm:${e.projectId}`,
    });
  }

  // ---- Clients who have not signed in ----
  const reminders = events.filter((e): e is Ev<"invite.reminded"> | Ev<"invite.resent"> => e.kind === "invite.reminded" || e.kind === "invite.resent");
  const signInWaits: SignInNudgeView[] = [];
  for (const invite of [...invites].reverse()) {
    if (invite.role !== "client" || invite.signedInAt || !invite.projectId) continue;
    // One row per person: her newest invite.
    if (signInWaits.some((w) => w.personId === invite.personId)) continue;
    const project = projectOf(invite.projectId);
    if (!project || project.phase === "draft") continue;
    const mine = reminders.filter(
      (e) =>
        e.at >= invite.createdAt &&
        (e.personId === invite.personId || e.token === invite.token || (e.kind === "invite.resent" && !e.personId && !e.token && e.projectId === invite.projectId)),
    );
    const last = mine[mine.length - 1];
    const lastAt = last?.at ?? invite.createdAt;
    const invitedDays = Math.max(0, daysBetween(datePart(invite.createdAt), day));
    const reminded = mine.filter((e) => e.kind === "invite.reminded").pop();
    signInWaits.push({
      rowId: `signin:${invite.personId}:${invite.projectId}`,
      personId: invite.personId,
      name: invite.name,
      first: invite.first,
      phone: invite.phone,
      email: invite.email,
      token: invite.token,
      link: invite.link,
      signInId: invite.signInId,
      projectId: invite.projectId,
      projectName: project.name,
      invitedAt: invite.createdAt,
      invitedDays,
      invitedWords: invitedWords(invitedDays),
      lastAt,
      remindedAt: reminded?.at,
      poc: project.team.poc,
      due: daysBetween(datePart(lastAt), day) >= SIGN_IN_NUDGE_DAYS,
    });
  }

  // ---- Details ----
  const detailEvents = events.filter(
    (e): e is Ev<"client.details-confirmed"> | Ev<"client.details-changed"> => e.kind === "client.details-confirmed" || e.kind === "client.details-changed",
  );
  const isClient = (projectId: ProjectId, personId: PersonId): boolean => {
    const p = projectOf(projectId);
    return !!p && p.phase !== "draft" && isClientOfHouse(p, personOf(personId));
  };
  const clientDetails = (projectId: ProjectId, personId: PersonId): ClientDetailsView | null => {
    const project = projectOf(projectId);
    const person = personOf(personId);
    if (!project || !person || !isClient(projectId, personId)) return null;
    const last = detailEvents.filter((e) => e.projectId === projectId && e.personId === personId).pop();
    return {
      projectId,
      personId,
      name: person.name,
      phone: person.phone ?? "",
      email: person.email ?? "",
      address: project.address,
      state: !last ? "to-check" : last.kind === "client.details-changed" ? "changed" : "confirmed",
      done: !!last,
      at: last?.at,
    };
  };
  const clientDetailNotes = (projectId: ProjectId): ClientDetailNote[] => {
    const notes: ClientDetailNote[] = [];
    for (const e of detailEvents) {
      if (e.projectId !== projectId) continue;
      const first = firstOf(e.personId);
      if (e.kind === "client.details-confirmed") {
        notes.push({ kind: "confirmed", personId: e.personId, first, at: e.at, words: `Details confirmed by ${first || "the client"}, ${formatShortDate(e.at)}` });
        continue;
      }
      for (const field of Object.keys(e.patch) as ClientDetailField[])
        notes.push({
          kind: "changed",
          personId: e.personId,
          first,
          field,
          from: e.from[field],
          to: e.patch[field],
          at: e.at,
          words: `${CLIENT_DETAIL_WORDS[field]} updated by the client, ${formatShortDate(e.at)}`,
        });
    }
    return notes.reverse();
  };

  // ---- The first design meeting ----
  const meetings = new Map<ProjectId, MeetingView>();
  for (const e of events) {
    if (e.kind === "meeting.requested") {
      const project = projectOf(e.projectId);
      const head = project?.team.head && personOf(project.team.head)?.active ? project.team.head : "";
      const decider = head || project?.team.poc || "";
      meetings.set(e.projectId, {
        id: e.meetingId,
        projectId: e.projectId,
        projectName: project?.name ?? e.projectId,
        clientId: e.by,
        clientFirst: firstOf(e.by),
        slot: e.slot,
        slotWords: slotWords(e.slot),
        day: datePart(e.slot),
        mode: e.mode,
        modeWords: MEETING_MODE_WORDS[e.mode],
        state: "requested",
        requestedAt: e.at,
        moved: false,
        past: false,
        lapsed: false,
        closed: false,
        decider,
        deciderFirst: firstOf(decider),
        clientWords: "",
        staffWords: "",
        rowId: `meeting:${e.meetingId}`,
      });
    } else if (e.kind === "meeting.confirmed" || e.kind === "meeting.moved") {
      const m = meetings.get(e.projectId);
      if (!m || m.id !== e.meetingId) continue;
      m.state = "confirmed";
      m.confirmedAt = e.at;
      m.confirmedBy = e.by;
      if (e.kind === "meeting.moved") {
        m.moved = true;
        m.movedBy = e.by;
        m.movedByFirst = firstOf(e.by);
        m.slot = e.slot;
        m.slotWords = slotWords(e.slot);
        m.day = datePart(e.slot);
        if (e.mode) {
          m.mode = e.mode;
          m.modeWords = MEETING_MODE_WORDS[e.mode];
        }
      }
    }
  }
  for (const m of meetings.values()) {
    m.past = m.day < day;
    m.lapsed = m.state === "requested" && m.past;
    m.closed = m.state === "requested" && !needsDesignMeeting(projectOf(m.projectId));
    m.clientWords =
      m.state === "confirmed"
        ? `Confirmed ${m.slotWords}`
        : m.lapsed
          ? `${m.slotWords} has passed · pick another time`
          : `Requested ${m.slotWords} · waiting for ${m.deciderFirst || "Poetry"}`;
    m.staffWords =
      m.state === "confirmed"
        ? `Confirmed ${m.slotWords} · ${m.modeWords}`
        : m.lapsed
          ? `Asked for ${m.slotWords} · Time passed`
          : `Asked for ${m.slotWords} · ${m.modeWords}`;
  }

  // ---- Documents ----
  const filesByProject = new Map<ProjectId, ClientDocumentView[]>();
  for (const e of events) {
    if (e.kind === "document.uploaded") {
      if (!documentItem(e.docId)) continue;
      const list = filesByProject.get(e.projectId) ?? [];
      list.push({
        ...e.file,
        docId: e.docId,
        at: e.at,
        by: e.by,
        sizeWords: fileSizeWords(e.file.size),
        dayWords: formatShortDate(e.at),
        isImage: isImageType(e.file.type),
      });
      filesByProject.set(e.projectId, list);
    } else if (e.kind === "document.removed") {
      const list = filesByProject.get(e.projectId);
      if (list) filesByProject.set(e.projectId, list.filter((f) => !(f.id === e.fileId && f.docId === e.docId)));
    }
  }
  const canSeeHouse = (projectId: ProjectId, personId: PersonId): boolean => {
    const person = personOf(personId);
    const project = projectOf(projectId);
    if (!person || !project) return false;
    if (person.role === "client") return isClient(projectId, personId);
    if (person.role === "admin") return true;
    return assignedProjects(person.role, personId).some((p) => p.id === projectId);
  };
  const documentsFor = (projectId: ProjectId, viewer: PersonId): ProjectDocumentsView | null => {
    if (!canSeeHouse(projectId, viewer)) return null;
    const files = filesByProject.get(projectId) ?? [];
    const items = DOCUMENTS_WE_NEED.map((item): DocumentItemView => {
      const mine = files.filter((f) => f.docId === item.id);
      return { item, files: mine, received: mine.length > 0, full: mine.length >= item.max };
    });
    const required = items.filter((i) => i.item.required);
    return {
      projectId,
      items,
      received: items.filter((i) => i.received),
      stillNeeded: required.filter((i) => !i.received),
      requiredCount: required.length,
      requiredDone: required.filter((i) => i.received).length,
      complete: required.every((i) => i.received),
      lastAt: files.length > 0 ? files[files.length - 1].at : undefined,
    };
  };

  return {
    teamSuggestion: (projectId) => suggestions.find((s) => s.projectId === projectId) ?? null,
    teamsToConfirm: suggestions.filter((s) => s.state === "suggested" && projectOf(s.projectId)?.phase !== "handed-over"),
    signInWaits,
    signInNudges: signInWaits.filter((w) => w.due),
    clientDetails,
    clientDetailNotes,
    designMeeting: (projectId) => meetings.get(projectId) ?? null,
    meetingsToConfirm: [...meetings.values()].filter((m) => m.state === "requested" && !m.closed),
    documentsFor,
    canSeeHouse,
  };
}

// ---- The client chat's words ----

/**
 * The line her Updates gets when the first design meeting is confirmed or moved (a system
 * note, as a client change's steps get), or null for any other event: "Vikram Desai moved the
 * first design meeting to Wed 16 Dec, 16:00, video call."
 */
export function meetingChatWords(event: FirmEvent, events: FirmEvent[], name: (id: PersonId) => string): string | null {
  if (event.kind !== "meeting.confirmed" && event.kind !== "meeting.moved") return null;
  // The time and place as they stood at this event: the request, then each move up to it.
  let slot = "";
  let mode: MeetingMode | null = null;
  for (const e of events) {
    if ((e.kind === "meeting.requested" || e.kind === "meeting.moved") && e.meetingId === event.meetingId) {
      slot = e.slot;
      mode = e.mode ?? mode;
    }
    if (e.id === event.id) break;
  }
  if (!slot) return null;
  const where = mode ? `, ${MEETING_MODE_WORDS[mode].toLowerCase()}` : "";
  return event.kind === "meeting.moved"
    ? `${name(event.by)} moved the first design meeting to ${slotWords(slot)}${where}.`
    : `${name(event.by)} confirmed the first design meeting: ${slotWords(slot)}${where}.`;
}

// ---- The record's words ----

const TEAM_FIELD_WORDS: Record<TeamField, string> = {
  poc: "point of contact",
  head: "Project Head",
  architects: "architects",
  engineers: "site engineer",
  manager: "Project Manager",
  procurement: "procurement",
  hours: "advisory hours",
};

/** The record log's line for an onboarding event, or null for any other kind. */
export function onboardLogWords(
  event: FirmEvent,
  projectName: (id: ProjectId) => string,
  name: (id: PersonId) => string,
): { action: string; projectId?: ProjectId; detail?: string } | null {
  switch (event.kind) {
    case "team.confirmed":
      return {
        projectId: event.projectId,
        action: event.changed?.length
          ? `Changed the ${listWords(event.changed.map((f) => TEAM_FIELD_WORDS[f]))} and confirmed the team for ${projectName(event.projectId)}.`
          : `Confirmed the suggested team for ${projectName(event.projectId)}.`,
      };
    case "invite.reminded":
      return { projectId: event.projectId, action: `Reminded ${name(event.personId)} on WhatsApp to sign in.` };
    case "client.details-confirmed":
      return { projectId: event.projectId, action: `Confirmed the details on ${projectName(event.projectId)}.` };
    case "draft.discarded":
      return { action: `Discarded a new client's draft.`, detail: event.reason };
    case "owner.email-added":
      return { projectId: event.projectId, action: `Added ${event.owner}'s email on ${projectName(event.projectId)} and sent the invite.` };
    case "client.details-changed": {
      const fields = (Object.keys(event.patch) as ClientDetailField[]).map((f) => CLIENT_DETAIL_WORDS[f].toLowerCase());
      return { projectId: event.projectId, action: `Updated the ${listWords(fields)} on ${projectName(event.projectId)}.` };
    }
    case "meeting.requested":
      return {
        projectId: event.projectId,
        action: `Asked for the first design meeting on ${slotWords(event.slot)}, ${MEETING_MODE_WORDS[event.mode].toLowerCase()}.`,
      };
    case "meeting.confirmed":
      return { projectId: event.projectId, action: `Confirmed the first design meeting for ${projectName(event.projectId)}.` };
    case "meeting.moved":
      return { projectId: event.projectId, action: `Moved the first design meeting for ${projectName(event.projectId)} to ${slotWords(event.slot)}.` };
    case "document.uploaded":
      // No file name: the record is open to all staff, the house's documents only to its own people.
      return { projectId: event.projectId, action: `Sent a file for the ${(documentItem(event.docId)?.name ?? "document").toLowerCase()}.` };
    case "document.removed":
      return { projectId: event.projectId, action: `Took back a file from the ${(documentItem(event.docId)?.name ?? "document").toLowerCase()}.` };
    default:
      return null;
  }
}
