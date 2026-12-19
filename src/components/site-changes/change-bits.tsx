/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/admin/glass-kit";
import { Lightbox, PhotoArt, type ChatPhoto } from "@/components/thread/photos";
import "@/components/thread/chat.css";
import type { ChatImage } from "@/lib/firm-data";
import { datePart, formatShortDate } from "@/lib/format";

// The small parts every client change screen shares (the client's stage list and Changes page,
// the staff change page, the project's stages): the hold line with its day counter, the steps as a
// short list, the client's photo, and the card a role sees where a screen is not theirs.

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readHash(): string {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/** The address's #anchor without the "#" ("change-sc-e12"), kept in step with links on the page; "" on the server. */
export function useHash(): string {
  return useSyncExternalStore(subscribeHash, readHash, () => "");
}

/** Two bars: a stage on hold. */
export function PauseIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M7.5 5v10M12.5 5v10" />
    </svg>
  );
}

/**
 * The hold on a stage, as a line: red with two bars while it holds the work ("On hold 3 days at
 * your request"), green with a tick once work goes on. Nothing for no words.
 */
export function HoldLine({ words, holding, className = "" }: { words: string; holding: boolean; className?: string }) {
  if (!words) return null;
  return (
    <p className={`flex items-center gap-1.5 text-15 ${holding ? "late-text" : "font-semibold text-kota"} ${className}`}>
      {holding ? <PauseIcon /> : <Icon name="check" />}
      <span>{words}</span>
    </p>
  );
}

type Step = { key: string; words: string; state: "done" | "current" | "to-come" | "skipped"; at?: string };

/** "12 Dec": the day of a stamp. */
export function dayOf(at: string): string {
  return formatShortDate(datePart(at));
}

/**
 * A change's steps, top to bottom: a tick for each one done (with its day), a ring for the one
 * it waits on, a dot for those to come. Steps that will not happen are left out.
 */
export function StepList({ steps, label }: { steps: Step[]; label: string }) {
  const shown = steps.filter((s) => s.state !== "skipped");
  return (
    <ol className="grid gap-1" aria-label={label}>
      {shown.map((s) => (
        <li key={s.key} className="flex items-center gap-2 text-15">
          <span
            className={`grid size-5 shrink-0 place-items-center rounded-full ${
              s.state === "done" ? "bg-kota text-lime" : s.state === "current" ? "border-2 border-brass-deep" : "border border-ink/25"
            }`}
            aria-hidden="true"
          >
            {s.state === "done" && <Icon name="check" className="size-3" />}
          </span>
          <span className={s.state === "to-come" ? "text-ink-soft" : s.state === "current" ? "font-semibold text-ink" : "text-ink"}>
            {s.words}
            <span className="sr-only">{s.state === "done" ? ", done" : s.state === "current" ? ", next" : ", to come"}</span>
          </span>
          {s.at && <span className="figure ml-auto shrink-0 text-13 text-ink-soft">{dayOf(s.at)}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The client's photo of what she wants changed: a small tile that opens full size. */
export function ChangePhoto({ photo, caption, className = "w-24" }: { photo: ChatImage; caption: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const photos: ChatPhoto[] = [{ type: "image", image: photo }];
  return (
    <>
      <button type="button" className={`chat-photo shrink-0 ${className}`} onClick={() => setOpen(true)} aria-label={`Open the photo, ${caption}`}>
        <PhotoArt photo={photos[0]} from={caption} />
      </button>
      <Lightbox open={open} photos={photos} index={0} caption={caption} from={caption} onIndex={() => {}} onClose={() => setOpen(false)} />
    </>
  );
}

/** What a role reads on a screen that is not theirs: one plain card. */
export function NotOnYourScreens({ words }: { words: string }) {
  return (
    <section className="glass mt-4 grid justify-items-center gap-2 px-4 py-8 text-center" role="status">
      <span className="grid size-12 place-items-center rounded-full bg-ink/10 text-ink-soft" aria-hidden="true">
        <Icon name="lock" className="size-6" />
      </span>
      <h2 className="text-17 font-semibold text-ink">Not on your screens</h2>
      <p className="max-w-sm text-15 text-ink-soft">{words}</p>
    </section>
  );
}
