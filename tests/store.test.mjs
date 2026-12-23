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
  start("sample", PEOPLE.ravi);
  const n = eventCount();
  grab().record({ kind: "setup.checked", key: "people", by: "suresh" });
  assert.equal(eventCount(), n, "not in someone else's name");
  grab().record({ kind: "thread.read", projectId: "bhat", by: "ravi" });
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
  start("sample", PEOPLE.ravi);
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

// ---- Poetry, 19 Dec: site engineers' requests, the Project Manager's check, escalation, holds, logins ----

const { ACCOUNTS } = await load("lib/demo-accounts.ts");
const { addDays } = await load("lib/format.ts");
const R141 = "MR-2026-0141";
const request = (no) => firm().requests.find((r) => r.no === no);
const rowIds = (person) => {
  const f = firm();
  return f.attentionFor(person).map((x) => x.id);
};
/** Moves the tab's day on, as the next morning would. */
const nextDay = (days = 1) => {
  const s = saved();
  s.day = addDays(s.day, days);
  store.set(KEY, JSON.stringify(s));
};
/** An order from Iyer's open stage 4 (not on hold), by whoever is signed in. */
const orderIyer = (by, lines, neededBy) => grab().orderStageMaterials("iyer", lines, neededBy ?? firm().stageMaterials("iyer").earliestNeededBy, by);

test("19 Dec: only the house's Project Manager approves a site engineer's request", () => {
  start("sample", PEOPLE.suresh);
  assert.equal(request(R141).approval, "pending");
  assert.equal(grab().approveRequest(R141, undefined, undefined, "suresh"), false, "Suresh is not Bhat's Project Manager");
  const n = eventCount();
  grab().record({ kind: "request.approved", no: R141, by: "suresh" });
  assert.equal(eventCount(), n, "a raw record from his tab is refused too");
  signIn(PEOPLE.ravi);
  assert.equal(grab().approveRequest(R141, undefined, undefined, "ravi"), false, "the engineer does not approve his own");
  signIn(PEOPLE.prakash);
  assert.equal(grab().approveRequest(R141, undefined, undefined, "prakash"), false, "procurement does not approve");
  signIn(PEOPLE.manjunath);
  assert.ok(rowIds("manjunath").includes(`mr-check:${R141}`), "Manjunath's Today asks him to check it");
  assert.equal(grab().approveRequest(R141, [{ lineId: "0141-1", qty: 0 }], undefined, "manjunath"), false, "a quantity of 0 is refused");
  assert.equal(grab().approveRequest(R141, [{ lineId: "0141-1", qty: 1200 }], "Enough for the front walls", "manjunath"), true);
  const r = request(R141);
  assert.equal(r.approval, "approved");
  assert.equal(r.approvedQty["0141-1"], 1200);
  assert.equal(r.status, "New", "procurement's New: approved and not seen");
  assert.equal(r.siteStatusWords, "PM approved");
  assert.ok(firm().requestsReaching("prakash").some((x) => x.no === R141), "it reaches procurement now");
  assert.equal(grab().approveRequest(R141, undefined, undefined, "manjunath"), false, "only once");
});

test("19 Dec: an engineer's request is unseen by procurement until approved; the Project Manager's own is seen at once", () => {
  start("sample", PEOPLE.harish);
  const mine = orderIyer("harish", [{ material: "blocks", sub: "6 inch", qty: 300, section: "regular" }]);
  assert.ok(mine.ok, JSON.stringify(mine));
  assert.equal(request(mine.no).status, "With PM");
  assert.equal(request(mine.no).manager, "suresh");
  assert.ok(!firm().requestsReaching("prakash").some((x) => x.no === mine.no), "not before Suresh checks it");
  assert.ok(!rowIds("prakash").some((id) => id.includes(mine.no)), "nothing on procurement's Today either");
  assert.ok(rowIds("suresh").includes(`mr-check:${mine.no}`), "Suresh's Today asks him to check it");
  const n = eventCount();
  grab().record({ kind: "request.seen", no: mine.no, by: "prakash" });
  assert.equal(eventCount(), n, "procurement cannot mark it seen before the check");
  signIn(PEOPLE.suresh);
  const own = orderIyer("suresh", [{ material: "cement", sub: "OPC 43 grade", qty: 40, section: "regular" }]);
  assert.ok(own.ok, JSON.stringify(own));
  assert.equal(request(own.no).approval, "approved", "his own needs no check");
  assert.ok(firm().requestsReaching("prakash").some((x) => x.no === own.no), "procurement sees it at once");
});

