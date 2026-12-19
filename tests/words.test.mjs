/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// What people read (audit F46, F48, F68): the pause bar names the thing and counts down, then
// says it is sent; one full name per stage; days and hours as words; plain units.

import { test } from "node:test";
import assert from "node:assert/strict";
import { PEOPLE, React, firm, load, renderToString, start, text } from "./harness.mjs";

const words = await load("lib/words.ts");
const { STAGE_LABELS } = await load("lib/site-data.ts");

test("F46: the pause bar shows what is being sent and counts down, with Cancel", async () => {
  const { PauseDock } = await load("components/register/recording-pause.tsx");
  const pending = { verb: "Sending", what: "Your request for cement, 120 bags", rowId: null, seq: 1 };
  const html = renderToString(React.createElement(PauseDock, { pending, done: null, notSaved: false, onCancel() {} }));
  const visible = text(html.replace(/<span class="sr-only">[\s\S]*?<\/span>/g, ""));
  assert.match(visible, /Your request for cement, 120 bags/);
  assert.match(visible, /Sending in 5 seconds/);
  assert.match(visible, /Cancel/);
  assert.match(html, /<span class="sr-only">Sending in 5 seconds: Your request for cement, 120 bags\.<\/span>/, "said once");
});

test("F46: once recorded, the bar says so, with the thing", async () => {
  const { PauseDock } = await load("components/register/recording-pause.tsx");
  const done = { verb: "Sending", what: "Your request for cement, 120 bags", rowId: null, seq: 1 };
  const sent = text(renderToString(React.createElement(PauseDock, { pending: null, done, notSaved: false, onCancel() {} })));
  assert.match(sent, /Your request for cement, 120 bags Sent/);
  assert.doesNotMatch(sent, /Cancel/);
  const recorded = text(renderToString(React.createElement(PauseDock, { pending: null, done: { ...done, verb: "Recording" }, notSaved: false, onCancel() {} })));
  assert.match(recorded, /Recorded/);
});

test("F48: each stage has one full name, and no site short forms", () => {
  assert.equal(STAGE_LABELS[4], "First floor block work");
  for (let n = 1; n <= 10; n++) assert.doesNotMatch(STAGE_LABELS[n], /\b(GF|FF|SF|UG)\b/, `stage ${n}`);
  assert.equal(words.stageTitle(4), "Stage 4 · First floor block work");
  start("sample", PEOPLE.shalini);
  for (const t of firm().workflow.stages.flatMap((s) => s.tasks)) assert.doesNotMatch(t.name, /\b(GF|FF|SF|UG|BOM)\b/, t.name);
});

test("F48: days, hours and units read as words", () => {
  assert.equal(words.daysText(1), "1 day");
  assert.equal(words.daysText(4), "4 days");
  assert.equal(words.daysText(2.25), "2.3 days");
  assert.equal(words.daysLateText(5), "5 days late");
  assert.equal(words.hoursText(1), "1 hour");
  assert.equal(words.hoursText(12.5), "12.5 hours");
  assert.equal(words.unitWords("nos"), "pieces");
  assert.equal(words.unitWords("bags"), "bags");
});

test("F68: a delay tile shows the longest wait, not a sum, and says Client", () => {
  start("sample", PEOPLE.suresh);
  const t = firm().delays("suresh").totals;
  assert.doesNotMatch(t.words, /Customer/);
  for (const who of ["customer", "architect", "office", "site"]) assert.ok(t[who].longest <= t[who].days, who);
});

test("19 Dec: the people under the Project Manager are Site engineers, and no screen says Project engineer", async () => {
  const { SITE_ROLE_WORDS } = await load("lib/firm-data.ts");
  const { LINE_WORDS } = await load("lib/hierarchy.ts");
  assert.equal(SITE_ROLE_WORDS.engineer, "Site engineer");
  assert.equal(SITE_ROLE_WORDS.engineers, "Site engineers");
  assert.equal(LINE_WORDS.site.member, "Site engineer");
  start("sample", PEOPLE.shalini);
  assert.equal(firm().person("ravi").title, "Site engineer");
  assert.equal(firm().person("manjunath").title, "Project Manager");
  // Every source line outside comments: the older word lives on only where older sentences are read back.
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { ROOT } = await import("./harness.mjs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?|css)$/.test(name)) files.push(p);
    }
  };
  walk(join(ROOT, "src"));
  const said = files.flatMap((p) =>
    readFileSync(p, "utf8")
      .split(/\r?\n/)
      .filter((line) => /project engineer/i.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line) && !/EARLIER_ROLE_WORDS/.test(line))
      .map((line) => `${p}: ${line.trim()}`),
  );
  assert.deepEqual(said, []);
});
