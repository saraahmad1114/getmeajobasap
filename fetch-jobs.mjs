import { readFile, writeFile } from 'node:fs/promises';
import { SOURCES } from './lib.mjs';
import { buildPages } from './pages.mjs';

const companies = JSON.parse(await readFile(new URL('companies.json', import.meta.url)));
const tasks = Object.entries(companies).flatMap(([ats, list]) => list.map(c => [ats, c]));
const jobs = [];
const failed = [];

async function worker() {
  for (let task; (task = tasks.pop());) {
    const [ats, company] = task;
    try {
      const res = await fetch(SOURCES[ats].url(company), { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (const j of SOURCES[ats].parse(company, await res.json())) {
        if (j.url?.startsWith('https://')) jobs.push(j);
      }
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
await writeFile(new URL('public/jobs.json', import.meta.url),
  JSON.stringify({ updated: new Date().toISOString(), jobs }));
console.log(`${jobs.length} jobs from ${new Set(jobs.map(j => j.company)).size} companies`);
console.log(`${await buildPages(jobs, new Date().toISOString().slice(0, 10))} pages in the sitemap`);
