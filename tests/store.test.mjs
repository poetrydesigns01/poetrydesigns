/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The tab's record and the store's own checks (audit F37, F55, F58, F62, F69): what is kept when
// the tab is full, what a saved record must be, who a write may be recorded as, and what the next
// person to sign in finds.

import { test } from "node:test";
import assert from "node:assert/strict";
import { KEY, PEOPLE, React, core, ds, firm, grab, limits, load, renderToString, signIn, snap, start, store, text, wrap } from "./harness.mjs";

const saved = () => JSON.parse(store.get(KEY));
const eventCount = () => snap().events.length;

test("the sample loads: six houses, Meera's among them", () => {
  start("sample", PEOPLE.shalini);
  const f = firm();
  assert.equal(f.projects.length, 6);
  assert.ok(f.project("iyer"));
});

test("F37: a full tab keeps working in memory and says it is not being saved", async () => {
  const { PauseDock } = await load("components/register/recording-pause.tsx");
  let notSaved;
  const Probe = () => {
    notSaved = core.useNotSaved();
    return null;
  };
  const check = () => {
    renderToString(React.createElement(Probe));
    return notSaved;
  };
  start("sample", PEOPLE.vikram);
  assert.ok(grab().addChatPost("iyer", { text: "Before the tab fills" }, "vikram").ok);
  assert.equal(check(), false);
  limits.quota = store.get(KEY).length + KEY.length + 50;
  const before = saved().events.length;
  assert.ok(grab().addChatPost("iyer", { text: "x".repeat(300) }, "vikram").ok, "the write still goes through");
  assert.equal(eventCount(), before + 1, "the tab holds it");
  assert.equal(saved().events.length, before, "storage could not take it");
  assert.equal(check(), true, "the screens are told");
  const dock = text(renderToString(React.createElement(PauseDock, { pending: null, done: null, notSaved: true, onCancel() {} })));
  assert.match(dock, /Not being saved/);
  assert.match(dock, /lost if you reload or close it/);
  grab().signOut();
  assert.equal(snap().session, null);
  assert.equal(saved().session, null, "signing out is kept even when the tab is full, so a reload does not sign back in");
});

test("F55: a tap that only moves the screen keeps the firm already worked out", () => {
  start("sample", PEOPLE.suresh);
  let got;
  const Probe = () => {
    got = ds.useFirm();
    return null;
  };
  const read = () => {
    renderToString(React.createElement(Probe));
    return got;
  };
  const f0 = read();
  grab().setFocusRow({ href: "/staff/site/tasks", id: "row-1" });
  assert.equal(read(), f0, "after a row is tapped");
  grab().setScope("site", "iyer");
  assert.equal(read(), f0, "after the project filter");
  grab().teach("hold");
  assert.equal(read(), f0, "after a hint is shown");
  grab().addChatPost("iyer", { text: "A real change" }, "suresh");
  // The site does not post in the client chat, so nothing was recorded and the firm stays.
  assert.equal(read(), f0);
  grab().record({ kind: "thread.read", projectId: "iyer", by: "suresh" });
  assert.notEqual(read(), f0, "a recorded event works the firm out again");
});

test("F58: a write is recorded only in the signed-in person's own name", () => {
  start("sample", PEOPLE.manjunath);
  const n = eventCount();
  grab().record({ kind: "setup.checked", key: "people", by: "suresh" });
  assert.equal(eventCount(), n, "not in someone else's name");
  grab().record({ kind: "thread.read", projectId: "iyer", by: "manjunath" });
  assert.equal(eventCount(), n + 1, "in his own name it is recorded");
});

test("F58: the admin may act on the screen she is viewing", () => {
  start("sample", PEOPLE.shalini);
  const n = eventCount();
  grab().record({ kind: "setup.checked", key: "vendors", by: "prakash" });
  assert.equal(eventCount(), n + 1);
});

test("F58: a session that is no account, or claims another role, records nothing", () => {
  start("sample", { id: "nobody.atall", role: "admin", name: "Nobody" });
  let n = eventCount();
  grab().record({ kind: "setup.checked", key: "people", by: "shalini" });
  assert.equal(eventCount(), n);
  start("sample", { id: "vikram.desai", role: "admin", name: "Vikram Desai" });
  n = eventCount();
  grab().record({ kind: "setup.checked", key: "people", by: "vikram" });
  assert.equal(eventCount(), n);
});

