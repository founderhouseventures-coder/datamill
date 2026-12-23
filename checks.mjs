export const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const str = (v, max) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/** Evaluates plain arithmetic only: digits, operators and a few Math names. Anything else returns NaN. */
export function calc(expression) {
  const e = String(expression).replaceAll("^", "**");
  if (e.length > 200 || !/^(?:sqrt|sin|cos|tan|log|exp|abs|PI|\d+(?:\.\d+)?(?:e[+-]?\d+)?|[-+*/(), ])+$/.test(e)) return NaN;
  try { return Number(Function(`const {sqrt,sin,cos,tan,log,exp,abs,PI}=Math;return (${e})`)()); } catch { return NaN; }
}

/** Puts options in ascending order. Models nearly always make the first option the right one. */
export function sortOptions(q) {
  const options = [...q.options].sort((a, b) => a - b);
  return { ...q, options, answer: options.indexOf(q.options[q.answer]) };
}

/** Shape is right, and the recalculated value equals the marked option to 3 figures and is not near any other. */
export function goodQuestion(q) {
  if (!str(q?.question, 600) || !str(q.solution, 1500) || !Array.isArray(q.options) || q.options.length !== 4 || !q.options.every((o) => Number.isFinite(o))) return false;
  if (/\b(option|choice)s?\b/i.test(q.solution)) return false; // options get re-sorted, so "the second option" would mislead
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return false;
  const v = calc(q.expression);
  const near = q.options.map((o) => Math.abs(o - v) <= Math.max(Math.abs(v) * 0.01, 1e-9));
  return Number(q.options[q.answer]).toPrecision(3) === v.toPrecision(3) && near[q.answer] && near.filter(Boolean).length === 1;
}

// Models sometimes slip in a word from another script. Latin and Devanagari are the only ones we publish.
export const foreign = (t) => /[^\p{Script=Latin}\p{Script=Devanagari}\p{Script=Common}\p{Script=Inherited}\p{Script=Greek}]/u.test(t);

// Money, percentages and "studies show" are where invented facts creep in.
const RISKY = /₹|\bRs\.? ?\d|\$\d|\d ?%|\bstud(y|ies) (show|found)|according to|guarantee/i;
/** Drops single risky lines so one bad sentence does not waste a whole draft. */
export const trimRisky = (d) => ({ ...d, sections: Array.isArray(d?.sections) ? d.sections.map((s) => ({ ...s, items: Array.isArray(s?.items) ? s.items.filter((i) => !RISKY.test(i)) : [] })) : [] });
export function goodDoc(d) {
  return str(d?.title, 100) && str(d.description, 220) && Array.isArray(d.sections) && d.sections.length >= 4 && d.sections.length <= 8
    && d.sections.every((s) => str(s?.heading, 80) && Array.isArray(s.items) && s.items.length >= 3 && s.items.every((i) => str(i, 320)))
    && !RISKY.test(JSON.stringify(d)) && !foreign(JSON.stringify(d));
}

/** Every number in the summary must appear in the source text. */
export function grounded(summary, source) {
  const numbers = (t) => (t.replace(/(?<=\d),(?=\d)/g, "").match(/\d+(?:\.\d+)?/g) ?? []);
  const known = new Set(numbers(source));
  return numbers(summary).every((n) => known.has(n));
}

const words = (t) => new Set(t.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
/** True when two texts share most of their words. */
export function similar(a, b, limit = 0.75) {
  const x = words(a), y = words(b), both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both || 1) >= limit;
}
