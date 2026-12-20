import { readFile, writeFile } from 'node:fs/promises';
import { SOURCES } from './lib.mjs';
import { buildPages } from './pages.mjs';

const companies = JSON.parse(await readFile(new URL('companies.json', import.meta.url)));
const tasks = Object.entries(companies).flatMap(([ats, list]) => list.map(c => [ats, c]));
const jobs = [];
const failed = [];

// Waits and retries when a feed says we are asking too fast.
async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (res.ok) return res.json();
    if (res.status !== 429 || attempt === 4) throw new Error(`HTTP ${res.status}`);
    await new Promise(done => setTimeout(done, attempt * 5000));
  }
}

async function worker() {
  for (let task; (task = tasks.pop());) {
    const [ats, company] = task;
    try {
      const source = SOURCES[ats];
      const found = [];
      for (let offset = 0; offset !== null;) {
        const data = await getJson(source.url(company, offset));
        found.push(...source.parse(company, data));
        offset = source.next?.(data) ?? null;
      }
      for (const j of found) if (j.url?.startsWith('https://')) jobs.push(j);
    } catch (e) {
      failed.push(`${ats}/${company}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

if (failed.length) console.warn('Skipped:\n  ' + failed.join('\n  '));
// Keep yesterday's file rather than publish an empty site.
if (!jobs.length) throw new Error('No jobs fetched; public/jobs.json left unchanged.');

jobs.sort((a, b) => (b.posted ?? '').localeCompare(a.posted ?? ''));
const updated = new Date().toISOString();
// The page shows latest.json first, then swaps in the full list.
for (const [file, list] of [['latest', jobs.slice(0, 1000)], ['jobs', jobs]]) {
  await writeFile(new URL(`public/${file}.json`, import.meta.url), JSON.stringify({ updated, jobs: list }));
}
console.log(`${jobs.length} jobs from ${new Set(jobs.map(j => j.company)).size} companies`);
console.log(`${await buildPages(jobs, new Date().toISOString().slice(0, 10))} pages in the sitemap`);
