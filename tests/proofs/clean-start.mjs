/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// A clean start walked end to end on empty data: run by tests/sample.test.mjs (npm test), or alone
// with `node tests/proofs/clean-start.mjs`. Prints "SCENARIO PASS".
import { fileURLToPath, pathToFileURL } from "node:url";
const R = fileURLToPath(new URL("../../", import.meta.url)).replace(/\\/g, "/");
// Clean-start scenario on empty data: people, posts, a running project, a new client, an invite, every role.
const store = new Map();
globalThis.window = {
  sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  location: { reload() { console.log("   (reload)"); }, origin: "http://localhost:3000" },
};
const { createJiti } = await import(pathToFileURL(R + "node_modules/jiti/lib/jiti.mjs").href);
const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: true, alias: { "@/": R + "src/" }, jsx: true });
const React = await jiti.import(R + "node_modules/react/index.js");
const { renderToString } = await jiti.import(R + "node_modules/react-dom/server.node.js");
const ds = await jiti.import(R + "src/lib/demo-store.tsx");
const tc = await jiti.import(R + "src/lib/today-count.ts");
const cs = await jiti.import(R + "src/lib/clean-start.ts");
const { kolkataToday } = await jiti.import(R + "src/lib/clock.ts");
const KEY = "poetry-demo-state";
store.set(KEY, JSON.stringify({ dataset: "empty", day: "2026-12-10", session: { id: "shalini.murthy", role: "admin", name: "Shalini Murthy" }, lastRole: "admin" }));
let demo;
function Grab() { demo = ds.useDemo(); return null; }
const grab = () => { renderToString(React.createElement(Grab)); return demo; };
const { deriveFirm } = await jiti.import(R + "src/lib/firm.ts");
const firm = () => deriveFirm(ds.getDemoSnapshot());
const snap = () => ds.getDemoSnapshot();
const signIn = (id, role, name) => { const s = JSON.parse(store.get(KEY)); s.session = { id, role, name }; store.set(KEY, JSON.stringify(s)); };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

let d = grab();
ok(snap().dataset === "empty" && snap().day === "2026-12-10", "empty dataset and day");
ok(firm().projects.length === 0 && firm().prospects.length === 0, "nothing from the sample");
console.log("readiness", JSON.stringify(cs.readiness(firm()).lines.map((l) => [l.key, l.done, l.count])), "show", cs.readiness(firm()).show);
const added = d.addPerson({ name: "Nisha Rao", phone: "+91 98450 11111", email: "nisha@example.com", role: "architect", senior: true, lead: "vikram" });
ok(added.ok && added.token, `addPerson ${JSON.stringify(added)}`);
const pm = grab().addPerson({ name: "Girish B", phone: "98450 22222", role: "project-manager", senior: true });
ok(pm.ok && firm().postHolders.projectManager.includes(pm.personId), "new Project Manager joins the post");
// Poetry, 19 Dec: the site engineer on the houses is a fresh one (Manjunath is a Project Manager now).
const se = grab().addPerson({ name: "Deepak Shetty", phone: "98450 33333", role: "site-engineer" });
const SE = se.personId;
ok(se.ok && firm().person(SE)?.title === "Site engineer" && !firm().isProjectManager(SE), `a fresh Site engineer ${SE}`);
ok(grab().setPost("procurementLead", ["divya"]) === true, "set procurement lead to Divya (finance)");
ok(grab().setPost("procurementLead", ["prakash"]) === true, "back to Prakash");
ok(grab().setPost("headArchitect", ["suresh"]) === false, "a site person cannot be Head Architect");
const v = grab().addVendor({ name: "Sri Balaji Traders", area: "Hebbal" });
ok(!!v && firm().vendors.length === 1, "addVendor");
const rp = grab().addRunningProject({
  owners: [{ name: "Kiran Shetty", phone: "+91 99000 12345", email: "kiran.shetty@example.com" }, { name: "Asha Shetty", phone: "", email: "" }],
  category: "city-villa", layout: "bdA", plotNo: "77", contractValue: 6000000, planStart: "2026-03-02", currentStage: "m3", stagePercent: 40,
  issuedDrawings: [], instalments: [{ n: 1, amount: 1062000, on: "2026-05-01", utr: "UTR123" }, { n: 3, amount: 300000, on: "2026-09-01" }],
  spend: { 0: 200000, 1: 900000, 2: 800000 }, head: added.personId, projectManager: pm.personId, engineer: SE,
});
ok(rp.ok, `addRunningProject ${JSON.stringify(rp)}`);
let f = firm();
const p = f.project(rp.projectId);
console.log("   project", p?.code, p?.name, p?.phase, "stage", p?.stageWords, "received", p?.received, "spent", p?.spent, "next", p?.next?.words);
console.log("   milestones", p?.milestones.map((m) => `${m.n}:${m.state}`).join(" "));
console.log("   plan current", f.plan(rp.projectId)?.currentStage, "drawings", f.drawingsFor?.(rp.projectId)?.length);
console.log("   invites", f.invites.map((i) => `${i.name}=${i.signInId} ${cs.inviteStatusWords(i.signedInAt)}`).join(", "));
console.log("   weekly", JSON.stringify(f.weeklyProgress(rp.projectId).state), "board open", f.stageBoard(rp.projectId)?.open?.n);
ok(f.unknownCheck === undefined && f.project("nope") === undefined, "unknown project id is undefined");