test("19 Dec: sending a request back needs a note, and the engineer is told", () => {
  start("sample", PEOPLE.harish);
  const mine = orderIyer("harish", [{ material: "blocks", sub: "6 inch", qty: 300 }]);
  signIn(PEOPLE.suresh);
  assert.equal(grab().returnRequest(mine.no, "  ", "suresh"), false, "no note, no send back");
  assert.equal(grab().returnRequest(mine.no, "Use what is on site first", "suresh"), true);
  const r = request(mine.no);
  assert.equal(r.status, "Sent back");
  assert.equal(r.returnNote, "Use what is on site first");
  assert.equal(grab().approveRequest(mine.no, undefined, undefined, "suresh"), false, "final: it cannot be approved after");
  assert.ok(rowIds("harish").includes(`mr-back:${mine.no}`), "Harish's Today says it came back");
});

test("19 Dec: escalation waits for the check and the time rule, and once a day", () => {
  start("sample", PEOPLE.harish);
  const far = addDays(firm().today, 20);
  const mine = orderIyer("harish", [{ material: "blocks", sub: "6 inch", qty: 300 }], far);
  assert.equal(grab().escalateRequest(mine.no, undefined, "harish"), false, "not before the Project Manager's check");
  signIn(PEOPLE.suresh);
  assert.ok(grab().approveRequest(mine.no, undefined, undefined, "suresh"));
  signIn(PEOPLE.harish);
  assert.equal(grab().escalateRequest(mine.no, undefined, "harish"), false, "not on the day it was checked, with its day far off");
  nextDay();
  assert.ok(firm().mayEscalate(mine.no, "harish"), "a day on and nobody has seen it");
  assert.ok(rowIds("harish").includes(`mr-esc-ready:${mine.no}`), "his Today offers it");
  assert.ok(!firm().mayEscalate(mine.no, "ravi"), "not someone off the house");
  assert.equal(grab().escalateRequest(mine.no, "Blocks run out on Monday", "harish"), true);
  assert.equal(grab().escalateRequest(mine.no, undefined, "harish"), false, "not twice in a day");
  assert.ok(rowIds("prakash").includes(`mr-esc:${mine.no}`), "it reaches the procurement lead");
  assert.equal(firm().attentionFor("prakash")[0]?.id, `mr-esc:${mine.no}`, "at the top of his Today");
  assert.ok(rowIds("suresh").includes(`mr-esc:${mine.no}`), "the Project Manager is copied");
  nextDay();
  assert.ok(firm().mayEscalate(mine.no, "suresh"), "a day after the last, it may be chased again");
});

test("19 Dec: a site engineer orders only his stage's Regular and Add-on items; the Project Manager anything", () => {
  start("sample", PEOPLE.harish);
  const tiles = orderIyer("harish", [{ material: "tiles", sub: "Vitrified 600 × 600 mm", qty: 100 }]);
  assert.deepEqual(tiles, { ok: false, reason: "not-in-list" });
  const addon = orderIyer("harish", [{ material: "chisel", sub: "Standard", qty: 4, section: "addon" }, { material: "blocks", sub: "6 inch", qty: 0 }]);
  assert.ok(addon.ok, "an Add-on is his to order; a line at 0 is dropped");
  assert.equal(request(addon.no).lines.length, 1);
  assert.deepEqual(orderIyer("harish", [{ material: "blocks", sub: "6 inch", qty: 100001 }]), { ok: false, reason: "quantity" }, "the 1,00,000 cap");
  signIn(PEOPLE.suresh);
  assert.ok(orderIyer("suresh", [{ material: "tiles", sub: "Vitrified 600 × 600 mm", qty: 100, section: "other" }]).ok, "Something else, for the Project Manager");
  const list = firm().stageMaterials("iyer");
  assert.deepEqual(list.addons.map((l) => l.material), ["chisel", "mug", "tub", "micro-cement"], "the default Add-ons");
});

