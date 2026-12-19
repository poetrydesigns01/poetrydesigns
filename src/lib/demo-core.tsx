/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useSyncExternalStore } from "react";
import { adoptState, followRealDay, kolkataToday, stampNow, today } from "./clock";
import { DEFAULT_DATASET, isDataset, SAMPLE_DAY, type Dataset } from "./dataset";
import { accountForId, normaliseId, type DemoAccount } from "./demo-accounts";
import { type ChangeStatus, type DesignStatus } from "./demo-data";
import type { FirmEvent, NewEvent, PersonId, ProjectId, StaffRole } from "./firm-data";
import { derive, latestVersionOf, threadPosts, type Projection } from "./projection";
import { orderKey, recordOrder } from "./record-order";
import { seedRecords } from "./seed";

// Demo-only state: what the viewer does is kept for the browser tab, so approving
// something on one screen shows up on the others, and every role reads the same record.
// `events` is append-only: nothing in it is ever edited or removed.
// This module holds the state, its writers and the projection the client screens read. The
// sign-in page needs no more, so it never loads the firm's registers: lib/demo-store.tsx adds
// those, re-exports all of this, and is what every other screen imports.

export type { FirmEvent, NewEvent };

/**
 * A sign-in made in this tab from an invite: the ID, who it signs in as and a salted SHA-256
 * of the password (crypto.subtle). The password itself is never kept.
 */
export type TabAccount = {
  /** What is typed in the ID field, lower case ("aditi.kulkarni"). */
  id: string;
  person: PersonId;
  name: string;
  role: DemoAccount["role"];
  title: string;
  /** The screen signing in opens. */
  home: string;
  /** Hex. */
  salt: string;
  /** Hex SHA-256 of `${salt}:${password}`. */
  hash: string;
  createdAt: string;
};

/**
 * The shape of the saved record. Raise it when a build changes an event's shape so that an older
 * record would break the screens: a record saved under another number is dropped, and the tab
 * starts again signed out (F62). A record with no number is taken as this one.
 */
export const STATE_VERSION = 1;

export type DemoState = {
  /** STATE_VERSION when it was saved. */
  version?: number;
  /** The records the tab started from (lib/dataset.ts): the sample, or empty data. */
  dataset: Dataset;
  /** The day the tab tells, "2026-12-12" (lib/clock.ts today()): the real day in Bengaluru when the state started, on both datasets. */
  day: string;
  /**
   * The real date in Bengaluru when `day` was last set. When the real date moves on while the
   * tab is open, `day` moves on by as many days (lib/clock.ts followRealDay).
   */
  realDay?: string;
  /**
   * The sample only: the day its story is told around. Every sample date moves by the days from
   * the sample's base day (lib/dataset.ts SAMPLE_DAY) to this one (lib/seed.ts), so a tab that
   * starts on 12 Dec 2026 sees Meera's next payment due five days on, as the sample was written.
   * It stays when `day` moves on, so the story moves on with the real days.
   */
  sampleFrom?: string;
  designDecisions: Record<
    string,
    { status: DesignStatus; comment?: string; note?: string; decidedOn: string; at: string; version?: number }
  >;
  changeDecisions: Record<string, { status: ChangeStatus; comment?: string; note?: string; decidedOn: string; at: string }>;
  paymentApproved: boolean;
  creditsRequested: boolean;
  /** Ids of pending changes being tried on the house. Nothing here is approved. */
  trying: string[];
  /** Append-only; never edited or removed. */
  events: FirmEvent[];
  lastRole: StaffRole;
  scope: Partial<Record<StaffRole, ProjectId | "all">>;
  /** The house a client with more than one is looking at; screens resolve it with useClientHouse (lib/demo-store.tsx). */
  clientProject: ProjectId;
  focusRow: { href: string; id: string } | null;
  /** One-time lessons seen in this tab: "legend", "hold", and "welcome:<personId>" (a new client's welcome screen, S6). */
  taught: { legend: boolean; hold: boolean; [key: string]: boolean };
  /** The "no signal" demo toggle on the site engineer's phone. */
  offline: boolean;
  /** Who signed in on the first screen. Every screen is seen as this person (lib/demo-store.tsx, staffViewerOf). */
  session: DemoSession | null;
  /** Sign-ins made in this tab from invites (the sample's own accounts are in demo-accounts.ts). */
  accounts: TabAccount[];
  /** When each person first signed in in this tab, by person id: "Signed in 4 Dec". */
  signedIn: Record<PersonId, string>;
};

