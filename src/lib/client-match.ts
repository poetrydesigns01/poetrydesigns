/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { Person, ProjectOwner } from "./firm-data";
import { seedRecords } from "./seed";

// Which houses a client person owns, decided by who she is and not by her name: two homeowners
// often share one. A client added in this tab (an owner of a draft opened here, or of a running
// project brought in) is matched by her email against the house's client email and its owners'
// emails. Only the sample's own clients also match by name, and only on the sample's own houses,
// which name a co-owner without his email.

/** A house as the match reads it: a ProjectSeed or a ProjectView has every field. */
export type ClientHouse = { id: string; clients: string[]; clientEmail: string; owners?: Pick<ProjectOwner, "email">[] };

/** A person as the match reads it. */
export type ClientWho = Pick<Person, "id" | "role" | "name" | "email">;

/** An email as it is compared: trimmed and lower case, "" for none. */
function mailKey(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

/** The emails a house's clients sign in with: its client email and each owner's, compared as mailKey. */
export function houseEmails(house: ClientHouse): Set<string> {
  return new Set([house.clientEmail, ...(house.owners ?? []).map((o) => o.email)].map(mailKey).filter(Boolean));
}

/**
 * Whether a client person is a client of a house: her email is on it, or she is one of the
 * sample's own clients named on one of the sample's own houses. Never for staff.
 */
export function isClientOfHouse(house: ClientHouse, person: ClientWho | null | undefined): boolean {
  if (!person || person.role !== "client") return false;
  const mail = mailKey(person.email);
  if (mail && houseEmails(house).has(mail)) return true;
  if (!house.clients.includes(person.name)) return false;
  const seed = seedRecords();
  return seed.people.some((p) => p.id === person.id && p.role === "client") && seed.projects.some((p) => p.id === house.id);
}