// A new client: BD makes a draft and opens it.
signIn("rohan.menon", "bd", "Rohan Menon");
d = grab();
const draftId = d.createDraft();
ok(!!draftId, `createDraft ${draftId}`);
const s1 = grab().saveDraftStep(draftId, 1, { clients: ["Pooja Nair"], email: "pooja.nair@example.com", phone: "+91 98860 55555", address: "Yelahanka", layout: "ylk", plotNo: "9", maps: "", lat: 0, lng: 0, plotPerimeter: 0, underWay: false }, "rohan");
const s2 = grab().saveDraftStep(draftId, 2, { category: "city-villa", specId: "cb8", area: 2400, rate: 2600, plotArea: 2400, addOns: [], partB: [] }, "rohan");
const s3 = grab().saveDraftStep(draftId, 3, { agreementFile: "agreement.pdf", signedOn: "2026-12-09" }, "rohan");
const s4 = grab().saveDraftStep(draftId, 4, { poc: "rohan", head: added.personId, architects: [], engineers: [SE], manager: pm.personId, procurement: ["prakash"] }, "rohan");
ok(s1 && s2 && s3 && s4, "draft steps saved");
const dv = firm().drafts.find((x) => x.id === draftId);
console.log("   draft", dv?.stepsDone, dv?.nextStep, dv?.missing, "rate", JSON.stringify(dv?.rateApproval?.state));
const opened = grab().openWorkspace(draftId, "rohan");
ok(!!opened, `openWorkspace ${opened}`);
f = firm();
const np = f.project(opened);
console.log("   new project", np?.code, np?.name, np?.phase, np?.stageWords, "plan", !!f.plan(opened), "milestones", np?.milestones.length, "contract", np?.contractValue);
const inv = f.invites.find((i) => i.projectId === opened);
ok(!!inv, `client invite ${inv?.signInId} ${inv?.link}`);
console.log("   wa", cs.whatsAppLink(inv.phone, cs.inviteMessage(inv, cs.inviteUrl(inv, "http://localhost:3000"))).slice(0, 80));

