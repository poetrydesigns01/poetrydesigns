/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The shared harness for the tests (npm test): an in-memory browser tab (sessionStorage with an
// optional size limit, as a full tab has), and the portal's own store, writers and screens loaded
// straight from src through jiti, which the project already has (it comes with Tailwind and
// ESLint). Nothing here runs a server or a browser.

import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(ROOT, "src", p).replace(/\\/g, "/");

export const KEY = "poetry-demo-state";
export const store = new Map();
/** The tab's storage limit in characters (key and value, as browsers count); Infinity for none. */
export const limits = { quota: Infinity };

const used = (skip) => {
  let n = 0;
  for (const [k, v] of store) if (k !== skip) n += k.length + v.length;
  return n;
};

globalThis.window = {
  sessionStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      const s = String(v);
      if (used(k) + k.length + s.length > limits.quota) {
        const e = new Error("The quota has been exceeded.");
        e.name = "QuotaExceededError";
        throw e;
      }
      store.set(k, s);
    },
    removeItem: (k) => store.delete(k),
  },
  location: { reload() {}, assign() {}, origin: "http://localhost:3000", hash: "" },
  addEventListener() {},
  removeEventListener() {},
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
};

const req = createRequire(path.join(ROOT, "package.json"));
// Screens read the store through useSyncExternalStore; on the server pass it reads the tab directly.
req("react").useSyncExternalStore = (subscribe, get) => get();

const { createJiti } = await import(pathToFileURL(path.join(ROOT, "node_modules/jiti/lib/jiti.mjs")).href);
export const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: true, alias: { "@/": `${src("")}/` }, jsx: true });
export const load = (p) => jiti.import(src(p));

export const React = await jiti.import(path.join(ROOT, "node_modules/react/index.js"));
export const { renderToString } = await jiti.import(path.join(ROOT, "node_modules/react-dom/server.node.js"));
globalThis.React = React;

export const ds = await load("lib/demo-store.tsx");
export const core = await load("lib/demo-core.tsx");
const { deriveFirm } = await load("lib/firm.ts");

/** The sample's own sign-ins, by first name. */
export const PEOPLE = {
  shalini: { id: "shalini.murthy", role: "admin", name: "Shalini Murthy" },
  vikram: { id: "vikram.desai", role: "architect", name: "Vikram Desai" },
  ananya: { id: "ananya.rao", role: "architect", name: "Ananya Rao" },
  suresh: { id: "suresh.gowda", role: "site", name: "Suresh Gowda" },
  manjunath: { id: "manjunath.k", role: "site", name: "Manjunath K" },
  // Poetry, 19 Dec: the site engineers' own logins (Ravi on Bhat under Manjunath, Harish on Iyer under Suresh).
  ravi: { id: "ravi.kumar", role: "site", name: "Ravi Kumar" },
  harish: { id: "harish.naik", role: "site", name: "Harish Naik" },
  rohan: { id: "rohan.menon", role: "bd", name: "Rohan Menon" },
  prakash: { id: "prakash.hegde", role: "finance", name: "Prakash Hegde" },
  meera: { id: "meera.iyer", role: "client", name: "Meera Iyer" },
};

/**
 * A fresh tab on a dataset, signed in as `session`. The sample is pinned to the day it was
 * written ("2026-11-11") unless a day is given; empty data starts on "2026-12-10".
 */
export function start(dataset, session, day) {
  store.clear();
  limits.quota = Infinity;
  const pinned = day ?? (dataset === "empty" ? "2026-12-10" : "2026-11-11");
  store.set(KEY, JSON.stringify({ dataset, day: pinned, session, lastRole: session?.role }));
}

/** Signs in as someone else in the same tab, as the sign-in page would. */
export function signIn(who) {
  const s = JSON.parse(store.get(KEY));
  s.session = who;
  store.set(KEY, JSON.stringify(s));
}

let demo;
function Grab() {
  demo = ds.useDemo();
  return null;
}
/** The writers, as a screen gets them. */
export const grab = () => {
  renderToString(React.createElement(Grab));
  return demo;
};
export const snap = () => ds.getDemoSnapshot();
export const firm = () => deriveFirm(ds.getDemoSnapshot());
const hooks = req("next/dist/shared/lib/hooks-client-context.shared-runtime.js");
const appCtx = req("next/dist/shared/lib/app-router-context.shared-runtime.js");
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
/** A screen inside the router's contexts, at an address. */
export const wrap = (el, pathname = "/staff/admin", search = "") =>
  React.createElement(
    appCtx.AppRouterContext.Provider,
    { value: router },
    React.createElement(
      hooks.PathnameContext.Provider,
      { value: pathname },
      React.createElement(hooks.SearchParamsContext.Provider, { value: new URLSearchParams(search) }, el),
    ),
  );

/** The visible words of some HTML. */
export const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
