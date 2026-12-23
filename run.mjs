// Hourly entry point. Usage: node run.mjs [job ...]  (naming jobs ignores their slot, for manual runs)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { LimitError } from "./ai.mjs";
import { jobs } from "./jobs.mjs";
import { makers } from "./kinds.mjs";
import { render } from "./render.mjs";
import { due, fail, istDay, rollover, stuck, succeed } from "./schedule.mjs";

const read = async (file, fallback) => {
  let text;
  try { text = await readFile(file, "utf8"); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; }
  return JSON.parse(text); // a damaged file must stop the run, not be replaced with an empty one
};
const save = (file, value) => writeFile(file, JSON.stringify(value, null, 1) + "\n");
const stop = Date.now() + (Number(process.env.MINUTES) || 15) * 60_000;
const only = process.argv.slice(2);

await mkdir("data", { recursive: true });
const state = await read("data/state.json", { jobs: {} });
state.budget = Number(process.env.DAILY_TOKENS) || 90_000;
const all = {};
for (const id of Object.keys(jobs)) all[id] = await read(`data/${id}.json`, []);

const tried = new Set(), misses = {};
while (Date.now() < stop) {
  const now = Date.now(), day = istDay(now);
  rollover(state, now);
  const ready = due(jobs, state, now);
  const id = (only.length ? only : ready).find((j) => !tried.has(j));
  if (!id) break;
  const job = jobs[id], s = state.jobs[id];
  try {
    const { items, made } = await makers[job.kind]({ job, items: all[id], left: Math.max(job.quota - s.made, 1), state, day, all });
    all[id] = items.slice(-job.keep);
    await save(`data/${id}.json`, all[id]);
    succeed(s, made, now);
    if (!made || only.length || s.made >= job.quota) tried.add(id);
    // Nothing to do yet is not a failure, but there is no point asking again within the hour.
    if (!made) s.nextTry = now + 3 * 3_600_000;
    console.log(`${id}: +${made}, ${all[id].length} live, ${state.tokens} tokens today`);
  } catch (e) {
    if (e instanceof LimitError) { state.aiPausedUntil = now + e.waitMs; console.log(`${id}: out of tokens, AI jobs pause until ${new Date(state.aiPausedUntil).toISOString()}`); }
    else if ((misses[id] = (misses[id] ?? 0) + 1) < 3) { console.log(`${id}: ${e.message}; trying again`); continue; } // the next run may be hours away
    else { fail(s, e.message, now); console.log(`${id}: ${s.error}; next try ${new Date(s.nextTry).toISOString()}`); }
    tried.add(id);
  }
  await save("data/state.json", state);
}

const today = istDay(Date.now());
for (const [id, job] of Object.entries(jobs)) await render(id, job, all[id], new Date(state.jobs[id]?.lastOk ?? Date.now()).toISOString().slice(0, 10));
await save("data/state.json", state);
const bad = stuck(jobs, state, Date.now());
await writeFile("alert.txt", bad.map((id) => `- ${id}: no new data for 48 hours. Last error: ${state.jobs[id].error ?? "waiting for tokens"}`).join("\n"));
console.log(`${today}: ${bad.length ? `STUCK ${bad.join(", ")}` : "all jobs healthy"}`);