export type DemoSession = { id: string; role: DemoAccount["role"]; name: string };

/** A fresh state on a dataset: nothing done, nobody signed in, on the real day in Bengaluru (the sample told around it) unless a day is given. */
function initialFor(dataset: Dataset, day: string = kolkataToday()): DemoState {
  return {
    version: STATE_VERSION,
    dataset,
    day,
    realDay: day,
    ...(dataset === "sample" ? { sampleFrom: day } : {}),
    designDecisions: {},
    changeDecisions: {},
    paymentApproved: false,
    creditsRequested: false,
    trying: [],
    events: [],
    lastRole: "admin",
    scope: {},
    clientProject: dataset === "sample" ? "iyer" : "",
    focusRow: null,
    taught: { legend: false, hold: false },
    offline: false,
    session: null,
    accounts: [],
    signedIn: {},
  };
}

// What the server draws, and the first client pass hydrates with: a fresh state on the default
// dataset on one fixed day (the sample's base day, so the sample is told as written). The server
// never reads the clock while it draws: a prerendered page may not (Next stops the build on
// `new Date()` in a Client Component), and a page prerendered on one day must hydrate on any other
// without a mismatch. Nothing dated from it reaches the screen: SessionGate draws its screens only
// once the tab's own state is read, and that one is on the real day.
const SERVER_DAY = SAMPLE_DAY;
const served: DemoState = initialFor(DEFAULT_DATASET, SERVER_DAY);

function serverSnapshot(): DemoState {
  return served;
}

// A fresh tab's state: on the real day in the browser; the fixed one on the server.
const initialState: DemoState = typeof window === "undefined" ? served : initialFor(DEFAULT_DATASET);
adoptState(initialState);

export const DEMO_STORAGE_KEY = "poetry-demo-state";

/** The milestone waiting for her approval when the sample starts (-1 on empty data); its approval is also `paymentApproved`. */
const seedDue = (): number => seedRecords().milestones.find((m) => m.status === "awaiting-approval")?.id ?? -1;

let storageKey = DEMO_STORAGE_KEY;
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: DemoState } = { raw: null, value: initialState };

/** True for an exact ISO day, "2026-12-12". */
const isIsoDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * A saved record laid over the fresh state of its dataset. A record with no dataset (an older
 * tab, or one that only wrote a session) is on the default dataset; one with no day takes the
 * real day, which the next write keeps. A sample record keeps the day its story is told around
 * (`sampleFrom`); one that never said is told around its own day, so a record pinned to
 * "2026-11-11" tells the sample as written.
 */
function normalised(saved: Partial<DemoState>): DemoState {
  const dataset = isDataset(saved.dataset) ? saved.dataset : DEFAULT_DATASET;
  const base = initialFor(dataset);
  const day = isIsoDay(saved.day) ? saved.day : base.day;
  // Real days count from when the record last set its day; one that never said counts from now.
  const realDay = isIsoDay(saved.realDay) ? saved.realDay : base.day;
  const sampleFrom = dataset === "sample" ? (isIsoDay(saved.sampleFrom) ? saved.sampleFrom : day) : undefined;
  return {
    ...base,
    ...saved,
    dataset,
    day,
    realDay,
    sampleFrom,
    clientProject: typeof saved.clientProject === "string" ? saved.clientProject : base.clientProject,
    // A session that is not one (no string id, role and name) is dropped, so the gate signs the tab
    // out instead of every screen failing on it; likewise a last role that is no staff role.
    session: isSessionLike(saved.session) ? saved.session : null,
    lastRole: isStaffRoleLike(saved.lastRole) ? saved.lastRole : base.lastRole,
    version: STATE_VERSION,
    accounts: Array.isArray(saved.accounts) ? saved.accounts : [],
    signedIn: saved.signedIn && typeof saved.signedIn === "object" ? saved.signedIn : {},
    scope: isRecord(saved.scope) ? saved.scope : base.scope,
    taught: isRecord(saved.taught) ? { ...base.taught, ...saved.taught } : base.taught,
    designDecisions: isRecord(saved.designDecisions) ? saved.designDecisions : base.designDecisions,
    changeDecisions: isRecord(saved.changeDecisions) ? saved.changeDecisions : base.changeDecisions,
    trying: Array.isArray(saved.trying) ? saved.trying : base.trying,
    // An entry that is not an event at all (null, or with no kind or id) is left out.
    events: Array.isArray(saved.events) ? saved.events.filter(isEventLike) : [],
  };
}

