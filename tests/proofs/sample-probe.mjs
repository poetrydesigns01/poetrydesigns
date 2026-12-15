/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The sample, checked fact by fact on its pinned day and on the real day: run by tests/sample.test.mjs
// (npm test), or alone with `node tests/proofs/sample-probe.mjs`. Prints "ALL CHECKS PASS".
import { fileURLToPath, pathToFileURL } from "node:url";
const R = fileURLToPath(new URL("../../", import.meta.url)).replace(/\\/g, "/");
// Step 1 foundation probe: counts agree for every staff person and project, and for the client.
const { createJiti } = await import(pathToFileURL(R + "node_modules/jiti/lib/jiti.mjs").href);
const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: true, alias: { "@/": R + "src/" }, jsx: true });
const { deriveFirm } = await jiti.import(R + "src/lib/firm.ts");
const { derive } = await jiti.import(R + "src/lib/projection.ts");
const tc = await jiti.import(R + "src/lib/today-count.ts");
const { clientNext, otherHouseNotes, clientProgress } = await jiti.import(R + "src/lib/client-next.ts");
const { projectHealth } = await jiti.import(R + "src/lib/health.ts");
const { clientPays, moneyAhead, paidSummary } = await jiti.import(R + "src/lib/money.ts");
const { emptyProjects } = await jiti.import(R + "src/lib/empty-words.ts");
const { postHolder, POST_TITLES } = await jiti.import(R + "src/lib/posts.ts");
const clock = await jiti.import(R + "src/lib/clock.ts");
const { formatShortDate, addDays } = await jiti.import(R + "src/lib/format.ts");
const state = { designDecisions: {}, changeDecisions: {}, paymentApproved: false, creditsRequested: false, trying: [], events: [], viewers: {}, lastRole: "admin", scope: {}, clientProject: "iyer", focusRow: null, taught: { legend: false, hold: false }, offline: false, session: null };
const firm = deriveFirm(state);
const projection = derive(state);
const PLACES = {
  bd: ["/staff/bd/prospects", "/staff/bd/onboard", "/staff/bd/hours"],
  // The architect's rail since 12 Dec: Tasks, Drawings (with the design shelf), My requests, Team.
  architect: ["/staff/architect/designs", "/staff/architect/tasks", "/staff/architect/team", "/staff/architect/drawings", "/staff/architect/requests"],
  site: ["/staff/site/tasks", "/staff/site/drawings", "/staff/site/requests"],
  finance: ["/staff/finance/requests", "/staff/finance/money", "/staff/finance/costs", "/staff/finance/vendors", "/staff/finance/team"],
  admin: ["/staff/admin/people", "/staff/admin/leads", "/staff/admin/setup", "/staff/admin/log", "/staff/admin/performance"],
};
let fails = 0;
const ok = (cond, msg) => {
  if (!cond) {
    fails++;
    console.log("FAIL", msg);
  }
};
const staff = firm.people.filter((p) => p.role !== "client" && p.active);
console.log(`staff people: ${staff.length}`);
const table = [];
for (const p of staff) {
  const role = p.role;
  const home = firm.projectsHome(role, p.id);
  const allRows = tc.todayItems(firm, role, p.id, "all");
  const board = tc.todayBoard(firm, role, p.id, "all");
  ok(board.count === allRows.length, `${p.id} board count`);
  ok(home.waiting === allRows.length, `${p.id} home.waiting = Today all`);
  ok(home.urgent === tc.urgentCount(allRows), `${p.id} home.urgent`);
  if (home.all) {
    ok(home.all.count === allRows.length, `${p.id} All projects badge = Today all`);
    ok(home.all.urgent === tc.urgentCount(allRows), `${p.id} All projects urgent`);
  }
  if (role !== "bd") ok(home.headline === board.headline, `${p.id} Projects headline = Today headline: ${home.headline} / ${board.headline}`);
  else ok(!/waiting on you/.test(home.headline), `${p.id} BD headline must not say waiting: ${home.headline}`);
  const onCards = home.cards.reduce((s, c) => s + c.count, 0);
  ok(onCards + home.loose === allRows.length, `${p.id} cards + loose = Today all`);
  const cards = [];
  for (const c of home.cards) {
    const scoped = tc.todayItems(firm, role, p.id, c.projectId);
    ok(c.count === scoped.length, `${p.id}/${c.projectId} card badge ${c.count} = scoped Today ${scoped.length}`);
    ok(c.urgent === tc.urgentCount(scoped), `${p.id}/${c.projectId} card urgent`);
    const sb = tc.todayBoard(firm, role, p.id, c.projectId);
    ok(sb.count === c.count && sb.urgent === c.urgent, `${p.id}/${c.projectId} scoped board`);
    ok(c.percent === firm.projectProgressView(c.projectId).percent, `${p.id}/${c.projectId} percent`);
    for (const href of PLACES[role]) ok(tc.placeItems(firm, role, p.id, c.projectId, [href]).every((x) => scoped.some((y) => y.id === x.id)), `${p.id}/${c.projectId} ${href} subset`);
    cards.push(`${c.projectId}:${c.count}${c.urgent ? `(${c.urgent}u)` : ""}`);
  }
  if (role === "architect") {
    const cols = tc.headColumns(firm, p.id, "all");
    ok(cols.client.length + cols.engineer.length + cols.team.length === allRows.length, `${p.id} head columns sum = Today`);
    ok(cols.urgent.client + cols.urgent.engineer + cols.urgent.team === tc.urgentCount(allRows), `${p.id} head columns urgent sum`);
    for (const c of home.cards) {
      const cc = tc.headColumns(firm, p.id, c.projectId);
      ok(cc.count === c.count, `${p.id}/${c.projectId} head columns scoped`);
    }
    if (p.id === "vikram") console.log(`vikram columns: client ${cols.client.length} (${cols.urgent.client}u), engineer ${cols.engineer.length} (${cols.urgent.engineer}u), team ${cols.team.length} (${cols.urgent.team}u); watch engineer ${cols.watch.engineer.length}, team ${cols.watch.team.length}`);
  }
  const places = PLACES[role].map((h) => `${h.split("/").pop()} ${tc.placeItems(firm, role, p.id, "all", [h]).length}`).join(", ");
  table.push({ person: p.id, role, headline: home.headline, state: home.state, leadsLine: home.leadsLine, today: allRows.length, urgent: tc.urgentCount(allRows), allCard: home.all ? home.all.count : "-", cards: cards.join(" "), places, todayHeadline: board.headline });
}
for (const r of table)
  console.log(
    `${r.person.padEnd(10)} ${r.role.padEnd(9)} Today ${String(r.today).padStart(2)} (${r.urgent}u) All=${String(r.allCard).padEnd(2)} | Projects "${r.headline}"${r.state ? ` [${r.state}]` : ""}${r.leadsLine ? ` (${r.leadsLine})` : ""} | Today "${r.todayHeadline}"\n             cards ${r.cards || "(none)"}\n             places(all) ${r.places}`,
  );

