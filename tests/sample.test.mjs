/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
// The two long proofs, each in its own process (they set up their own tab): the sample checked
// fact by fact, and a clean start walked from the first person added to every role's screens.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const run = (file) => {
  const out = spawnSync(process.execPath, [fileURLToPath(new URL(`./proofs/${file}`, import.meta.url))], { encoding: "utf8", timeout: 300_000 });
  return { code: out.status, text: `${out.stdout}${out.stderr}` };
};

const failures = (text) => text.split("\n").filter((line) => /^FAIL\b/.test(line)).join("\n");

test("the sample: every count agrees, on its own day and on the real one", { timeout: 300_000 }, () => {
  const { code, text } = run("sample-probe.mjs");
  assert.equal(code, 0, failures(text) || text.slice(-2000));
  assert.match(text, /ALL CHECKS PASS/);
});

test("a clean start: people, posts, a running project, a new client, an invite, every role", { timeout: 300_000 }, () => {
  const { code, text } = run("clean-start.mjs");
  assert.equal(code, 0, failures(text) || text.slice(-2000));
  assert.match(text, /SCENARIO PASS/);
});
