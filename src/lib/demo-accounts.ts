/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { PersonId } from "./firm-data";
import { CLIENT_HOME, HOME_HREF } from "./staff-routes";

// Demo-only accounts: who can sign in, and the screen each one opens (the staff their Projects
// page, the client her house: staff-routes.ts). The browser gets this
// list so the sign-in card can recognise an ID as it is typed. It holds no passwords: those
// are checked on the server (app/api/sign-in), against salted keys the browser never sees.
// The session itself stays a flag in the tab, so this is still not real security.

export type DemoAccount = {
  /** What is typed in the ID field. "@poetrydesigns.in" may be added after it. */
  id: string;
  person: PersonId;
  name: string;
  role: "client" | "bd" | "architect" | "site" | "finance" | "admin";
  title: string;
  /** The screen signing in opens: the role's Projects page (HOME_HREF), or the client's house. */
  home: string;
};

export const ACCOUNTS: DemoAccount[] = [
  {
    id: "meera.iyer",
    person: "meera",
    name: "Meera Iyer",
    role: "client",
    title: "Homeowner",
    home: CLIENT_HOME,
  },
  {
    id: "rohan.menon",
    person: "rohan",
    name: "Rohan Menon",
    role: "bd",
    title: "Business Head",
    home: HOME_HREF.bd,
  },
  {
    id: "kavya.reddy",
    person: "kavya",
    name: "Kavya Reddy",
    role: "bd",
    title: "Business executive",
    home: HOME_HREF.bd,
  },
  {
    id: "vikram.desai",
    person: "vikram",
    name: "Vikram Desai",
    role: "architect",
    title: "Head Architect",
    home: HOME_HREF.architect,
  },
  {
    id: "ananya.rao",
    person: "ananya",
    name: "Ananya Rao",
    role: "architect",
    title: "Junior architect",
    home: HOME_HREF.architect,
  },
  {
    id: "suresh.gowda",
    person: "suresh",
    name: "Suresh Gowda",
    role: "site",
    title: "Project Manager",
    home: HOME_HREF.site,
  },
  {
    id: "manjunath.k",
    person: "manjunath",
    name: "Manjunath K",
    role: "site",
    title: "Project Manager",
    home: HOME_HREF.site,
  },
  {
    id: "ravi.kumar",
    person: "ravi",
    name: "Ravi Kumar",
    role: "site",
    title: "Site engineer",
    home: HOME_HREF.site,
  },
  {
    id: "harish.naik",
    person: "harish",
    name: "Harish Naik",
    role: "site",
    title: "Site engineer",
    home: HOME_HREF.site,
  },
  {
    id: "prakash.hegde",
    person: "prakash",
    name: "Prakash Hegde",
    role: "finance",
    title: "Procurement lead",
    home: HOME_HREF.finance,
  },
  {
    id: "divya.shenoy",
    person: "divya",
    name: "Divya Shenoy",
    role: "finance",
    title: "Accountant",
    home: HOME_HREF.finance,
  },
  {
    id: "shalini.murthy",
    person: "shalini",
    name: "Shalini Murthy",
    role: "admin",
    title: "Operations head and admin",
    home: HOME_HREF.admin,
  },
];

/** The firm's email domain, which may be typed after an ID. */
export const ID_DOMAIN = "@poetrydesigns.in";

/** An ID as the accounts are keyed: trimmed, lower case, without "@poetrydesigns.in". */
export function normaliseId(id: string): string {
  const key = id.trim().toLowerCase();
  return key.endsWith(ID_DOMAIN) ? key.slice(0, -ID_DOMAIN.length) : key;
}

/** The account an ID names: trimmed, any case, with or without "@poetrydesigns.in". */
export function accountForId(id: string): DemoAccount | undefined {
  const key = normaliseId(id);
  return ACCOUNTS.find((account) => account.id === key);
}

/**
 * What POST /api/sign-in answers: 200 with the account the pair signs in to, 401 when the ID
 * and password do not match, and 400 when the request is not an ID and a password.
 */
export type SignInReply = { ok: true; accountId: string } | { ok: false; error: string };