const isRecord = (value: unknown): value is Record<string, never> => typeof value === "object" && value !== null && !Array.isArray(value);

const STAFF_ROLE_NAMES: readonly StaffRole[] = ["bd", "architect", "site", "finance", "admin"];
const isStaffRoleLike = (value: unknown): value is StaffRole => typeof value === "string" && (STAFF_ROLE_NAMES as readonly string[]).includes(value);

/** A saved session that can be read: a record whose id and name are strings and whose role is the client's or a staff role. */
function isSessionLike(value: unknown): value is DemoSession {
  if (!isRecord(value)) return false;
  const s = value as { id?: unknown; role?: unknown; name?: unknown };
  return typeof s.id === "string" && typeof s.name === "string" && (s.role === "client" || isStaffRoleLike(s.role));
}

/** An entry of the saved record that can be read as an event: an object with a kind and an id. */
function isEventLike(value: unknown): value is FirmEvent {
  if (!isRecord(value)) return false;
  const e = value as { kind?: unknown; id?: unknown };
  return typeof e.kind === "string" && typeof e.id === "string";
}

function read(): DemoState {
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(storageKey);
  } catch {
    // Storage can be unavailable in private windows; fall back to memory.
    return cache.value;
  }
  if (raw !== cache.raw) {
    const saved = raw ? parsed(raw) : null;
    if (raw && !saved) {
      // A record this tab cannot read is dropped, so the tab starts again signed out
      // rather than failing on every screen, the error page's way home included.
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // See above.
      }
      raw = null;
    }
    cache = { raw, value: saved ? normalised(saved) : initialState };
  }
  // The day moves on with the real date while the tab stays open; the next write keeps it. Every
  // screen is told once the read is over (a read can come in the middle of drawing one), so the
  // whole tab turns to the new day at midnight: the live clock reads the state each minute.
  const followed = followRealDay(cache.value);
  if (followed !== cache.value) {
    cache = { raw: cache.raw, value: followed };
    queueMicrotask(notify);
  }
  adoptState(cache.value);
  return cache.value;
}