for (const id of ["suresh", "manjunath", "ravi"]) {
  const rows = tc.todayItems(firm, "site", id, "all").filter((x) => tc.receiveDrawingId(x));
  console.log(`site ${id}: receive rows ${rows.map((x) => `${x.what} -> ${tc.receiveDrawingId(x)}`).join("; ")}`);
  for (const x of rows) ok(!!firm.drawing(tc.receiveDrawingId(x)), `${id} receive id resolves ${x.id}`);
}

const cn = clientNext(firm, "iyer", projection);
const sum = Object.values(cn.byPlace).reduce((a, b) => a + b, 0);
ok(sum === cn.count, `client badge sum ${sum} = Next for you ${cn.count}`);
ok(cn.items[0]?.kind === "payment", "client first row is the payment");
console.log(`client meera: Next for you ${cn.count}; badges ${JSON.stringify(cn.byPlace)}`);
for (const x of cn.items) console.log(`   - [${x.place}] ${x.title} · ${x.subject} · ${x.chip.words}`);
console.log("   other houses:", JSON.stringify(otherHouseNotes(firm, "meera", "iyer")));
console.log("   progress:", JSON.stringify(clientProgress(firm, "iyer")));
console.log("   paid:", JSON.stringify(paidSummary(firm.payments("iyer"))));
const designsWaiting = firm.designStages("iyer").flatMap((s) => (s.locked ? [] : s.items)).filter((i) => i.status === "waiting").length;
const paymentsWaiting = firm.payments("iyer").filter((s) => s.canMarkPaid || s.canRequestLetter).length + projection.waiting.filter((i) => i.kind === "schedule").length;
console.log(`   old tab badges: designs ${designsWaiting}, payments ${paymentsWaiting}, changes ${projection.pending.length}`);

