import assert from "node:assert/strict";
import test from "node:test";
import { calc, foreign, goodDoc, goodQuestion, grounded, similar, sortOptions, trimRisky } from "./checks.mjs";
import { clip, head } from "./render.mjs";
import { jobs } from "./jobs.mjs";
import { makers } from "./kinds.mjs";
import { due, fail, rollover, stuck, succeed } from "./schedule.mjs";

const at = (ist) => Date.parse(`${ist}:00+05:30`), H = 3_600_000;
const two = { a: { slot: "03:00", quota: 2, ai: true }, b: { slot: "05:00", quota: 1 } };
const fresh = () => ({ jobs: {}, budget: 100, tokens: 0 });

test("a job waits for its slot, then runs even if the runner is hours late", () => {
  const s = fresh();
  assert.deepEqual(due(two, s, at("2026-12-23T02:59")), []);
  assert.deepEqual(due(two, s, at("2026-12-23T04:00")), ["a"]);
  assert.deepEqual(due(two, s, at("2026-12-23T23:00")), ["a", "b"]);
});
test("quota closes a job until the next IST day", () => {
  const s = fresh(), now = at("2026-12-23T04:00");
  rollover(s, now); due(two, s, now); succeed(s.jobs.a, 2, now);
  assert.deepEqual(due(two, s, now), []);
  rollover(s, at("2026-12-24T04:00"));
  assert.deepEqual(due(two, s, at("2026-12-24T04:00")), ["a"]);
});
test("failures back off 30m, 1h, 2h, 4h, 6h, 6h and success resets", () => {
  const j = { made: 0, fails: 0 };
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => { fail(j, "x", 0); return j.nextTry / 60_000; }), [30, 60, 120, 240, 360, 360]);
  succeed(j, 1, 5);
  assert.deepEqual(j, { made: 1, fails: 0, nextTry: 0, lastOk: 5 });
});
test("a token pause or spent budget stops AI jobs only", () => {
  const now = at("2026-12-23T06:00");
  assert.deepEqual(due(two, { ...fresh(), aiPausedUntil: now + H }, now), ["b"]);
  assert.deepEqual(due(two, { ...fresh(), tokens: 100 }, now), ["b"]);
});
test("48 silent hours raises an alert", () => {
  const s = { jobs: { a: { lastOk: 0 }, b: { lastOk: 47 * H } } };
  assert.deepEqual(stuck(two, s, 49 * H), ["a"]);
});
test("calc does arithmetic and refuses code", () => {
  assert.equal(calc("sqrt(2*9.8*10)").toFixed(2), "14.00");
  assert.equal(calc("2^3"), 8);
  for (const bad of ["process.exit()", "constructor", "1;2", "fetch(1)", "[]"]) assert.ok(Number.isNaN(calc(bad)), bad);
});
test("a question needs its marked option, and only that, to match the arithmetic", () => {
  const q = { question: "v?", options: [5, 10, 15, 30], answer: 2, expression: "10/2*3", solution: "a=5, v=15." };
  assert.ok(goodQuestion(q));
  assert.ok(!goodQuestion({ ...q, answer: 1 }));
  assert.ok(!goodQuestion({ ...q, options: [5, 15, 15, 30] }));
  assert.ok(!goodQuestion({ ...q, options: [5, 10, 14.9, 30] }));
  assert.ok(!goodQuestion({ ...q, solution: "So the second option is correct." }));
  assert.ok(!goodQuestion({ ...q, options: ["5", "10", "15", "30"] }));
});
test("options are sorted and the key follows", () => {
  const q = sortOptions({ options: [15, 5, 30, 10], answer: 0 });
  assert.deepEqual([q.options, q.answer], [[5, 10, 15, 30], 2]);
});
test("docs with prices or statistics are refused", () => {
  const d = (x) => ({ title: "T", description: "D", sections: Array(4).fill({ heading: "H", items: ["a", "b", x] }) });
  assert.ok(goodDoc(d("Ask for a written quote.")));
  for (const x of ["Pay ₹500 first.", "It cuts cost by 20%.", "Studies show it works."]) assert.ok(!goodDoc(d(x)), x);
});
test("a risky line is dropped and stray scripts are caught", () => {
  const d = { title: "T", description: "D", sections: Array(4).fill({ heading: "H", items: ["a", "b", "c", "Pay ₹500 first."] }) };
  assert.ok(goodDoc(trimRisky(d)));
  assert.ok(foreign("बोली की 实时 जानकारी"));
  assert.ok(!foreign("₹6,000 की किस्त, café, 5 m/s², θ"));
});
test("numbers not in the source are caught", () => {
  assert.ok(grounded("Gives 6000 a year", "an amount of ₹6,000 per year"));
  assert.ok(!grounded("Gives 8000 a year", "an amount of ₹6,000 per year"));
});
test("near-duplicates are caught", () => {
  assert.ok(similar("A 2 kg block slides down a smooth incline", "A 2 kg block slides down the smooth incline"));
  assert.ok(!similar("A 2 kg block slides down a smooth incline", "Find the emf of the cell"));
});
test("papers use ten unused questions and wait when there are too few", async () => {
  const bank = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, chapter: "Physics: X" }));
  const one = await makers.papers({ items: [], all: { cramwise: bank }, day: "2026-12-23" });
  assert.equal(one.items[0].questions.length, 10);
  assert.equal((await makers.papers({ items: one.items, all: { cramwise: bank }, day: "2026-12-23" })).made, 0);
});
test("every job points at a real maker", () => {
  for (const [id, j] of Object.entries(jobs)) assert.ok(makers[j.kind] && /^\d\d:\d\d$/.test(j.slot) && j.quota > 0, id);
});
test("titles and descriptions fit a search result", () => {
  assert.equal(head("Event plans", "Gatherly"), "Event plans | Gatherly");
  const long = "A very long page title that keeps going well past what a search result shows";
  assert.ok(head(long, "Gatherly").length <= 65 && clip(long, 30).length <= 31);
  for (const [id, j] of Object.entries(jobs)) assert.match(j.image, /^\//, id);
});