/** The saved record as an object, or null when it is not one. */
function parsed(raw: string): Partial<DemoState> | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return null;
    const saved = value as Partial<DemoState>;
    // Saved by a build whose events this one cannot read.
    if (saved.version !== undefined && saved.version !== STATE_VERSION) return null;
    return saved;
  } catch {
    return null;
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

/** True while the tab's last write could not be kept in its storage (full, or none): the screens say so (F37). */
let notSaved = false;

function write(next: DemoState) {
  const raw = JSON.stringify(next);
  let stored: string | null = raw;
  try {
    window.sessionStorage.setItem(storageKey, raw);
    notSaved = false;
  } catch {
    // Unavailable (see read()) or full: the state lives on in memory, and the pause bar says it
    // is not being saved. The cache keeps the record as storage still has it, so read() does not
    // take the older copy for a change and drop this state and every event after it.
    notSaved = true;
    try {
      stored = window.sessionStorage.getItem(storageKey);
      stored = keepSession(stored, next.session);
    } catch {
      stored = cache.raw;
    }
  }
  cache = { raw: stored, value: next };
  adoptState(next);
  notify();
}

/**
 * When the tab is full, who is signed in still follows the screen: the copy in storage takes the
 * new session (it is no bigger), so signing out is never undone by a reload. Returns what storage
 * now holds.
 */
function keepSession(stored: string | null, session: DemoSession | null): string | null {
  const saved = stored ? parsed(stored) : null;
  if (!saved || JSON.stringify(saved.session ?? null) === JSON.stringify(session)) return stored;
  const patched = JSON.stringify({ ...saved, session });
  window.sessionStorage.setItem(storageKey, patched);
  return patched;
}

/** Whether the tab has stopped saving (its storage is full): the pause bar's dock says so. */
export function useNotSaved(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => notSaved,
    () => false,
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Adds one event to the record, numbered after the ones before it. */
function append(state: DemoState, event: NewEvent, at: string): DemoState {
  const full = { ...event, id: `e${state.events.length + 1}`, at } as FirmEvent;
  return { ...state, events: [...state.events, full] };
}

/** Appends a staff event and keeps the older fields that the same fact lives in. */
function applyEvent(state: DemoState, event: NewEvent, at: string): DemoState {
  const next = append(state, event, at);
  if (event.kind === "payment.approved" && event.projectId === "iyer" && event.n === seedDue()) next.paymentApproved = true;
  if (event.kind === "credits.requested" && event.projectId === "iyer") next.creditsRequested = true;
  if (event.kind === "client-request.raised" && event.request.type === "hours" && event.request.projectId === "iyer")
    next.creditsRequested = true;
  return next;
}

// ---- Who is signed in ----

/**
 * The tab as the next person finds it (F69): what the last person chose on their screens (the
 * project filter, the row they tapped, the house a client was looking at, and the hints they were
 * shown) is theirs, so it goes when they sign out or someone else signs in. The record, the
 * dataset, the sign-ins made here and each new client's own welcome stay.
 */
/**
 * A sign-in over a session still open (another account, or this one again from the sign-in page)
 * first closes it, so every session in the record has its end (Poetry, 19 Dec: logins tracked).
 */
function closeOpenSession(state: DemoState, at: string): DemoState {
  if (!state.session) return state;
  const person = sessionPersonIn(state);
  return person ? append(state, { kind: "signed-out", account: state.session.id, by: person }, at) : state;
}

function forNextPerson(state: DemoState, nextId: string | null): DemoState {
  if (state.session && nextId !== null && normaliseId(state.session.id) === normaliseId(nextId)) return state;
  const welcomes = Object.fromEntries(Object.entries(state.taught ?? {}).filter(([key]) => key.startsWith("welcome:")));
  const base = initialFor(state.dataset, state.day);
  return { ...state, scope: {}, focusRow: null, clientProject: base.clientProject, taught: { ...welcomes, legend: false, hold: false } };
}

/** The account an ID names: the sample's own (demo-accounts.ts) or one made in this tab from an invite. */
export function accountForSignIn(id: string, state: DemoState = getDemoSnapshot()): DemoAccount | TabAccount | undefined {
  const key = normaliseId(id);
  return accountForId(key) ?? state.accounts.find((a) => a.id === key);
}

/** The account a session signed in to, or undefined. */
export function sessionAccount(session: DemoSession | null, state: DemoState = getDemoSnapshot()): DemoAccount | TabAccount | undefined {
  return session && typeof session.id === "string" ? accountForSignIn(session.id, state) : undefined;
}

/** The person signed in, or null. */
export function sessionPersonIn(state: DemoState): PersonId | null {
  return sessionAccount(state.session, state)?.person ?? null;
}

/**
 * Whether a person is a client: the seed's clients, anyone added as a client in this tab, and
 * any client sign-in made here. The thread's sides and the client's writers ask.
 */
export function isClientPerson(id: PersonId, state: DemoState = getDemoSnapshot()): boolean {
  if (seedRecords().people.some((p) => p.id === id && p.role === "client")) return true;
  if (state.accounts.some((a) => a.person === id && a.role === "client")) return true;
  return state.events.some((e) => e.kind === "person.added" && e.person.id === id && e.person.role === "client");
}

/**
 * Who the client's writers act as, and on which house: the signed-in client, on the house the
 * screen named when she pressed the button (useClientHouse().projectId, taken at the click, so a
 * house switch inside the pause cannot move the decision). With nobody signed in (the
 * development gallery), the sample's first client. lib/demo-store.tsx also refuses a house that
 * is not hers.
 */
function clientActor(state: DemoState, projectId: ProjectId | null | undefined): { projectId: ProjectId; by: PersonId } | null {
  // The client who pressed (runAsPresser), not whoever is signed in when the pause ends.
  const session = actingSession(state);
  const me = sessionAccount(session, state)?.person ?? null;
  const by = me && session?.role === "client" ? me : !session ? seedRecords().people.find((p) => p.role === "client")?.id : undefined;
  if (!by || !projectId) return null;
  return { projectId, by };
}

// ---- Passwords for sign-ins made in this tab ----

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A salted SHA-256 of a password, hex. */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
  return hex(digest);
}

/** What acceptInvite stores for a new password: a fresh salt and its hash. Never the password. */
export async function prepareSecret(password: string): Promise<{ salt: string; hash: string }> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await hashPassword(password, salt) };
}