test("19 Dec: nothing is ordered, moved or posted on a stage on hold", () => {
  start("sample", PEOPLE.ravi);
  const f = firm();
  assert.ok(f.stageOf("bhat", 4).onHold, "Bhat's stage 4 is held by the client's change");
  const need = f.stageMaterials("bhat").earliestNeededBy;
  assert.deepEqual(grab().orderStageMaterials("bhat", [{ material: "blocks", sub: "6 inch", qty: 100 }], need, "ravi"), { ok: false, reason: "on-hold" });
  assert.equal(grab().updateSiteTask("bhat-m4-ff-blocks", 80, {}, "ravi"), false, "no task moves");
  const posted = grab().postWeeklyProgress("bhat", { stage: 4, percent: 70, remarks: "Walls at lintel", photos: ["blocks", "blocks", "columns", "sand", "steel"] }, "ravi");
  assert.deepEqual(posted, { ok: false, reason: "on-hold" }, "no photos on it");
  const n = eventCount();
  grab().record({ kind: "request.raised", no: "MR-2026-0199", projectId: "bhat", n: 4, neededBy: need, lines: [{ id: "x", material: "blocks", sub: "6 inch", qty: 10, unit: "nos" }], by: "ravi" });
  grab().record({ kind: "site-task.progress", projectId: "bhat", taskId: "bhat-m4-ff-blocks", percent: 90, by: "ravi" });
  assert.equal(eventCount(), n, "a raw record is refused too");
});

test("19 Dec: signing in and out is kept in the record", () => {
  start("sample", null);
  const ravi = ACCOUNTS.find((a) => a.id === "ravi.kumar");
  grab().signIn(ravi);
  let last = snap().events.at(-1);
  assert.equal(last.kind, "signed-in");
  assert.equal(last.by, "ravi");
  assert.equal(last.account, "ravi.kumar");
  grab().signOut();
  last = snap().events.at(-1);
  assert.equal(last.kind, "signed-out");
  assert.equal(last.by, "ravi");
  assert.equal(snap().session, null);
  const s = firm().signInsOf("ravi")[0];
  assert.ok(s.out, "the newest session has its sign-out");
  assert.ok(firm().seesSignIns("manjunath", "ravi", "bhat"), "his Project Manager sees them");
  assert.ok(firm().seesSignIns("shalini", "ravi"), "the admin sees them");
  assert.ok(!firm().seesSignIns("harish", "ravi") && !firm().seesSignIns("suresh", "ravi", "bhat"), "another engineer or Project Manager does not");
});

test("19 Dec: a delivery short of the order shows the shortfall", () => {
  start("sample", PEOPLE.suresh);
  const r = request("MR-2026-0136");
  assert.ok(r.pos.some((po) => po.no === "PO-2026-0418" && !po.receivedAt));
  assert.ok(grab().receiveOrder("MR-2026-0136", "PO-2026-0418", "suresh", [{ lineId: "0136-1", qty: 400 }, { lineId: "0136-2", qty: 40 }]));
  const after = request("MR-2026-0136");
  assert.equal(after.receivedQty["0136-1"], 400);
  assert.match(after.shortfall ?? "", /400 of 500 kg received/);
});

// ---- Poetry, 19 Dec, STEP C: procurement and accounts inside each project, by stage ----

const DIVYA = { id: "divya.shenoy", role: "finance", name: "Divya Shenoy" };
const poFor = (qty, no = "PO-0600") => ({ no, requestNo: R141, projectId: "bhat", n: 4, vendorId: "v01", lines: [{ lineId: "0141-1", qty, rate: 48, gstPercent: 18 }], file: `${no}.pdf (sample)` });

