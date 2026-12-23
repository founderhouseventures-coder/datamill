# datamill

Makes, checks, publishes and retires the data behind ten startup sites. Runs on GitHub Actions; nothing runs on a laptop.

1. Every hour `run.mjs` picks the jobs that are due: slot reached (IST), today's quota still open, not cooling down.
2. The job makes new items and checks them. Weak items are thrown away.
3. New items go in, old or expired ones go out, and `public/` is rebuilt. Vercel publishes it.
4. Each site serves its folder at `/library` through one rewrite.

| When this happens | It does this |
|---|---|
| GitHub skips the timer | Each run starts the next one an hour later (wait timer on the `hourly` environment), and picks up everything still due |
| Aether is out of tokens | AI jobs pause for an hour or more; the others continue |
| A job fails | Tries 3 times in the run, then again after 30 min, 1 h, 2 h, 4 h, then every 6 h |
| Daily token budget is spent (`DAILY_TOKENS`, 90,000) | AI jobs wait for the next IST day |
| A job makes nothing for 48 hours | Opens a GitHub issue, and closes it on recovery |

Checks: questions are recalculated by code and solved a second time without the key. Scheme summaries may only use numbers found in their source. Guides may not contain prices or statistics and need 8/10 from a second pass. Grants and films come straight from Grants.gov and Wikidata.

Change slots, quotas or topics in `jobs.mjs`. Test: `node --test test.mjs`. Run some jobs now: `AETHER_API_KEY=... node run.mjs cramwise waymark`.