// She accepts the invite.
const acc = await grab().acceptInvite(inv.token, "short", "short");
ok(!acc.ok && acc.reason === "rule", `password rule: ${acc.words}`);
const acc2 = await grab().acceptInvite(inv.token, "garden2026", "garden2026");
ok(acc2.ok, `acceptInvite ${JSON.stringify(acc2)}`);
ok(snap().session?.id === inv.signInId && snap().session?.role === "client", "she is signed in");
ok(!JSON.stringify(snap().accounts).includes("garden2026"), "the password is not kept");
const checked = await ds.checkTabPassword(inv.signInId, "garden2026");
ok(!!checked, "tab sign-in checks the password");
ok(!(await ds.checkTabPassword(inv.signInId, "wrong")), "wrong password refused");
f = firm();
ok(cs.inviteStatusWords(f.inviteOf(inv.personId)?.signedInAt).startsWith("Signed in"), "status reads Signed in");
const houses = cs.clientProjects(f, snap().session, ds.sessionPersonOf(snap().session));
ok(houses.length === 1 && houses[0].id === opened, `her houses: ${houses.map((h) => h.id)}`);
console.log("   clientWord", f.project(opened)?.clientWord, "payments", f.payments(opened).length, "designStages", f.designStages(opened).length);

// Every role's views.
signIn("shalini.murthy", "admin", "Shalini Murthy");
f = firm();
for (const person of f.people.filter((x) => x.role !== "client" && x.active)) {
  const home = f.projectsHome(person.role, person.id);
  const rows = tc.todayItems(f, person.role, person.id, "all");
  console.log(`   ${person.id.padEnd(10)} ${person.role.padEnd(9)} cards ${home.cards.map((c) => `${c.projectId}:${c.count}`).join(" ")} today ${rows.length} "${home.headline}"`);
  for (const r of rows.slice(0, 4)) console.log(`        - ${r.what} · ${r.detail ?? ""}`);
}
console.log("readiness", JSON.stringify(cs.readiness(f).lines.map((l) => [l.key, l.done])), "show", cs.readiness(f).show);
console.log("log", f.log.slice(0, 12).map((l) => l.action).join(" | "));
// ---- Poetry 12 Dec: a client change, instructions, drawings, inboxes and delays on empty data ----
// (eng/foundation/flow.mjs walks the same with every refusal; here the happy paths and
// that every new read runs for every person). Writers get `by`; no session, so no tab is refused.
{
  const MONEY = /₹|instalment|payment|net cost|contract value|\brate\b/i;
  const noMoney = (label, value) => { const t = JSON.stringify(value); const m = t.match(MONEY); ok(!m, `${label}: no money words${m ? ` ("${t.slice(Math.max(0, m.index - 50), m.index + 30)}")` : ""}`); };
  const rowsOf = (person) => { const fx = firm(); return tc.todayItems(fx, fx.person(person).role, person, "all"); };
  const s0 = JSON.parse(store.get(KEY)); s0.session = null; store.set(KEY, JSON.stringify(s0));
  const P = rp.projectId;
  let fx = firm();
  const head = fx.project(P).team.head;
  const pmId = fx.projectManagerOf(P);
  const kiran = fx.people.find((x) => x.role === "client" && fx.isClientOf(P, x.id))?.id;
  // Stage 3 waits on the rest of instalment 3 here: the change holds the stage that opens next (0 days until it opens).
  const n = fx.stageBoard(P).open?.n ?? fx.stageBoard(P).next.n;
  ok(pmId === pm.personId && !!kiran, `house ${P}: Project Manager ${pmId}, client ${kiran}, change on stage ${n} (${fx.stageOf(P, n).state})`);
  const r1 = grab().raiseSiteChange(P, n, { what: "Make the store room a second toilet", where: "Ground floor, rear" }, kiran);
  ok(r1.ok, `client raises a change: ${r1.changeId}`);
  const C = r1.changeId;
  fx = firm();
  ok(fx.stageOf(P, n).onHold && rowsOf(SE).some((x) => x.id === `hold:${C}`) && rowsOf(head).some((x) => x.id === `change:${C}:review`), "stage on hold, engineer's hold row, Project Head's review row");
  ok(rowsOf(fx.project(P).team.poc).some((x) => x.id === `change:${C}:talk`), "BD contact's talk row");
  ok(grab().costSiteChange(C, { summary: "Second toilet with a 4-inch block wall and plumbing", amount: 85000 }, head).ok, "architect posts the summary and cost");
  ok(grab().decideSiteChange(C, "approved", undefined, kiran).ok, "client approves");
  ok(rowsOf("prakash").some((x) => x.id === `change:${C}:link`), "procurement link row");
  ok(grab().markChangeLinkSent(C, { via: "email" }, "prakash").ok && grab().markChangePaid(C, "UTR 9911", kiran).ok, "link sent, client pays");
  ok(rowsOf("prakash").some((x) => x.id === `change:${C}:confirm`), "procurement confirm row");
  ok(grab().confirmChangePayment(C, { on: firm().today }, "prakash").ok && firm().siteChange(C).state === "to-revise", "payment confirmed: the hold clears");
  ok(grab().reviseSiteChange(C, { files: ["P-03 rev 2 toilet.pdf"], note: "Toilet added" }, head).ok, "architect uploads the revised drawing");
  fx = firm();
  ok(fx.siteChange(C).state === "done" && fx.instruction(`hold:${C}`).stateWords === "Work resumes" && !fx.stageOf(P, n).onHold, "done: the engineer's item green, work resumes");
  ok(fx.project(P).contractValue === 6000000 + 85000, `Net cost ${fx.project(P).contractValue}`);
  const w = grab().raiseSiteChange(P, n, { what: "Bay window", where: "Bedroom 1" }, kiran);
  ok(w.ok && grab().withdrawSiteChange(w.changeId, undefined, kiran).ok && firm().siteChange(w.changeId).state === "withdrawn", "withdrawn by the client");
  const nc = grab().raiseSiteChange(P, n, { what: "Sliding gate", where: "Front" }, kiran);
  ok(nc.ok && grab().closeSiteChange(nc.changeId, "The gate is outside this contract.", fx.project(P).team.poc).ok && firm().siteChange(nc.changeId).state === "no-change", "closed by BD with no change");
  const i1 = grab().sendInstruction(P, n, { kind: "do", text: "Redo the rear wall opening for the toilet door" }, head);
  ok(i1.ok && rowsOf(SE).some((x) => x.id === `instruction:${i1.instructionId}`), "architect's instruction reaches the engineer");
  ok(grab().setInstructionState(i1.instructionId, "doing", undefined, SE).ok && grab().setInstructionState(i1.instructionId, "paused", "Waiting for blocks", SE).ok, "engineer starts and pauses it");
  ok(grab().setInstructionState(i1.instructionId, "done", undefined, SE).ok && firm().instruction(i1.instructionId).state === "done", "and finishes it");
  const o1 = grab().sendInstruction(P, n, { kind: "hold", text: "Hold the slab shuttering until the toilet drop is marked" }, pmId);
  ok(o1.ok && firm().stageOf(P, n).onHold, "the Project Manager's hold order holds the stage");
  ok(grab().liftInstruction(o1.instructionId, "Marked", pmId).ok && !firm().stageOf(P, n).onHold, "lifted");
  fx = firm();
  const D = fx.drawings.find((d) => d.projectId === P && d.state === "pending" && fx.canUploadDrawing(d.id, head));
  ok(!!D && grab().uploadDrawing(D.id, {}, head) === 1, `architect uploads ${D?.sheet}`);
  ok(firm().canReceiveDrawing(D.id, pmId) && !firm().canReceiveDrawing(D.id, SE), "the house's Project Manager accepts, not the engineer");
  const flag = grab().flagDrawing(D.id, "error", "Wrong grid line", pmId);
  ok(!!flag && firm().drawing(D.id).openFlag.state === "with-architect", "PM flags it back to the architect");
  const archOf = firm().drawing(D.id).by;
  ok(grab().replyToFlag(flag, "Grid is right; see note 3", archOf) && firm().drawing(D.id).openFlag.state === "with-pm", "architect replies: back with the PM");
  const flag2 = grab().flagDrawing(D.id, "missing", "Note 3 is not on the sheet", pmId);
  ok(!!flag2 && grab().uploadDrawing(D.id, { note: "Note 3 added" }, archOf) === 2, "flagged again, re-uploaded");
  ok(grab().receiveDrawing(D.id, pmId) && firm().drawing(D.id).accepted && !firm().drawing(D.id).openFlag, "PM accepts rev 2");
  const q = grab().commentDrawing(D.id, "Same footing as the next one?", "query", SE);
  ok(!!q && rowsOf(archOf).some((x) => x.id === `drawing-query:${q}`) && !!grab().commentDrawing(D.id, "Yes", "reply", archOf), "a query answered");
  fx = firm();
  const alertD = fx.drawings.find((d) => d.projectId === P && d.alert);
  if (alertD) ok(!!grab().commentDrawing(alertD.id, "", "chase", SE) && firm().drawing(alertD.id).chasedWords.startsWith("Chased by"), `chased ${alertD.sheet}`);
  else console.log("     (no drawing due within five days on this day to chase)");
  fx = firm();
  for (const person of fx.people.filter((x) => x.role !== "client" && x.active)) {
    const inbox = fx.drawingsInbox(person.id);
    const reqs = fx.myRequests(person.id);
    const arch = fx.architectRequests(person.id);
    const notes = fx.notificationsFor(person.id);
    const delays = fx.delays(person.id);
    const tasks = fx.tasksInbox(person.id);
    const today = tc.todayItems(fx, person.role, person.id, "all");
    const places = { site: ["/staff/site/tasks"], architect: ["/staff/architect/tasks", "/staff/architect/team"] }[person.role] ?? [];
    console.log(`   ${person.id.padEnd(10)} today ${today.length} | drawings ${inbox.words} | requests ${reqs.open.length}/${reqs.closed.length} | arch ${arch.open.length}/${arch.closed.length} | tasks ${tasks.summary.words} | notes ${notes.length} | delays ${delays.totals.words} | places ${places.map((h) => tc.placeItems(fx, person.role, person.id, "all", [h]).length).join(",")}`);
    if (person.role === "architect") ok(tc.architectTaskSummary(fx, person.id, "all").total === today.length, `${person.id} task summary adds up to Today`);
    if (person.role === "site") {
      noMoney(`${person.id} Today`, today.map((x) => [x.what, x.detail, x.figure]));
      noMoney(`${person.id} inboxes`, [inbox, tasks, notes.map((x) => [x.words, x.detail]), delays]);
    }
  }
  for (const p of fx.projects) {
    fx.roleStages(p.id);
    for (let k = 1; k <= 10; k++) fx.stageScreen(p.id, k, SE);
    fx.drawingsByStage(p.id);
    fx.projectSheet(p.id);
    fx.siteFeed(p.id);
  }
  noMoney("site stage screens", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => { const sc = fx.stageScreen(P, k, SE); return [sc.clockWords, sc.row, sc.changes.map((x) => [x.siteWords, x.holdWords]), sc.instructions.map((x) => x.text)]; }));
  noMoney("project sheet", fx.projectSheet(P));
  ok(fx.customerDelay(P).days >= 0 && fx.siteChanges(P).length === 3, `changes on the house: ${fx.siteChanges(P).map((x) => x.state).join(", ")}; ${fx.customerDelay(P).words}`);
  const back = JSON.parse(store.get(KEY)); back.session = { id: "shalini.murthy", role: "admin", name: "Shalini Murthy" }; store.set(KEY, JSON.stringify(back));
}
// Dataset switch keeps the session.
grab().setDataset("sample");
ok(snap().dataset === "sample" && snap().events.length === 0 && snap().session?.id === "shalini.murthy" && snap().day === kolkataToday() && snap().sampleFrom === kolkataToday(), "switch to sample keeps the session, clears events, starts on the real day");
ok(firm().projects.length === 6, "sample has six houses");
console.log(fails ? `${fails} FAILED` : "SCENARIO PASS");
process.exit(fails ? 1 : 0);
