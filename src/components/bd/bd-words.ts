/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { DraftView, ProjectView } from "@/lib/firm";
import { formatDate } from "@/lib/format";
import { daysText } from "@/lib/words";

// Small sayings shared by the business development screens. Pure, so pages and drafts
// say the same thing the same way.

/**
 * Reads the pin out of a Google Maps link: `?q=13.139,77.487`, `query=` or `ll=`, or the
 * `@13.139,77.487,17z` form. Null when the link carries no pin.
 */
export function parseMaps(link: string): { lat: number; lng: number } | null {
  const text = link.trim();
  if (!text) return null;
  const query = /[?&](?:q|query|ll)=(-?\d{1,3}(?:\.\d+)?)\s*(?:,|%2C)\s*(-?\d{1,3}(?:\.\d+)?)/i.exec(text);
  const at = /@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/.exec(text);
  const match = query ?? at;
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** "Coordinates 13.1390, 77.4870". */
export function coordinateWords(lat: number, lng: number): string {
  return `Coordinates ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

/** "Signed in 13 Jan 2026." or "Not signed in yet." */
export function signInWords(p: ProjectView): string {
  return p.clientSignedInOn ? `Signed in ${formatDate(p.clientSignedInOn)}.` : "Not signed in yet.";
}

/**
 * The name a draft goes by: what step 1 calls it, or Kulkarni Eco Home for the seeded one. A
 * converted lead's draft reads its owner from the enquiry until step 1 is saved ("Nair Residence").
 */
export function draftName(d: Pick<DraftView, "id" | "step1"> & Partial<Pick<DraftView, "prefill">>): string {
  const s1 = d.step1 ?? d.prefill?.step1;
  if (s1?.name) return s1.name;
  if (d.id === "kulkarni") return "Kulkarni Eco Home";
  const surname = s1?.clients[0]?.split(" ").slice(-1)[0];
  // The name the house opens with ("Nair Residence"), so the client keeps one name throughout.
  return surname ? `${surname} Residence` : "New project";
}

/** What a draft is called once it is opened: its project's name ("Nair Residence"), else draftName. */
export function openedName(d: Pick<DraftView, "id" | "step1" | "projectId"> & Partial<Pick<DraftView, "prefill">>, projectName: string | undefined): string {
  return (d.projectId && projectName) || draftName(d);
}

/** "Aditi and Mohan": the first names of the people on an agreement. */
export function firstNames(clients: string[]): string {
  const firsts = clients.map((name) => name.split(" ")[0]).filter(Boolean);
  if (firsts.length <= 1) return firsts[0] ?? "the client";
  return `${firsts.slice(0, -1).join(", ")} and ${firsts[firsts.length - 1]}`;
}

/** A budget as BD says it: "₹75 L", "₹1.2 Cr". */
export function budgetWords(amount: number): string {
  if (!(amount > 0)) return "Not given";
  if (amount >= 1e7) return `₹${trimZero(amount / 1e7)} Cr`;
  if (amount >= 1e5) return `₹${trimZero(amount / 1e5)} L`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function trimZero(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

/** "12 days" at a level, "Today" when it moved today. */
export function idleWords(days: number): string {
  return days <= 0 ? "Today" : daysText(days);
}