test("19 Dec: Mark seen and Link PO wait for the Project Manager's check and are procurement's alone", () => {
  start("sample", PEOPLE.prakash);
  assert.equal(grab().markRequestSeen(R141, "prakash"), false, "not while it is with the Project Manager");
  assert.equal(grab().linkPo(poFor(100), "prakash"), false, "no PO while it is with the Project Manager");
  signIn(PEOPLE.manjunath);
  assert.ok(grab().approveRequest(R141, [{ lineId: "0141-1", qty: 1200 }], undefined, "manjunath"));
  signIn(DIVYA);
  assert.equal(grab().markRequestSeen(R141, "divya"), false, "the accountant does not buy");
  assert.equal(grab().linkPo(poFor(100), "divya"), false);
  signIn(PEOPLE.ravi);
  const n = eventCount();
  grab().record({ kind: "request.seen", no: R141, by: "ravi" });
  assert.equal(eventCount(), n, "a raw request.seen from the site is refused");
  signIn(PEOPLE.prakash);
  assert.ok(grab().markRequestSeen(R141, "prakash"));
  assert.equal(grab().markRequestSeen(R141, "prakash"), false, "only once");
  assert.equal(request(R141).siteStatusWords, "Accepted");
});

test("19 Dec: a PO above the approved quantity is refused", () => {
  start("sample", PEOPLE.manjunath);
  assert.ok(grab().approveRequest(R141, [{ lineId: "0141-1", qty: 1200 }], undefined, "manjunath"));
  signIn(PEOPLE.prakash);
  assert.ok(grab().markRequestSeen(R141, "prakash"));
  assert.equal(grab().linkPo(poFor(1201), "prakash"), false, "1,201 of 1,200 approved");
  const n = eventCount();
  grab().record({ kind: "po.linked", po: { ...poFor(1500), at: firm().today, by: "prakash" }, by: "prakash" });
  assert.equal(eventCount(), n, "nor as a raw record");
  assert.ok(grab().linkPo(poFor(700), "prakash"));
  assert.equal(request(R141).status, "PO in part");
  assert.equal(grab().linkPo(poFor(501, "PO-0601"), "prakash"), false, "500 are left, not 501");
  assert.ok(grab().linkPo(poFor(500, "PO-0601"), "prakash"));
  assert.equal(request(R141).status, "PO uploaded");
});

test("19 Dec: the green signal comes after the money in full, from procurement, once; then the stage opens", () => {
  start("sample", PEOPLE.prakash);
  assert.equal(grab().giveGreenSignal("iyer", 5, "prakash"), false, "instalment 5 is not in yet");
  signIn(DIVYA);
  const left = firm().payments("iyer").find((s) => s.n === 5).outstanding;
  assert.ok(grab().recordReceipt({ projectId: "iyer", n: 5, amount: left, source: "bank", reference: "UTR-5", on: firm().today }, "divya"));
  assert.equal(firm().stageOf("iyer", 5).lockedBy.signal, true, "paid, waiting for the signal");
  assert.equal(grab().giveGreenSignal("iyer", 5, "divya"), false, "not by the accountant");
  const n = eventCount();
  grab().record({ kind: "stage.cleared", projectId: "iyer", n: 5, by: "divya" });
  assert.equal(eventCount(), n, "a raw stage.cleared from the accountant's tab is refused");
  signIn(PEOPLE.suresh);
  for (const t of firm().siteStage("iyer").tasks.filter((t) => t.track !== "design")) grab().updateSiteTask(t.id, 100, {}, "suresh");
  assert.ok(grab().completeStage("iyer", 4, { note: "Done" }, "suresh").ok);
  assert.equal(firm().stageOf("iyer", 5).state, "locked", "stage 4 complete, still no signal");
  signIn(PEOPLE.prakash);
  assert.ok(grab().giveGreenSignal("iyer", 5, "prakash"));
  assert.equal(grab().giveGreenSignal("iyer", 5, "prakash"), false, "only once");
  assert.equal(firm().stageOf("iyer", 5).state, "open", "open for the site");
  signIn(PEOPLE.harish);
  assert.equal(firm().siteStage("iyer").n, 5);
});