/** The password rule the invite page states and checks: at least 8 characters, with a letter and a number. */
export const PASSWORD_RULE = "At least 8 characters, with a letter and a number.";

/** Why a new password does not meet the rule, in words, or null when it does. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Use at least one letter and one number.";
  return null;
}

/**
 * The tab's own check, for the sign-in page after the server's check fails: the sign-in made
 * here from an invite whose password matches, or null.
 */
export async function checkTabPassword(id: string, password: string): Promise<TabAccount | null> {
  const account = getDemoSnapshot().accounts.find((a) => a.id === normaliseId(id));
  if (!account || !password) return null;
  return (await hashPassword(password, account.salt)) === account.hash ? account : null;
}

const noSubscribe = () => () => {};

/**
 * False on the server and while the page hydrates (screens then see the seed state, not the
 * tab's); true once the tab's own state is read. Hold session-dependent screens on it so the
 * seed never flashes before the tab's events. SessionGate already does this for every
 * client and staff screen.
 */
export function useStoreReady(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/** The tab's state as it stands. For lib/demo-store.tsx; screens use the hooks. */
export function useDemoState(): DemoState {
  return useSyncExternalStore(subscribe, read, serverSnapshot);
}

export function useDemo() {
  const state = useDemoState();

  return {
    ...state,
    // ---- The client's writers: the signed-in client, on the house named (taken when she pressed the button). Each stamps its time and adds its event. ----
    decideDesign: (projectId: ProjectId, id: string, status: DesignStatus, comment?: string, note?: string) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor) return;
      const at = stampNow();
      const version = latestVersionOf(id, now.events, actor.projectId);
      write(
        append(
          {
            ...now,
            designDecisions:
              actor.projectId === "iyer"
                ? { ...now.designDecisions, [id]: { status, comment, note, decidedOn: today(), at, version } }
                : now.designDecisions,
          },
          { kind: "design.decided", projectId: actor.projectId, designId: id, version, status, comment, by: actor.by },
          at,
        ),
      );
    },
    decideChange: (projectId: ProjectId, id: string, status: ChangeStatus, comment?: string, note?: string) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor) return;
      const at = stampNow();
      write(
        append(
          {
            ...now,
            changeDecisions:
              actor.projectId === "iyer"
                ? { ...now.changeDecisions, [id]: { status, comment, note, decidedOn: today(), at } }
                : now.changeDecisions,
            trying: now.trying.filter((tried) => tried !== id),
          },
          { kind: "change.decided", projectId: actor.projectId, changeId: id, status, comment, by: actor.by },
          at,
        ),
      );
    },
    /** Older screens hand a click event straight through, so only a string counts as a note. Iyer Residence's split only. */
    approvePayment: (projectId: ProjectId, note?: unknown) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor || actor.projectId !== "iyer" || seedDue() < 0) return;
      const recorded = now.events.some((e) => e.kind === "payment.approved" && e.projectId === "iyer" && e.n === seedDue());
      const next = { ...now, paymentApproved: true };
      write(
        recorded
          ? next
          : append(
              next,
              {
                kind: "payment.approved",
                projectId: "iyer",
                n: seedDue(),
                note: typeof note === "string" && note ? note : undefined,
                by: actor.by,
              },
              stampNow(),
            ),
      );
    },
    /** Puts a pending change on the house to see what it would do, or takes it off again. */
    setTrying: (id: string, on: boolean) => {
      const rest = read().trying.filter((tried) => tried !== id);
      write({ ...read(), trying: on ? [...rest, id] : rest });
    },
    stopTrying: () => write({ ...read(), trying: [] }),

    // ---- The client's payment, design and thread writers ----
    /** "Payment made": the client says the money for a stage has gone. `ref` is an optional UTR. */
    markPaymentMade: (projectId: ProjectId, n: number, ref?: string) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor) return;
      write(
        append(
          now,
          { kind: "payment.client-paid", projectId: actor.projectId, n, ref: ref?.trim() || undefined, by: actor.by },
          stampNow(),
        ),
      );
    },
    /** "Request demand letter" on a stage whose work is done and whose letter is not raised yet. */
    requestDemandLetter: (projectId: ProjectId, n: number) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor) return;
      if (now.events.some((e) => e.kind === "letter.requested" && e.projectId === actor.projectId && e.n === n)) return;
      write(append(now, { kind: "letter.requested", projectId: actor.projectId, n, by: actor.by }, stampNow()));
    },
    /** The client opened a design item: marks its newest version viewed, once. Call from a handler or effect. */
    viewDesignItem: (projectId: ProjectId, id: string) => {
      const now = read();
      const actor = clientActor(now, projectId);
      if (!actor) return;
      const version = latestVersionOf(id, now.events, actor.projectId);
      if (version === 0) return;
      const seeded = seedRecords()
        .designItems.find((d) => d.projectId === actor.projectId && d.id === id)
        ?.versions.find((v) => v.version === version)?.viewedAt;
      const viewed =
        seeded ||
        now.events.some(
          (e) =>
            (e.kind === "design.viewed" || e.kind === "design.decided") &&
            e.projectId === actor.projectId &&
            e.designId === id &&
            e.version === version,
        );
      if (viewed) return;
      write(append(now, { kind: "design.viewed", projectId: actor.projectId, designId: id, version, by: actor.by }, stampNow()));
    },
    /**
     * Someone opened a project thread. Recorded only when the other side has posted since
     * this person last opened it, so it is safe to call each time the thread is shown.
     */
    readThread: (projectId: ProjectId, by: PersonId) => {
      const now = read();
      const client = isClientPerson(by, now);
      // In the order recorded, not by the minute: a post in the same minute as the last read is new.
      const order = recordOrder(now.events);
      const last = [
        ...seedRecords().threadReads.filter((r) => r.projectId === projectId && r.by === by).map((r) => orderKey(r.at, 0)),
        ...now.events.filter((e) => e.kind === "thread.read" && e.projectId === projectId && e.by === by).map((e) => order(`p-${e.id}`, e.at)),
      ].reduce((latest, at) => (at > latest ? at : latest), "");
      const fresh = threadPosts(now.events).some(
        (p) => p.projectId === projectId && p.kind === "post" && isClientPerson(p.by, now) !== client && order(p.id, p.at) > last,
      );
      if (!fresh) return;
      write(append(now, { kind: "thread.read", projectId, by }, stampNow()));
    },

    // ---- The staff writer ----
    /** Records one staff event: called from a handler or the pause timer, never from render. */
    record: (event: NewEvent) => write(applyEvent(read(), event, stampNow())),

    // ---- Signing in ----
    /**
     * Opens the portal as an account (the sample's or one made in this tab): one write sets the
     * session and the staff role. Only a sign-in made here from an invite records the day its
     * person first signed in (saveTabAccount stamps it); the sample's own accounts signed in before
     * the record began, so signing in with one stamps nothing.
     */
    // Poetry, 19 Dec (logins tracked): every sign-in and sign-out is kept in the record as
    // "signed-in" and "signed-out", in the person's name. These are the one write that does not go
    // through usePause or the store's guard (guardedRecord): the account was checked just now by
    // the sign-in route (or the tab's own password check), and a sign-in cannot wait five seconds.
    signIn: (account: DemoAccount | TabAccount) => {
      const at = stampNow();
      const now = forNextPerson(closeOpenSession(read(), at), account.id);
      const { role } = account;
      const fromInvite = "hash" in account;
      write(
        append(
          {
            ...now,
            session: { id: account.id, role, name: account.name },
            lastRole: role === "client" ? now.lastRole : role,
            signedIn: !fromInvite || now.signedIn[account.person] ? now.signedIn : { ...now.signedIn, [account.person]: at },
          },
          { kind: "signed-in", account: account.id, by: account.person },
          at,
        ),
      );
    },
    /** Closes the portal. Everything done in the tab is kept for the next person to sign in. The sign-out is recorded first. */
    signOut: () => {
      const now = read();
      if (!now.session) return;
      const person = sessionPersonIn(now);
      const marked = person ? append(now, { kind: "signed-out", account: now.session.id, by: person }, stampNow()) : now;
      write({ ...forNextPerson(marked, null), session: null });
    },
    /**
     * Saves a sign-in made from an invite and signs it in: the account's salted hash (from
     * prepareSecret), never the password. One sign-in an ID: a second replaces the first.
     */
    saveTabAccount: (account: Omit<TabAccount, "createdAt">) => {
      const full: TabAccount = { ...account, id: normaliseId(account.id), createdAt: stampNow() };
      const now = forNextPerson(closeOpenSession(read(), full.createdAt), full.id);
      write(
        append(
          {
            ...now,
            accounts: [...now.accounts.filter((a) => a.id !== full.id), full],
            session: { id: full.id, role: full.role, name: full.name },
            lastRole: full.role === "client" ? now.lastRole : full.role,
            signedIn: now.signedIn[full.person] ? now.signedIn : { ...now.signedIn, [full.person]: full.createdAt },
          },
          { kind: "signed-in", account: full.id, by: full.person },
          full.createdAt,
        ),
      );
    },

    // ---- The dataset ----
    /**
     * Starts the tab again on a dataset: every event, sign-in made here and choice is cleared, and
     * the page reloads so every screen starts afresh. A session on one of the sample's own
     * accounts is kept; one on a sign-in made here from an invite goes with that sign-in, so the
     * tab is signed out and opens on the sign-in page. Both start on the real day in Bengaluru;
     * the sample is told around it.
     */
    setDataset: (dataset: Dataset) => {
      const now = read();
      const builtIn = !!now.session && !!accountForId(normaliseId(now.session.id));
      write({ ...initialFor(dataset), session: builtIn ? now.session : null, lastRole: now.lastRole });
      window.location.reload();
    },

    // ---- UI state ----
    setLastRole: (role: StaffRole) => {
      if (read().lastRole !== role) write({ ...read(), lastRole: role });
    },
    setScope: (role: StaffRole, id: ProjectId | "all") => write({ ...read(), scope: { ...read().scope, [role]: id } }),
    /** The house a client with more than one looks at (her person menu). */
    setClientProject: (id: ProjectId) => {
      if (read().clientProject !== id) write({ ...read(), clientProject: id });
    },
    setFocusRow: (row: { href: string; id: string } | null) => write({ ...read(), focusRow: row }),
    teach: (key: "legend" | "hold" | `welcome:${string}`) => {
      if (!read().taught[key]) write({ ...read(), taught: { ...read().taught, [key]: true } });
    },
    /** Going back online sends every request saved while offline, in the order they were saved. */
    setOffline: (on: boolean) => {
      const now = read();
      let next: DemoState = { ...now, offline: on };
      if (!on) {
        const at = stampNow();
        for (const e of now.events) {
          if (e.kind !== "request.raised" || !e.queued) continue;
          if (now.events.some((x) => x.kind === "request.sent" && x.no === e.no)) continue;
          next = append(next, { kind: "request.sent", no: e.no, by: e.by }, at);
        }
      }
      write(next);
    },
  };
}

