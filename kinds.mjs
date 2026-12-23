import { askJson } from "./ai.mjs";
import { foreign, goodDoc, goodQuestion, grounded, similar, slugify, sortOptions, trimRisky } from "./checks.mjs";

const UA = { "user-agent": "datamill/1.0 (static library builder)" };
const getJson = async (url, init = {}) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000), headers: { ...UA, ...init.headers } });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
};
const post = (url, body) => getJson(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const strip = (html) => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&(?:#39|rsquo|lsquo);/g, "'").replace(/&(?:quot|ldquo|rdquo);/g, '"').replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Each maker gets ({ job, items, left, state, day, all }) and returns { items, made }: the full new list and how much of today's quota it used.
export const makers = {
  async questions({ job, items, left, state, day }) {
    const count = (c) => items.filter((q) => q.chapter === c).length;
    // Finish one set of ten at a time, because a class test needs ten. The random picks stop one hard chapter from blocking the rest.
    const sets = (c) => Math.floor(count(c) / 10);
    const chapter = Math.random() < 0.25 ? job.chapters[Math.floor(Math.random() * job.chapters.length)]
      : [...job.chapters].sort((a, b) => sets(a) - sets(b) || count(b) - count(a))[0];
    const mine = items.filter((q) => q.chapter === chapter);
    const { questions = [] } = await askJson(state, `Write 6 original single-correct numerical questions for Indian JEE/NEET students. Chapter: ${chapter}. Mix easy, medium and hard. Do not copy from any book, exam or website.
Return JSON {"questions":[{"question","options":[4 different numbers],"unit":"unit or empty","answer":index 0-3,"expression":"the final answer as pure arithmetic with numbers substituted, using only + - * / ** ( ) sqrt sin cos tan log exp abs PI, angles in radians","solution":"2 to 5 short sentences that never mention the options"}]}.
Give every constant in the question. For work or power, say which force does it. Use plain text, no LaTeX. Options must be plain JSON numbers rounded to 3 significant figures.
Do not repeat these: ${mine.slice(-15).map((q) => q.question.slice(0, 90)).join(" | ") || "none"}`, 0.9);
    const fresh = questions.filter((q) => goodQuestion(q) && !mine.some((m) => similar(m.question, q.question))).map(sortOptions);
    if (!fresh.length) throw new Error("no question passed the arithmetic check");
    // Second solve without the answer key, by a reviewer told to look for faults.
    const { reviews = [] } = await askJson(state, `You are a strict JEE teacher checking a question paper. For each question, solve it yourself step by step, then look for faults: missing data, an unstated assumption, conditions that contradict each other (such as uniform acceleration with constant power), static friction used for a sliding body, wrong units, or no correct option. Return JSON {"reviews":[{"answer":option index 0-3,"fault":"empty string if none"}]}, one per question, in order.
${JSON.stringify(fresh.map(({ question, options, unit }) => ({ question, options, unit })))}`, 0);
    const good = fresh.filter((q, i) => reviews[i]?.answer === q.answer && reviews[i].fault === "").slice(0, left)
      .map(({ question, options, unit, answer, solution }) => ({ id: slugify(question).slice(0, 60), chapter, question, options, unit: String(unit ?? ""), answer, solution, added: day }));
    if (!good.length) throw new Error("the reviewer rejected every question");
    return { items: [...items, ...good], made: good.length };
  },

  async papers({ items, all, day }) {
    const used = new Set(items.flatMap((p) => p.questions.map((q) => q.id)));
    const free = Map.groupBy(all.cramwise.filter((q) => !used.has(q.id)), (q) => q.chapter);
    const [chapter, pool] = [...free].find(([, qs]) => qs.length >= 10) ?? [];
    if (!chapter) return { items, made: 0 }; // not enough checked questions yet
    const n = items.filter((p) => p.chapter === chapter).length + 1;
    const title = `${chapter}: class test ${n}`;
    return { items: [...items, { slug: slugify(title), title, description: `Ten checked questions on ${chapter}, with an answer key.`, chapter, questions: pool.slice(0, 10), added: day }], made: 1 };
  },

  async doc({ job, items, left, state, day }) {
    const draft = trimRisky(await askJson(state, `Write ${job.brief}.
Return JSON {"title","description","sections":[{"heading","items":[strings]}]}. Title under 90 characters and specific. Description under 200 characters. Each section has 4 to 7 items; each item is one concrete, useful sentence under 280 characters.
Plain English. No prices, percentages, statistics, brand names, laws, quotes or promises. Pick a topic clearly different from: ${items.map((i) => i.title).slice(-80).join("; ") || "none"}`, 0.9));
    if (!goodDoc(draft)) throw new Error(`draft failed the shape or risky-claim check: ${JSON.stringify(draft).slice(0, 90)}`);
    const slug = slugify(draft.title);
    if (!slug || items.some((i) => i.slug === slug || similar(i.title, draft.title, 0.7))) throw new Error("draft repeats an existing topic");
    const review = await askJson(state, `You are a strict editor. Score this 1-10 for accuracy, safety, specificity and usefulness to a real reader. Anything generic, wrong or unsafe scores below 8. Return JSON {"score":number,"reason":"short"}.\n${JSON.stringify(draft)}`, 0);
    if (!(review.score >= 8)) throw new Error(`editor scored ${review.score}: ${review.reason}`);
    const sections = draft.sections.map(({ heading, items: list }) => ({ heading, items: list }));
    return { items: [...items, { slug, title: draft.title, description: draft.description, sections, added: day }], made: Math.min(1, left) };
  },

  // One scheme per call, so a slow or failed one never costs the others their progress.
  async schemes({ job, items, left, state, day }) {
    const wiki = (titles, props) => getJson(`https://en.wikipedia.org/w/api.php?action=query&${props}&rvprop=ids&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(titles)}`);
    const { query } = await wiki(job.schemes.map(([t]) => t).join("|"), "prop=revisions");
    const moved = new Map((query.redirects ?? []).map((r) => [r.from, r.to]));
    const official = new Map(job.schemes.map(([t, url]) => [moved.get(t) ?? t, url]));
    const changed = query.pages.filter((p) => !p.missing && items.find((i) => i.title === p.title)?.rev !== p.revisions[0].revid);
    if (!changed.length) return { items, made: left }; // everything is current
    const { title, revisions: [{ revid: rev }] } = changed[Math.floor(Math.random() * changed.length)];
    const source = (await wiki(title, "prop=extracts|revisions&explaintext=1")).query.pages[0].extract.slice(0, 9000);
    const s = await askJson(state, `Summarise this farm scheme for an Indian farmer in very plain words, using ONLY the text below. If something is not in the text, leave it out. Skip politicians, launch events and old progress figures. Return JSON {"description":"one sentence","sections":[{"heading","items":[short sentences]}],"hindi":"3 plain Hindi sentences in Devanagari, using Western digits"}. Use 2 to 4 sections such as What it is, Who it is for, What it gives, Good to know.\n\n${source}`, 0.2);
    const valid = typeof s.description === "string" && typeof s.hindi === "string" && Array.isArray(s.sections) && s.sections.length
      && s.sections.every((x) => typeof x?.heading === "string" && Array.isArray(x.items) && x.items.every((i) => typeof i === "string"));
    if (!valid || foreign(JSON.stringify(s)) || !grounded(JSON.stringify([s.description, s.sections, s.hindi]), source)) throw new Error(`${title}: summary failed its source check`);
    const item = {
      slug: slugify(title), title, description: s.description, sections: [...s.sections, { heading: "हिंदी में", items: [s.hindi] }], rev,
      source: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`, official: official.get(title), added: day,
    };
    return { items: [...items.filter((i) => i.title !== title), item], made: 1 };
  },

  async grants({ job, items, left, day }) {
    const time = (d) => Date.parse(`${d} UTC`);
    const { data } = await post("https://api.grants.gov/v1/api/search2", { rows: 500, oppStatuses: "posted", eligibilities: "12" });
    if (!data?.oppHits?.length) throw new Error("Grants.gov returned nothing");
    const open = new Map(data.oppHits.filter((h) => h.closeDate && time(h.closeDate) >= Date.parse(day)).map((h) => [String(h.id), h]));
    const live = items.filter((i) => open.has(i.id)).map((i) => ({ ...i, closes: open.get(i.id).closeDate }));
    const known = new Set(live.map((i) => i.id));
    const wanted = [...open.values()].filter((h) => !known.has(String(h.id))).sort((a, b) => time(b.openDate) - time(a.openDate)).slice(0, Math.min(left, 30));
    for (const h of wanted) {
      const s = (await post("https://api.grants.gov/v1/api/fetchOpportunity", { opportunityId: Number(h.id) })).data?.synopsis;
      if (!s) continue;
      const about = strip(s.synopsisDesc);
      const money = (v) => (Number(v) > 0 ? `$${Number(v).toLocaleString("en-US")}` : "Not stated");
      live.push({
        id: String(h.id), slug: `${slugify(strip(h.title)).slice(0, 60)}-${h.id}`, title: strip(h.title), description: `${h.agency}. Closes ${h.closeDate}.`, agency: h.agency, closes: h.closeDate,
        opened: h.openDate, floor: money(s.awardFloor), ceiling: money(s.awardCeiling), about: about.length > 1500 ? `${about.slice(0, 1500)}…` : about, source: `https://www.grants.gov/search-results-detail/${h.id}`, added: day,
      });
      await wait(200);
    }
    return { items: live, made: job.quota }; // one refresh a day
  },

  async movies({ day }) {
    const shift = (n) => new Date(Date.parse(day) + n * 86_400_000).toISOString().slice(0, 10);
    const sparql = async (query) => (await getJson(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, { headers: { accept: "application/sparql-results+json" } })).results.bindings;
    const found = await sparql(`SELECT DISTINCT ?f WHERE { hint:Query hint:optimizer "None" . ?f wdt:P577 ?x . hint:Prior hint:rangeSafe true . FILTER(?x >= "${shift(-120)}T00:00:00Z"^^xsd:dateTime && ?x <= "${shift(60)}T00:00:00Z"^^xsd:dateTime) ?f wdt:P31 wd:Q11424 ; wdt:P495 ?c . FILTER(?c IN (wd:Q668, wd:Q30, wd:Q145)) }`);
    const ids = found.map((b) => `wd:${b.f.value.split("/").pop()}`), rows = [];
    for (let i = 0; i < ids.length; i += 100) {
      rows.push(...await sparql(`SELECT ?f ?fLabel (MIN(?d) AS ?first) (GROUP_CONCAT(DISTINCT ?dirL;separator=", ") AS ?directors) (GROUP_CONCAT(DISTINCT ?genL;separator=", ") AS ?genres) (GROUP_CONCAT(DISTINCT ?lanL;separator=", ") AS ?languages) WHERE {
  VALUES ?f { ${ids.slice(i, i + 100).join(" ")} } ?f wdt:P577 ?d ; wdt:P57/rdfs:label ?dirL ; rdfs:label ?fLabel . FILTER(LANG(?fLabel)="en" && LANG(?dirL)="en")
  OPTIONAL { ?f wdt:P136/rdfs:label ?genL . FILTER(LANG(?genL)="en") } OPTIONAL { ?f wdt:P364/rdfs:label ?lanL . FILTER(LANG(?lanL)="en") }
} GROUP BY ?f ?fLabel`));
    }
    const films = rows.map((b) => ({ title: b.fLabel.value, date: b.first.value.slice(0, 10), directors: b.directors.value, genres: b.genres?.value ?? "", languages: b.languages?.value ?? "", source: b.f.value.replace("http:", "https:") }))
      .filter((m) => m.date >= shift(-120) && m.date <= shift(60)); // drops re-releases of old films
    if (films.length < 5) throw new Error(`Wikidata returned only ${films.length} films`);
    return { items: films.sort((a, b) => a.date.localeCompare(b.date)), made: 1 };
  },
};