test("19 Dec: the sample's stages open before stay open, and Bhat stage 5 is the one waiting for the signal", () => {
  start("sample", PEOPLE.prakash);
  const f = firm();
  for (const p of f.projects)
    for (let n = 1; n <= 10; n++) {
      const s = f.stageOf(p.id, n);
      if (s && s.state !== "locked") assert.ok(f.clearedOn(p.id, n) || f.plan(p.id)?.stages.find((x) => x.milestone === n)?.openedBefore, `${p.id} stage ${n}`);
    }
  const waiting = f.paymentStages.filter((s) => s.awaitingSignal).map((s) => `${s.projectId}:${s.n}`);
  assert.deepEqual(waiting, ["bhat:5"]);
  assert.equal(f.payments("bhat").find((s) => s.n === 5).clientStatus, "Payment received · work starts soon");
});

test("a draft whose Project Manager has left names him, and opens once he is chosen again", async () => {
  start("sample", PEOPLE.rohan);
  const draftId = grab().createDraft("rohan");
  const owner = { name: "Asha Nair", phone: "+91 98450 77001", email: "asha.nair@example.com" };
  assert.ok(grab().saveDraftStep(draftId, 1, { name: "", clients: [owner.name], owners: [owner], phone: owner.phone, email: owner.email, address: "HSR Layout", layout: "HSR", plotNo: "91" }, "rohan"));
  assert.ok(grab().saveDraftStep(draftId, 2, { category: "city-villa", specId: "cb8", area: 2400, rate: 2600, plotArea: 2400, addOns: [], partB: [] }, "rohan"));
  assert.ok(grab().saveDraftStep(draftId, 3, { agreementFile: "a.pdf", signedOn: "2026-11-10", signUp: { amount: 100000, on: "2026-11-10", reference: "UTR 1" } }, "rohan"));
  const team = { poc: "rohan", head: "vikram", architects: ["ananya"], engineers: ["ravi"], manager: "manjunath", procurement: ["prakash"] };
  assert.ok(grab().saveDraftStep(draftId, 4, team, "rohan"));
  const draft = () => firm().drafts.find((d) => d.id === draftId);
  assert.equal(draft().teamProblem, null);
  assert.equal(draft().canOpen, true);

  signIn(PEOPLE.shalini);
  assert.ok(grab().setPost("projectManager", ["suresh"], "shalini", "One Project Manager"), "Manjunath gives up the post");
  signIn(PEOPLE.rohan);
  assert.equal(draft().teamProblem.field, "manager");
  assert.equal(draft().canOpen, false);
  assert.match(draft().missing, /Manjunath K is no longer a Project Manager\. Choose the Project Manager again in step 4\./);
  assert.equal(grab().openWorkspace(draftId, "rohan"), null, "it does not open");
  assert.equal(grab().saveDraftStep(draftId, 4, team, "rohan"), false, "nor is he saved again");
  grab().record({ kind: "draft.saved", draftId, step: 4, data: { ...team, head: "prakash" }, by: "rohan" });
  assert.equal(draft().step4.head, "vikram", "a raw record naming a buyer as Project Head is dropped");

  const { DraftPage } = await load("components/bd/draft.tsx");
  const { PauseProvider } = await load("components/register/recording-pause.tsx");
  const page = text(renderToString(wrap(React.createElement(PauseProvider, null, React.createElement(DraftPage, { id: draftId })), `/staff/bd/onboard/${draftId}`)));
  assert.match(page, /Team to check/);
  assert.match(page, /Choose the Project Manager again in step 4/);
  assert.doesNotMatch(page, /Check step 1/);

  assert.ok(grab().saveDraftStep(draftId, 4, { ...team, engineers: [], manager: "" }, "rohan"), "the place may be left empty");
  assert.equal(draft().teamProblem, null, "and the old name does not come back");
  assert.ok(grab().saveDraftStep(draftId, 4, { ...team, manager: "suresh" }, "rohan"));
  const projectId = grab().openWorkspace(draftId, "rohan");
  assert.ok(projectId, "it opens");
  assert.equal(firm().projectManagerOf(projectId), "suresh");
});

