// Pure scheduling rules, so they can be tested without a clock or a network.
const MIN = 60_000, IST = 330 * MIN;
export const istDay = (now) => new Date(now + IST).toISOString().slice(0, 10);
const istTime = (now) => new Date(now + IST).toISOString().slice(11, 16);

/** Resets the daily counters when the IST day changes. */
export function rollover(state, now) {
  const day = istDay(now);
  if (state.day !== day) {
    state.day = day;
    state.tokens = 0;
    for (const s of Object.values(state.jobs)) s.made = 0;
  }
}

/** Jobs that should run now: slot reached, quota open, not cooling down. Longest-starved first. */
export const due = (jobs, state, now) => Object.keys(jobs)
  .filter((id) => {
    const s = (state.jobs[id] ??= { made: 0, fails: 0, nextTry: 0, lastOk: now });
    if (jobs[id].ai && (now < (state.aiPausedUntil ?? 0) || state.tokens >= state.budget)) return false;
    return istTime(now) >= jobs[id].slot && s.made < jobs[id].quota && now >= s.nextTry;
  })
  .sort((a, b) => state.jobs[a].lastOk - state.jobs[b].lastOk);

export function succeed(s, made, now) {
  Object.assign(s, { made: s.made + made, fails: 0, nextTry: 0, lastOk: now });
  delete s.error;
}

/** Waits 30 min, 1 h, 2 h, 4 h, then every 6 h. Never gives up. */
export function fail(s, error, now) {
  s.nextTry = now + Math.min(30 * 2 ** s.fails, 360) * MIN;
  s.fails++;
  s.error = String(error).slice(0, 200);
}

export const stuck = (jobs, state, now) => Object.keys(jobs).filter((id) => now - (state.jobs[id]?.lastOk ?? now) > 48 * 60 * MIN);
