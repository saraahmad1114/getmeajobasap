import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCES, category, regions } from '../lib.mjs';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { adTag, buildPages } from '../pages.mjs';
import { filterJobs } from '../public/filter.js';

const [lever] = SOURCES.lever.parse('acme', [{ id: '1', text: 'Data Analyst', hostedUrl: 'https://x.test/1',
  categories: { location: 'London' }, createdAt: Date.parse('2026-12-18'), workplaceType: 'remote',
  salaryRange: { min: 90000, max: 120000, currency: 'USD', interval: 'per-year-salary' } }]);
const [ashby] = SOURCES.ashby.parse('acme', { jobs: [{ id: '2', title: 'Nurse', jobUrl: 'https://x.test/2',
  location: 'Austin, TX', publishedAt: '2026-11-01', compensation: { summaryComponents: [
    { compensationType: 'Salary', minValue: 40, maxValue: 50, currencyCode: 'USD', interval: '1 HOUR' }] } }] });
const [gh] = SOURCES.greenhouse.parse('acme', { jobs: [{ id: 3, title: 'Software Engineer',
  absolute_url: 'https://x.test/3', location: { name: 'Remote - Canada' } }] });
const all = [lever, ashby, gh];
const ids = f => filterJobs(all, f, Date.parse('2026-12-19')).map(j => j.id);

test('feeds normalise to one shape', () => {
  assert.equal(lever.salary.max, 120000);
  assert.equal(ashby.salary, null, 'hourly pay is not treated as yearly');
  assert.equal(gh.posted, null);
  assert.equal(gh.remote, true);
});

test('classification', () => {
  assert.equal(category('Nurse'), 'Healthcare');
  assert.equal(category('Product Designer'), 'Design');
  assert.deepEqual(regions('Austin, TX'), ['United States']);
  assert.deepEqual(regions('Sydney, Australia'), ['Asia-Pacific']);
});

test('filters', () => {
  assert.deepEqual(ids({}), ['lv-1', 'ab-2', 'gh-3']);
  assert.deepEqual(ids({ q: 'analyst acme' }), ['lv-1']);
  assert.deepEqual(ids({ region: 'Canada', remote: 'on' }), ['gh-3']);
  assert.deepEqual(ids({ salary: '100000' }), ['lv-1']);
  assert.deepEqual(ids({ days: 7 }), ['lv-1']);
  assert.deepEqual(ids({ saved: new Set(['ab-2']) }), ['ab-2']);
});

test('search pages escape feed text and only add ads with a real publisher id', async () => {
  const root = pathToFileURL(mkdtempSync(join(tmpdir(), 'pages-')) + '/');
  mkdirSync(new URL('public/', root));
  writeFileSync(new URL('public/index.html', root), '<!--ads--><!--/ads--><!--lists--><!--/lists-->');
  writeFileSync(new URL('site.json', root), JSON.stringify({ url: 'https://x.test', name: 'x', adsensePublisherId: '' }));
  await buildPages([{ ...lever, title: '<script>bad</script>' }], '2026-12-19', root);
  const page = readFileSync(new URL('public/jobs/remote/index.html', root), 'utf8');
  assert.ok(!page.includes('<script>bad'));
  assert.match(readFileSync(new URL('public/sitemap.xml', root), 'utf8'), /x\.test\/jobs\/region-europe\//);
  assert.equal(adTag(''), '');
  assert.match(adTag('ca-pub-123'), /client=ca-pub-123/);
});

test('paged and extra feeds', () => {
  const data = { offset: 0, totalFound: 150, content: [{ id: '9', name: 'Driver', releasedDate: '2026-12-01T00:00:00Z',
    company: { name: 'Acme' }, location: { fullLocation: 'Berlin, , Germany', remote: false } }] };
  const [sr] = SOURCES.smartrecruiters.parse('acme', data);
  assert.equal(sr.url, 'https://jobs.smartrecruiters.com/acme/9');
  assert.equal(sr.location, 'Berlin, Germany');
  assert.equal(SOURCES.smartrecruiters.next(data), 1);
  assert.equal(SOURCES.smartrecruiters.next({ ...data, totalFound: 1 }), null);
  const [rc] = SOURCES.recruitee.parse('acme', { offers: [{ id: 1, title: 'Chef', careers_url: 'https://x.test/c',
    published_at: '2026-12-01 10:00:00 UTC' }] });
  assert.equal(rc.posted, '2026-12-01');
});
