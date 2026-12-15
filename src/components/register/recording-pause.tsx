/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getDemoSnapshot, runAsPresser, useNotSaved, type DemoSession } from "@/lib/demo-core";

// Nothing is written to the record at once. A commit waits five seconds in a pause bar that
// names the thing and counts down ("Your request for cement, 120 bags. Sending in 4 seconds.
// Cancel"), then runs: one synchronous store write, and the bar says "Sent" for a moment. Cancel
// writes nothing. Only one pause runs at a time: starting another commits the first at once. A
// pause whose screen is hidden, or whose provider goes away, or whose page is reloaded or closed,
// also commits at once, because the person already confirmed it. There is no undo after
// recording. The person who pressed is taken at the press and the commit runs as them
// (runAsPresser), and Sign out records a running pause first (useFinishPause), so an approval is
// never dropped or given to someone else.

const PAUSE_MS = 5000;
/** How long the "Sent" line stays after a commit. */
const RECEIPT_MS = 4000;

type Verb = "Recording" | "Sending";

/** The word once it is done: "Recorded", "Sent". */
const DONE: Record<Verb, string> = { Recording: "Recorded", Sending: "Sent" };

type PauseStart = {
  verb?: Verb;
  /** What is being recorded, shown in the bar and said by the screen reader: "Your request for cement, 120 bags". */
  what: string;
  commit: () => void;
  /** The control that started it; focus goes back to it on Cancel. */
  origin?: HTMLElement | null;
};

type Pending = {
  verb: Verb;
  what: string;
  /** The register row the pause was started from, if any. */
  rowId: string | null;
  /** Counts the pauses started, so a second pause draws a fresh countdown line. */
  seq: number;
};

type Running = Pending & {
  commit: () => void;
  /** Who was signed in at the press: the commit runs as them. */
  presser: DemoSession | null;
  origin: HTMLElement | null;
  owner: string;
  timer: number;
};

type PauseApi = {
  pending: Pending | null;
  /** The pause just recorded, for the moment its "Sent" line shows; null otherwise. */
  done: Pending | null;
  start: (p: PauseStart, owner: string) => void;
  cancel: () => void;
  /** Commits the running pause at once, if it belongs to `owner` (or to anyone, with no owner). */
  flush: (owner?: string) => void;
  /**
   * For a row to call as a click passes through it, before the button's own handler, so the
   * pause started from it carries the row's id.
   */
  markRow: (rowId: string, target: HTMLElement | null) => void;
};

const PauseContext = createContext<PauseApi | null>(null);

/** The control that has the focus: the button just pressed, in a click or submit handler. */
function activeControl(): HTMLElement | null {
  const el = typeof document === "undefined" ? null : document.activeElement;
  return el instanceof HTMLElement && el !== document.body ? el : null;
}

/** The register row (`data-row-id`) that holds `el`, if any. */
function rowOf(el: HTMLElement | null): { rowId: string; target: HTMLElement | null } | null {
  const row = el?.closest<HTMLElement>("[data-row-id]");
  const rowId = row?.dataset.rowId;
  return rowId ? { rowId, target: el } : null;
}

/**
 * Runs `callback` when this component is hidden (its route is kept but not shown) or goes
 * away. Hidden routes stay mounted, so this is where a timer or a half-done thing is settled.
 * It is a bare layout-effect cleanup, so in development it also runs once straight after
 * mount (StrictMode connects, disconnects and connects again): keep callbacks idempotent and
 * safe to run then, and never let one undo a choice the person just made.
 */
export function useOnHidden(callback: () => void): void {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  useLayoutEffect(() => {
    return () => latest.current();
  }, []);
}