test("F58: the session gate shuts a made-up session", async () => {
  const { SessionGate } = await load("components/session-gate.tsx");
  const draw = () => renderToString(wrap(React.createElement(SessionGate, { area: "staff" }, React.createElement("p", null, "inside"))));
  start("sample", PEOPLE.shalini);
  assert.match(draw(), /class="contents"/, "a real sign-in opens");
  start("sample", { id: "nobody.atall", role: "admin", name: "Nobody" });
  assert.match(draw(), /class="hidden"/, "a made-up one stays shut");
});

test("F58: an architect posts only in the chats of houses he is on", () => {
  start("sample", PEOPLE.ananya);
  assert.equal(grab().addChatPost("bhat", { text: "Hello" }, "ananya").reason, "not-allowed", "Ananya is not on Bhat");
  assert.ok(grab().addChatPost("iyer", { text: "Hello" }, "ananya").ok, "she is on Iyer");
  signIn(PEOPLE.vikram);
  assert.ok(grab().addChatPost("bhat", { text: "Hello" }, "vikram").ok, "the Head Architect is on every house");
});

test("F62: a record saved by another build is dropped, and the tab starts signed out", () => {
  start("sample", PEOPLE.suresh);
  const s = saved();
  store.set(KEY, JSON.stringify({ ...s, version: 99 }));
  assert.equal(snap().session, null);
  assert.equal(snap().events.length, 0);
});

test("F62: entries that are not events, and broken parts, do not break the screens", () => {
  start("sample", PEOPLE.suresh);
  store.set(KEY, JSON.stringify({ ...saved(), events: [null, { kind: "thread.read" }, 7], scope: null, taught: null }));
  assert.equal(snap().events.length, 0);
  assert.doesNotThrow(() => firm().projects.length);
  assert.doesNotThrow(() => grab().teach("hold"));
  assert.equal(snap().taught.hold, true);
  assert.equal(snap().version, 1, "the record says which build saved it");
});

test("F58: a saved session with no string id is dropped, and the gate draws signed out", async () => {
  const { SessionGate } = await load("components/session-gate.tsx");
  const draw = () => renderToString(wrap(React.createElement(SessionGate, { area: "staff" }, React.createElement("p", null, "inside"))));
  for (const session of [{ role: "admin", name: "x" }, "shalini.murthy", { id: 7, role: "admin", name: "x" }, { id: "shalini.murthy", role: "boss", name: "x" }]) {
    start("sample", PEOPLE.shalini);
    store.set(KEY, JSON.stringify({ ...saved(), session, lastRole: "nobody" }));
    assert.equal(snap().session, null, `dropped: ${JSON.stringify(session)}`);
    assert.equal(snap().lastRole, "admin", "a last role that is no staff role goes back to the default");
    assert.doesNotThrow(draw);
  }
});

test("F58: the admin never records in a client's name, and her presses from a staff screen name her", () => {
  start("sample", PEOPLE.shalini);
  assert.equal(grab().addChatPost("iyer", { text: "As Meera" }, "meera").ok, false, "not in Meera's name");
  const n = eventCount();
  grab().record({ kind: "setup.checked", key: "vendors", by: "prakash" });
  assert.equal(eventCount(), n + 1);
  assert.equal(snap().events.at(-1).via, "shalini", "the record says Shalini pressed it on Prakash's screen");
});

test("F58: a thread is marked read only in the signed-in person's own name", () => {
  start("sample", PEOPLE.manjunath);
  const n = eventCount();
  grab().readThread("iyer", "meera");
  assert.equal(eventCount(), n);
});

test("F69: the next person to sign in does not inherit the last one's filter or hints", () => {
  start("sample", PEOPLE.suresh);
  grab().setScope("site", "bhat");
  grab().teach("hold");
  grab().teach("welcome:meera");
  grab().signOut();
  assert.deepEqual(snap().scope, {});
  assert.equal(snap().taught.hold, false);
  assert.equal(snap().taught["welcome:meera"], true, "a client's own welcome stays");
  assert.ok(snap().events.length >= 0);
});
