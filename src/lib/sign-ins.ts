/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { SignInSession } from "./firm";
import { datePart, formatShortDate, shortWeekdayDate } from "./format";

// Sign-ins in words (Poetry, 19 Dec: logins tracked), for the house's Project Manager (Site team)
// and the admin (People). A site engineer never sees anyone's. Times are the 24-hour clock the
// record keeps ("08:12"). Pure.

/** "08:12" from a stamp. */
function clockOf(at: string): string {
  return at.slice(11, 16);
}

/** "In today 08:12", "Last in 17 Dec", or "Not signed in yet". */
export function signInChipWords(sessions: SignInSession[], today: string): string {
  const last = sessions[0];
  if (!last) return "Not signed in yet";
  return datePart(last.at) === today ? `In today ${clockOf(last.at)}` : `Last in ${formatShortDate(datePart(last.at))}`;
}

/** "Last signed in today 08:12", "Last signed in 17 Dec, 08:21", or "Not signed in yet" (People). */
export function lastSignedInWords(sessions: SignInSession[], today: string): string {
  const last = sessions[0];
  if (!last) return "Not signed in yet";
  return datePart(last.at) === today ? `Last signed in today ${clockOf(last.at)}` : `Last signed in ${formatShortDate(datePart(last.at))}, ${clockOf(last.at)}`;
}

/** "Wed 17 Dec · 08:21 – 18:04"; with no sign-out, "Wed 17 Dec · 08:21". */
export function sessionWords(s: SignInSession): string {
  return `${shortWeekdayDate(s.at)} · ${clockOf(s.at)}${s.out ? ` – ${clockOf(s.out)}` : ""}`;
}

/** How many sessions a row unfolds to. */
export const SESSIONS_SHOWN = 5;