export function PauseProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [done, setDone] = useState<Pending | null>(null);
  const receipt = useRef<number | undefined>(undefined);
  const running = useRef<Running | null>(null);
  const seq = useRef(0);
  // The row a click is passing through. It lives for one event only.
  const lastRow = useRef<{ rowId: string; target: HTMLElement | null } | null>(null);

  const commitRunning = useCallback(() => {
    const run = running.current;
    if (!run) return;
    running.current = null;
    window.clearTimeout(run.timer);
    setPending(null);
    runAsPresser(run.presser, run.commit);
    // The receipt: "Sent", with the thing, for a moment.
    setDone({ verb: run.verb, what: run.what, rowId: run.rowId, seq: run.seq });
    window.clearTimeout(receipt.current);
    receipt.current = window.setTimeout(() => setDone(null), RECEIPT_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(receipt.current), []);

  const api = useMemo<PauseApi>(
    () => ({
      pending,
      done,
      start: (p, owner) => {
        // One pause at a time: the one already running is recorded now.
        commitRunning();
        // The row the pause came from: one marked as the click passed through it, else the row
        // that holds the control that started it (the panel's own button sits inside its row),
        // so closing that row's panel backs out of this pause.
        const row = lastRow.current ?? rowOf(p.origin ?? activeControl());
        lastRow.current = null;
        seq.current += 1;
        const next: Running = {
          verb: p.verb ?? "Recording",
          what: p.what,
          rowId: row?.rowId ?? null,
          seq: seq.current,
          commit: p.commit,
          presser: getDemoSnapshot().session,
          origin: p.origin ?? row?.target ?? null,
          owner,
          timer: window.setTimeout(commitRunning, PAUSE_MS),
        };
        running.current = next;
        setDone(null);
        setPending({ verb: next.verb, what: next.what, rowId: next.rowId, seq: next.seq });
      },
      cancel: () => {
        const run = running.current;
        if (!run) return;
        running.current = null;
        window.clearTimeout(run.timer);
        setPending(null);
        // After the bar has gone and the control is drawn again: a control that was set
        // aside while the pause ran takes focus only once it is back.
        const origin = run.origin;
        window.setTimeout(() => {
          if (origin?.isConnected) origin.focus();
        }, 0);
      },
      flush: (owner) => {
        if (running.current && (owner === undefined || running.current.owner === owner)) commitRunning();
      },
      markRow: (rowId, target) => {
        lastRow.current = { rowId, target };
        // A task, not a microtask: a real click runs microtasks between its capture and
        // bubble listeners, and the row must still be known when the button's handler runs.
        window.setTimeout(() => {
          if (lastRow.current?.rowId === rowId) lastRow.current = null;
        }, 0);
      },
    }),
    [pending, done, commitRunning],
  );

  // Escape cancels, wherever the focus is.
  useEffect(() => {
    if (!pending) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") api.cancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, api]);

  // The page reloaded, closed or put away (a phone switching apps may never come back to it):
  // whatever is running was confirmed, so record it now rather than lose it (F62).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") commitRunning();
    };
    window.addEventListener("pagehide", commitRunning);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", commitRunning);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [commitRunning]);

  // The provider itself hidden or gone: whatever is running was confirmed, so record it.
  useOnHidden(commitRunning);

  return <PauseContext value={api}>{children}</PauseContext>;
}

/** Used when a screen has no provider: the commit is made at once. Only the gallery does this. */
function noProvider(): PauseApi {
  return {
    pending: null,
    done: null,
    start: (p) => p.commit(),
    cancel: () => {},
    flush: () => {},
    markRow: () => {},
  };
}

const FALLBACK = noProvider();

/**
 * Records whatever pause is running now, whoever started it. Sign out calls it before the session
 * ends, so a decision made in the last five seconds is kept, as the person who made it.
 */
export function useFinishPause(): () => void {
  const api = useContext(PauseContext) ?? FALLBACK;
  return () => api.flush();
}

/**
 * Starts and cancels the pause. Call `start` from a click or submit handler, never from an
 * effect. A pause started here and still running when this component is hidden commits at once.
 */
export function usePause(): {
  /** The pause running on this page, whoever started it. `rowId` is the row it came from. */
  pending: Pending | null;
  start(p: PauseStart): void;
  cancel(): void;
} {
  const api = useContext(PauseContext) ?? FALLBACK;
  const owner = useId();
  useOnHidden(() => api.flush(owner));
  return {
    pending: api.pending,
    start: (p) => api.start(p, owner),
    cancel: api.cancel,
  };
}

const SECONDS = PAUSE_MS / 1000;

/** "Sending in 4 seconds", "Recording in 1 second". */
function countWords(verb: Verb, left: number): string {
  return `${verb} in ${left} ${left === 1 ? "second" : "seconds"}`;
}

/** The seconds left, counted down from five; a fresh bar (a new `key`) starts again. */
function useSecondsLeft(): number {
  const [left, setLeft] = useState(SECONDS);
  useEffect(() => {
    const timer = window.setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return left;
}

function Bar({ p, onCancel, spoken }: { p: Pending; onCancel?: () => void; spoken: boolean }) {
  const left = useSecondsLeft();
  return (
    <div className="pause-bar">
      {/* Said once when it starts; the count on screen moves each second without being said again. */}
      {spoken && <span className="sr-only">{`${countWords(p.verb, SECONDS)}: ${p.what}.`}</span>}
      <p className="pause-words" aria-hidden="true">
        <span className="pause-what">{p.what}</span>
        <span className="pause-count">{countWords(p.verb, left)}</span>
      </p>
      {onCancel && (
        <button type="button" className="btn btn-quiet pause-cancel min-h-11 shrink-0 px-4" onClick={onCancel}>
          Cancel
        </button>
      )}
      <span className="pause-line" aria-hidden="true" />
    </div>
  );
}

/** The receipt once a pause is recorded: "Sent" and the thing. */
function Receipt({ p }: { p: Pending }) {
  return (
    <div className="pause-bar pause-done">
      <p className="pause-words">
        <span className="pause-what">{p.what}</span>
        <span className="pause-count">{DONE[p.verb]}</span>
      </p>
    </div>
  );
}

/** Said when the tab's storage is full: work goes on, but only in memory (F37). */
function NotSaved() {
  return (
    <p className="pause-bar pause-not-saved">
      <span className="pause-words">
        <span className="pause-what">Not being saved</span>
        <span className="pause-count">This tab is full. Work from now on is lost if you reload or close it.</span>
      </span>
    </p>
  );
}

/**
 * The bar along the bottom of the screen: above the tab bar on a phone. Rendered once by the
 * staff shell and once by the client layout. Its status line is always there, so the words
 * are announced when a pause starts, when it is recorded, and when the tab stops saving.
 */
export function PauseBar() {
  const api = useContext(PauseContext) ?? FALLBACK;
  const notSaved = useNotSaved();
  return <PauseDock pending={api.pending} done={api.done} notSaved={notSaved} onCancel={api.cancel} />;
}

/** What the dock shows for a given moment: the pause, else the receipt, and the not-saved line. Drawn by PauseBar. */
export function PauseDock({ pending: p, done, notSaved, onCancel }: { pending: Pending | null; done: Pending | null; notSaved: boolean; onCancel: () => void }) {
  const receipt = p ? null : done;
  return (
    <div className="pause-dock no-print" role="status">
      {notSaved && <NotSaved />}
      {p && <Bar key={p.seq} p={p} spoken onCancel={onCancel} />}
      {receipt && <Receipt key={receipt.seq} p={receipt} />}
    </div>
  );
}