test("a chat post is checked for what it holds, however it is recorded", () => {
  start("sample", PEOPLE.vikram);
  const count = () => firm().posts.length;
  const post = { id: "p-raw-1", projectId: "iyer", by: "vikram", at: "2026-11-11T10:00", text: "Hello", photos: [], storey: null, kind: "post" };
  const raw = (patch) => {
    const before = count();
    grab().record({ kind: "post.added", post: { ...post, ...patch }, by: "vikram" });
    return count() - before;
  };
  const image = { name: "a.jpg", src: "/photos/slab.jpg", width: 10, height: 10 };
  assert.equal(raw({ kind: "decision" }), 0, "no one writes a system note");
  assert.equal(raw({ text: "  " }), 0, "empty");
  assert.equal(raw({ images: Array(5).fill(image) }), 0, "too many photos");
  assert.equal(raw({ images: [{ ...image, src: "https://elsewhere.example/a.jpg" }] }), 0, "a photo from somewhere else");
  assert.equal(raw({ photos: ["not-a-photo"] }), 0, "a drawn photo there is none of");
  assert.equal(raw({ id: "p2" }), 0, "an id already used");
  assert.equal(raw({ text: 7 }), 0, "text that is not words");
  assert.equal(raw({ images: [image] }), 1, "a proper post is kept");
  assert.equal(raw({}), 0, "but not twice under one id");
  assert.ok(grab().addChatPost("iyer", { text: "From the composer" }, "vikram").ok);
  assert.equal(grab().addChatPost("iyer", { text: " " }, "vikram").reason, "empty");
});

test("a crew is booked by the house's procurement, once, and asked for only by its site", () => {
  start("sample", PEOPLE.prakash);
  const order = () => firm().workOrders.find((w) => w.id === "WO-2026-042");
  assert.equal(order().status, "requested");
  assert.equal(grab().bookCrew("WO-2026-042", "  ", "prakash"), false, "a crew needs a name");
  assert.equal(grab().bookCrew("WO-2026-040", "Mallesh", "prakash"), false, "one already on site is not booked again");
  signIn(PEOPLE.suresh);
  grab().record({ kind: "work-order.booked", projectId: "iyer", workOrderId: "WO-2026-042", crew: "Mallesh", by: "suresh" });
  assert.equal(order().status, "requested", "the site does not book");
  signIn(PEOPLE.prakash);
  grab().record({ kind: "work-order.booked", projectId: "bhat", workOrderId: "WO-2026-042", crew: "Mallesh", by: "prakash" });
  assert.equal(order().status, "requested", "nor on another house");
  assert.ok(grab().bookCrew("WO-2026-042", " Mallesh and team ", "prakash"));
  assert.equal(order().status, "booked");
  assert.equal(order().crew, "Mallesh and team");
  assert.equal(grab().bookCrew("WO-2026-042", "Someone else", "prakash"), false, "once");

  // One person as procurement lead and accountant still books crews.
  start("sample", PEOPLE.shalini);
  assert.ok(grab().setPost("accountant", ["prakash"], "shalini", "One person for both"));
  signIn(PEOPLE.prakash);
  assert.ok(grab().bookCrew("WO-2026-042", "Mallesh and team", "prakash"));

  const asks = (projectId, taskId, by) => grab().askCrew({ projectId, taskId, trade: "Carpenter", days: 3, startOn: "2026-11-20" }, by);
  signIn(PEOPLE.manjunath);
  assert.equal(asks("bhat", "bhat-m4-ff-blocks", "manjunath"), false, "Bhat's stage 4 is on hold");
  assert.equal(asks("iyer", "iyer-m4-ff-blocks", "manjunath"), false, "Iyer is not his");
  signIn(PEOPLE.suresh);
  assert.ok(asks("iyer", "iyer-m4-ff-blocks", "suresh"));
});

test("the development page's figures and chains match the sample", async () => {
  start("sample", undefined);
  const { runChecks } = await load("app/dev/house/gallery.tsx");
  assert.deepEqual(runChecks().filter((c) => c.got !== c.want), []);
});