for (const p of firm.projects) {
  const h = projectHealth(firm, p.id);
  console.log(`health ${p.id.padEnd(13)} ${h.words.padEnd(16)} ${h.detail} [${h.problems.join(",")}]`);
}
ok(projectHealth(firm, "bhat").reason !== "on-track", "bhat is not on track");
const cp = clientPays(firm, "iyer");
console.log("clientPays iyer:");
for (const l of cp.lines) console.log(`   ${l.label.padEnd(17)} ${String(l.amount).padStart(9)} ${String(l.total).padStart(9)}  ${l.note}`);
console.log("moneyAhead:", moneyAhead(firm.paymentStages).words);
console.log("posts:", JSON.stringify(Object.fromEntries(Object.keys(POST_TITLES).map((k) => [k, postHolder(firm, k)?.first ?? null]))));
for (const [role, id] of [["bd", "kavya"], ["architect", "ananya"], ["site", "manjunath"], ["finance", "imran"], ["finance", "divya"], ["admin", "shalini"]])
  console.log(`empty ${role}/${id}: ${JSON.stringify(emptyProjects(firm, role, id))}`);
// ---- The sample on the real calendar (lines start "clock:"; eng/clock/compare.mjs skips them) ----
// The story every tab tells, relative to its own day: Meera's next payment five days on, 42% complete,
// stage 4 at 55%, Iyer's photos up to date, Bhat a Saturday behind. Checked on the real day (the
// state above names none) and on a state pinned to the sample's base day, 11 Nov 2026.
const isSaturday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 6;
function storyFacts(label, f, proj, day) {
  const next = clientNext(f, "iyer", proj);
  const first = next.items[0];
  const dueWords = `by ${formatShortDate(addDays(day, 5))}`;
  ok(f.today === day, `${label}: firm.today ${f.today} = ${day}`);
  ok(first?.kind === "payment" && first.title.includes(dueWords), `${label}: first Next row is the payment ${dueWords}: ${first?.title}`);
  const progress = clientProgress(f, "iyer");
  ok(progress.percent === 42, `${label}: Iyer 42% complete (${progress.percent})`);
  ok(progress.stageFigure === "Stage 4: 55%", `${label}: Iyer stage figure Stage 4: 55% (${progress.stageFigure})`);
  const iyer = f.weeklyProgress("iyer");
  ok(iyer.state === "upcoming" || iyer.state === "due", `${label}: Iyer photos upcoming or due, never late (${iyer.state})`);
  const bhat = f.weeklyProgress("bhat");
  const bhatBehind = bhat.state === "late" || (isSaturday(day) && bhat.state === "due" && bhat.weeks[1]?.state === "missed");
  ok(bhatBehind, `${label}: Bhat missed a Saturday (${bhat.state}; weeks ${bhat.weeks.slice(0, 3).map((w) => `${w.week}:${w.state}`).join(" ")})`);
  console.log(`clock: ${label} day ${day} (${isSaturday(day) ? "Saturday" : "not a Saturday"}) | ${first?.title} | ${progress.completeWords}, ${progress.stageFigure} | Iyer photos ${iyer.state} (latest ${iyer.latest?.at}) | Bhat photos ${bhat.state} ${bhat.dueWords}`);
}
const realDay = clock.kolkataToday();
const N = clock.sampleShiftOf({ dataset: "sample", day: realDay });
console.log(`\nclock: real day ${realDay}, sample shift N = ${N} days, Saturday uploads W = ${clock.saturdayShift(N)} days`);
storyFacts("real day", firm, projection, realDay);
ok(firm.today === clock.kolkataToday(), "firm.today is the real Kolkata day");
// Pinned: the sample as written (derived last: the firm above reads the clock lazily).
const pinnedState = { ...state, dataset: "sample", day: "2026-11-11" };
const pinnedFirm = deriveFirm(pinnedState);
storyFacts("pinned 11 Nov", pinnedFirm, derive(pinnedState), "2026-11-11");
ok(clientNext(pinnedFirm, "iyer", derive(pinnedState)).items[0]?.title.includes("by 16 Nov"), "pinned 11 Nov: the old story, by 16 Nov");
ok(pinnedFirm.weeklyProgress("bhat").state === "late", "pinned 11 Nov: Bhat late");
// The weekly uploads move by whole weeks (up to three days off the day shift): on a tab started on
// any weekday each upload still falls inside the stage it shows, and the site feed (uploads and the
// site staff's photo posts) reads in the story's order.
const feedOrder = (f, id) => f.siteFeed(id).map((x) => x.id).reverse().join(" ");
const storyFeed = Object.fromEntries(pinnedFirm.projects.map((p) => [p.id, feedOrder(pinnedFirm, p.id)]));
for (const day of ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]) {
  const f = deriveFirm({ ...state, dataset: "sample", day });
  const wrong = [];
  for (const p of f.projects) {
    const board = f.stageBoard(p.id);
    for (const w of f.siteFeed(p.id).filter((x) => x.kind === "week")) {
      const s = board?.stages.find((x) => x.n === w.stage);
      const on = w.at.slice(0, 10);
      if (!s || !s.startedOn || on < s.startedOn || (s.completedOn && on > s.completedOn)) wrong.push(`${w.id} stage ${w.stage} on ${on} (stage ${s?.startedOn ?? "-"}..${s?.completedOn ?? "-"})`);
    }
    if (feedOrder(f, p.id) !== storyFeed[p.id]) wrong.push(`${p.id} feed order ${feedOrder(f, p.id)}`);
  }
  ok(wrong.length === 0, `clock: ${day}: uploads inside their stages, feed in story order: ${wrong.join("; ")}`);
}
console.log("clock: weekly uploads checked on 12-18 Dec");
// ---- Poetry 12 Dec (lines start "eng:"; eng/clock/compare.mjs skips them) ----
// Client changes, instructions, drawings by the Project Manager, inboxes and the site's words,
// on the real day and pinned to 11 Nov: the seeds tell the same story on both.
const MONEY = /₹|instalment|payment|net cost|contract value|\brate\b/i;
function engFacts(label, f) {
  const bhat4 = f.stageOf("bhat", 4);
  const change = f.siteChange("sc-bhat-1");
  ok(change?.state === "with-architect" && change.owner === "lakshmi" && change.holdDays === 3, `${label}: Bhat's change with Lakshmi, 3 customer days (${change?.state}, ${change?.holdDays})`);
  ok(bhat4.onHold && bhat4.customerDays === 3 && bhat4.siteStatusWords === "On hold", `${label}: Bhat stage 4 on hold, 3 days (${bhat4.holdWords})`);
  ok(f.customerDelay("bhat", 4).days === 3, `${label}: customer delay ${f.customerDelay("bhat").words}`);
  ok(f.instruction("in-iyer-1")?.state === "new" && f.instruction("in-bhat-1")?.state === "doing" && f.instruction("hold:sc-bhat-1")?.state === "on-hold", `${label}: seeded instructions new, doing and the hold on hold`);
  ok(f.drawing("dr-iyer-p201")?.openQuery?.waitingOn === "architect", `${label}: Manjunath's question on P-201 waits on Ananya`);
  // F52 (audit 14 Dec): Meera's skylight is now seeded as a change on site, with Vikram to cost. It waits on him, not on her.
  ok(f.clientSiteChanges("iyer").every((c) => c.state !== "with-client" && c.state !== "to-pay"), `${label}: nothing waits on Meera from a change`);
  ok(f.clientSiteChanges("iyer").some((c) => c.id === "sc-iyer-1" && c.n === 5 && c.state === "with-architect" && c.owner === "vikram"), `${label}: Meera's skylight is a change on site at stage 5, with Vikram`);
  ok(f.projectManagerOf("bhat") === "suresh" && f.drawings.filter((d) => d.state === "uploaded").every((d) => !f.canReceiveDrawing(d.id, "manjunath") && !f.canReceiveDrawing(d.id, "ravi")), `${label}: Suresh (the Project Manager) accepts drawings, not the engineers`);
  for (const id of ["suresh", "manjunath", "ravi"]) {
    const rows = tc.todayItems(f, "site", id, "all");
    const text = JSON.stringify(rows.map((x) => [x.what, x.detail, x.figure]));
    ok(!MONEY.test(text), `${label}: ${id}'s Today has no money words`);
    const cards = JSON.stringify(f.projectsHome("site", id).cards.map((c) => [c.stageWords, c.progressWords, c.markers]));
    ok(!MONEY.test(cards), `${label}: ${id}'s project cards have no money words`);
    ok(f.projectsHome("site", id).cards.every((c) => c.href === `/staff/projects/${c.projectId}`), `${label}: ${id}'s cards open the project screen`);
    const tasks = tc.placeItems(f, "site", id, "all", ["/staff/site/tasks"]);
    ok(rows.filter((x) => x.id.startsWith("instruction:") || x.id.startsWith("hold:")).every((x) => tasks.some((y) => y.id === x.id)), `${label}: ${id}'s instruction and hold rows count on Tasks`);
    if (id !== "ravi") console.log(`eng: ${label} ${id} tasks "${f.tasksInbox(id).summary.words}" | drawings "${f.drawingsInbox(id).words}" | delays "${f.delays(id).totals.words}"`);
  }
  for (const id of ["vikram", "lakshmi", "ananya", "karan"]) {
    const s = tc.architectTaskSummary(f, id, "all");
    ok(s.total === tc.todayItems(f, "architect", id, "all").length, `${label}: ${id} task summary = Today (${s.words})`);
  }
  const rows = f.roleStages("bhat");
  ok(rows.length === 10 && rows[3].onHold && rows[3].holdDays === 3, `${label}: Bhat's stage list holds stage 4 (${rows[3].holdWords})`);
  console.log(`eng: ${label} | Bhat stage 4 ${bhat4.siteStatusWords}, ${bhat4.clockWords}, ${bhat4.holdWords} | Lakshmi ${tc.todayItems(f, "architect", "lakshmi", "all").map((x) => x.id).join(", ")}`);
}
// Each firm worked out again just before its checks: a firm reads the clock lazily (as above).
engFacts("real day", deriveFirm(state));
engFacts("pinned 11 Nov", deriveFirm(pinnedState));
console.log(fails === 0 ? "\nALL CHECKS PASS" : `\n${fails} CHECKS FAILED`);
process.exit(fails ? 1 : 0);