// ---- Who pressed ----
// A write waits five seconds in the pause bar (components/register/recording-pause.tsx) before it
// runs. The person who pressed is taken at the press, and the write runs as them: a sign-out (or
// anyone else signing in) inside the five seconds cannot drop it or give it to someone else.

/** The session a running commit acts for; undefined while no commit runs. */
let pressed: DemoSession | null | undefined;
let pressedView: { base: DemoState; session: DemoSession | null; value: DemoState } | null = null;

const sameSession = (a: DemoSession | null, b: DemoSession | null) => a?.id === b?.id && a?.role === b?.role;

/** Runs `commit` (one synchronous store write) as `session`, the person who pressed. */
export function runAsPresser(session: DemoSession | null, commit: () => void): void {
  const outer = pressed;
  pressed = session;
  try {
    commit();
  } finally {
    pressed = outer;
    pressedView = null;
  }
}

/** The session the writers act for: the presser while a commit runs, else the one signed in. */
function actingSession(state: DemoState): DemoSession | null {
  return pressed === undefined ? state.session : pressed;
}

/** The whole demo state as it stands (while a pause's commit runs, with the presser's session). */
export function getDemoSnapshot(): DemoState {
  if (typeof window === "undefined") return serverSnapshot();
  const state = read();
  if (pressed === undefined || sameSession(pressed, state.session)) return state;
  // Kept per record, so a commit that reads the state many times derives the firm once.
  if (pressedView?.base !== state || pressedView.session !== pressed) pressedView = { base: state, session: pressed, value: { ...state, session: pressed } };
  return pressedView.value;
}

