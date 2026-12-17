/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { SignOutButton } from "@/components/sign-out";
import { sessionPersonOf, useDemo, useFirm } from "@/lib/demo-store";
import type { Firm } from "@/lib/firm";
import { isHeadArchitect, type Person, type StaffRole } from "@/lib/firm-data";
import { viewerIdOf } from "./project-switch";

// Who you are on this screen. In the rail it is the person block; on a phone, the initials
// button in the board opens it, with the guide, signing out and the privacy note.

/** "Head Architect", or "Senior architect, Project Head": the title, and the Project Head flag when it holds. */
function personTitle(person: Person, firm: Firm): string {
  // The Head Architect is named as such, on his own menu too (F68).
  if (isHeadArchitect(person.id)) return "Head Architect";
  const head = firm.projects.some((p) => p.phase !== "draft" && p.team.head === person.id);
  return head ? `${person.title}, Project Head` : person.title;
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
}

export function PersonMenu({
  role,
  variant = "button",
  spread = false,
}: {
  role: StaffRole;
  variant?: "rail" | "button";
  /** On a phone, open under the whole row the button sits in (the nearest positioned box). */
  spread?: boolean;
}) {
  const demo = useDemo();
  const firm = useFirm();
  const ref = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const viewed = firm.person(viewerIdOf(role, demo.session));
  // The admin may open another role's screens: she stays herself here, and the menu says whose
  // screen she is viewing ("Viewing Prakash's screen"), not his name as if she were him.
  const signedIn = firm.person(sessionPersonOf(demo.session) ?? "");
  const viewing = signedIn && viewed && signedIn.id !== viewed.id ? viewed : null;
  const person = viewing ? signedIn : viewed;

  // A menu is a passing thing: it is closed when this screen is hidden.
  useLayoutEffect(() => {
    const details = ref.current;
    return () => {
      if (details) details.open = false;
    };
  }, []);

  if (!person) return null;

  const close = (focus: boolean) => {
    if (ref.current) ref.current.open = false;
    if (focus) summaryRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key === "Escape" && ref.current?.open) {
      event.stopPropagation();
      close(true);
    }
  };

  const item = "flex min-h-11 w-full cursor-pointer items-center rounded-xl px-2.5 text-left text-17 hover:bg-white/70";
  // A quiet line under signing out: what the portal keeps, for anyone who asks.
  const quiet = "flex min-h-11 w-full items-center rounded-xl px-2.5 text-left text-15 text-ink-soft hover:bg-white/70";

  const panel = (
    <div
      className={`glass-pop absolute top-full z-40 mt-2 grid gap-2 p-1.5 text-ink ${
        spread ? "max-lg:inset-x-0 lg:right-0 lg:w-[min(20rem,calc(100vw-32px))]" : "right-0 w-[min(20rem,calc(100vw-32px))]"
      }`}
    >
      <p className="px-2.5 pt-1.5 text-15">
        <span className="block font-semibold">{person.name}</span>
        <span className="block text-ink-soft">{viewing ? `Viewing ${viewing.first}'s screen` : personTitle(person, firm)}</span>
      </p>
      <ul className="border-t border-ink/10 pt-1">
        <li>
          <Link href={`/help/${role}`} className={item} onNavigate={() => close(false)}>
            Guide
          </Link>
        </li>
        <li>
          <SignOutButton className={item} onDone={() => close(false)} />
        </li>
        <li>
          <Link href="/privacy" className={quiet} onNavigate={() => close(false)}>
            Privacy
          </Link>
        </li>
      </ul>
    </div>
  );

  if (variant === "rail") {
    // The rail already has signing out in its foot, so the person block is a plain block. The
    // avatar stands on the rail's one left edge, under the mark; a folded rail keeps the avatar.
    return (
      <div className="rail-person grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-xl px-3.5 py-2" title={person.name}>
        <span
          aria-hidden="true"
          className="row-span-2 grid size-9 place-items-center rounded-full bg-rosewood text-13 font-semibold text-lime"
        >
          {initials(person.name)}
        </span>
        <span className="rail-label truncate text-15 font-semibold leading-snug">{person.name}</span>
        <span className="rail-label line-clamp-2 text-13 leading-snug text-ink-soft">{viewing ? `Viewing ${viewing.first}'s screen` : personTitle(person, firm)}</span>
      </div>
    );
  }

  return (
    <details ref={ref} className={`shrink-0 ${spread ? "max-lg:static lg:relative" : "relative"}`} onKeyDown={onKeyDown}>
      <summary
        ref={summaryRef}
        className="person-button grid size-11 cursor-pointer list-none place-items-center rounded-full bg-lime/12 text-15 font-semibold hover:bg-lime/20 [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden="true">{initials(person.name)}</span>
        <span className="sr-only">{person.name}, your menu</span>
      </summary>
      {panel}
    </details>
  );
}
