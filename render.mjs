import { mkdir, rm, writeFile } from "node:fs/promises";
import { slugify } from "./checks.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const list = (xs) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
const link = (href, text) => `<a href="${esc(href)}" rel="noopener">${esc(text)}</a>`;

const CSS = `:root{color-scheme:light dark;--bg:#fff;--ink:#1c1c1a;--soft:#5c5c57;--line:#deded8}@media(prefers-color-scheme:dark){:root{--bg:#161615;--ink:#eeeeea;--soft:#a9a9a2;--line:#363633}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,sans-serif}header,main,footer{max-width:760px;margin:auto;padding:20px}
header{display:flex;gap:20px;border-top:5px solid var(--accent)}header a:first-child{font-weight:700}a{color:inherit;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:3px}
h1{font-size:clamp(1.8rem,5vw,2.6rem);line-height:1.15;margin:.6em 0 .3em;text-wrap:balance}h2{font-size:1.25rem;margin:2em 0 .4em}p{max-width:65ch}.soft,time{color:var(--soft);font-size:.92rem}
.rows{list-style:none;padding:0}.rows>li{border-top:1px solid var(--line);padding:16px 0}.rows a{font-weight:600}.rows p{margin:.2em 0 0}li{margin:.35em 0}ol[type=A]{margin:.4em 0}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 20px}dt{color:var(--soft)}dd{margin:0}summary{cursor:pointer;font-weight:600;padding:6px 0}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
footer{color:var(--soft);font-size:.92rem;border-top:1px solid var(--line);margin-top:48px}@media print{header,footer{display:none}.key{break-before:page}}`;

/** Search results cut longer text, so stop at a whole word. */
export const clip = (s, max) => s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, "") + "…";
export const head = (title, name) => `${title} | ${name}`.length <= 65 ? `${title} | ${name}` : clip(title, 64);

function page(job, { path = "", title, description, body, updated }) {
  const url = `${job.site}/library${path}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(head(title, job.name))}</title><meta name="description" content="${esc(clip(description, 160))}"><link rel="canonical" href="${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${job.site}${job.image}"><meta name="twitter:card" content="summary_large_image"><style>:root{--accent:${job.accent}}${CSS}</style></head><body><header><a href="/">${esc(job.name)}</a><a href="/library">Library</a></header><main><h1>${esc(title)}</h1><p>${esc(description)}</p>${body}</main><footer>Updated ${updated}. Drafted and checked automatically. ${link("/", `Go to ${job.name}`)}</footer></body></html>`;
}

const question = (q) => `<li><p>${esc(q.question)}</p><ol type="A">${q.options.map((o) => `<li>${esc(o)} ${esc(q.unit)}</li>`).join("")}</ol>`;
const answer = (q) => `<strong>${"ABCD"[q.answer]}.</strong> ${esc(q.solution)}`;
const sections = (i) => i.sections.map((s) => `<h2>${esc(s.heading)}</h2>${list(s.items)}`).join("");

const bodies = {
  doc: sections,
  schemes: (i) => `${sections(i)}<h2>Source</h2><p>Summarised from ${link(i.source, "Wikipedia")} (${link("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0")}).${i.official ? ` Official site: ${link(i.official, new URL(i.official).host)}.` : ""}</p>`,
  grants: (i) => `<dl><dt>Closes</dt><dd>${esc(i.closes)}</dd><dt>Opened</dt><dd>${esc(i.opened)}</dd><dt>Smallest award</dt><dd>${esc(i.floor)}</dd><dt>Largest award</dt><dd>${esc(i.ceiling)}</dd></dl><h2>About this grant</h2><p>${esc(i.about)}</p><p>${link(i.source, "Read the full notice on Grants.gov")}</p>`,
  papers: (i) => `<ol>${i.questions.map((q) => `${question(q)}</li>`).join("")}</ol><section class="key"><h2>Answer key</h2><ol>${i.questions.map((q) => `<li>${answer(q)}</li>`).join("")}</ol></section>`,
  questions: (i) => `<ol>${i.questions.map((q) => `${question(q)}<details><summary>Show answer</summary><p>${answer(q)}</p></details></li>`).join("")}</ol>`,
};

/** Rebuilds public/<id> from scratch, so anything retired from the data disappears from the site too. */
export async function render(id, job, items, updated) {
  const dir = new URL(`public/${id}/`, import.meta.url);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  let pages = [], index;
  if (job.kind === "movies") {
    index = `<ul class="rows">${[...items].reverse().map((m) => `<li>${link(m.source, m.title)}<p class="soft">${[m.date, m.languages, m.genres, `Directed by ${m.directors}`].filter(Boolean).map(esc).join(" · ")}</p></li>`).join("")}</ul><p class="soft">Data from Wikidata (CC0). Dates can change.</p>`;
  } else {
    pages = job.kind === "questions"
      ? [...Map.groupBy(items, (q) => q.chapter)].map(([chapter, questions]) => ({ slug: slugify(chapter), title: `${chapter}: practice questions`, description: `${questions.length} solved numerical questions on ${chapter} for JEE and NEET.`, questions, added: questions.at(-1).added }))
      : [...items].reverse();
    if (job.kind === "grants") pages.sort((a, b) => Date.parse(a.closes) - Date.parse(b.closes));
    index = pages.length ? `<ul class="rows">${pages.map((p) => `<li><a href="/library/${p.slug}">${esc(p.title)}</a><p class="soft">${esc(p.description)}</p></li>`).join("")}</ul>` : "<p>The first entries are being checked. Please check back soon.</p>";
  }
  const write = (name, text) => writeFile(new URL(name, dir), text);
  await write("index.html", page(job, { title: job.title, description: job.intro, body: index, updated }));
  for (const p of pages) await write(`${p.slug}.html`, page(job, { path: `/${p.slug}`, title: p.title, description: p.description, body: bodies[job.kind](p), updated: p.added }));
  const urls = [["", updated], ...pages.map((p) => [`/${p.slug}`, p.added])];
  await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(([p, d]) => `<url><loc>${job.site}/library${p}</loc><lastmod>${d}</lastmod></url>`).join("")}</urlset>`);
}