/**
 * Clears everything done in this tab (events, scope, lessons, the no-signal toggle and the
 * session), keeping its dataset. It starts again on the real day, the sample told around it.
 */
export function resetDemo(): void {
  const dataset = typeof window === "undefined" ? initialState.dataset : read().dataset;
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // See read().
  }
  const fresh = initialFor(dataset);
  if (dataset !== DEFAULT_DATASET) write(fresh);
  else {
    // The default dataset needs nothing kept: the tab reads the fresh state until its next write.
    cache = { raw: null, value: fresh };
    adoptState(fresh);
    notify();
  }
}

/** Switches where the state is kept. Only the development gallery uses it, and puts it back when hidden. */
export function setStorageKey(key: string): void {
  if (key === storageKey) return;
  storageKey = key;
  cache = { raw: null, value: initialFor(DEFAULT_DATASET) };
  notify();
}

/**
 * Whether two states hold the same record: the parts the projection and the firm are worked out
 * from (F55). A tap that only moves the screen (the row tapped, the project filter, a hint shown,
 * the role last used, the no-signal toggle, who is signed in) keeps every one of them, so nothing
 * is worked out again for it. Writers keep a part's object when they leave it alone.
 */
export function sameRecord(a: DemoState, b: DemoState): boolean {
  return (
    a === b ||
    (a.events === b.events &&
      a.dataset === b.dataset &&
      a.day === b.day &&
      a.sampleFrom === b.sampleFrom &&
      a.signedIn === b.signedIn &&
      a.designDecisions === b.designDecisions &&
      a.changeDecisions === b.changeDecisions &&
      a.paymentApproved === b.paymentApproved &&
      a.creditsRequested === b.creditsRequested &&
      a.trying === b.trying)
  );
}

// Every screen reads the same projection, so it is worked out once per record.
let projected: { state: DemoState; value: Projection } | null = null;

/** The projection of a state, worked out once per record (sameRecord). For lib/demo-store.tsx. */
export function projectionOf(state: DemoState): Projection {
  if (!projected || !sameRecord(projected.state, state)) {
    projected = { state, value: derive(state) };
  }
  return projected.value;
}

/** Everything the client screens show, derived from what was done in this tab. */
export function useProjection(): Projection {
  const state = useDemoState();
  return projectionOf(state);
}
