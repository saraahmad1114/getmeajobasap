import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProfile, scoreJob, matchJobs, categoryFor, saveProfile, loadProfile, deleteMyData } from '../public/job-matcher/core.js';

const RESUME = `Senior Software Engineer, 8 years of experience. Skills: TypeScript, React, Node.js, Python, SQL, AWS, Docker, LLM, RAG.
Software Engineer 2018 - Present. Bachelor's Degree, Computer Science.`;
const job = (over = {}) => ({ id: '1', title: 'Senior React TypeScript Engineer', company: 'Acme', location: 'Remote, United States',
  url: 'https://example.com/apply', posted: '2026-12-20', remote: true, category: 'Engineering', regions: ['United States'],
  salary: { min: 150000, max: 190000, currency: 'USD' }, ...over });

test('extracts skills, titles, years, education, categories', () => {
  const p = extractProfile(RESUME);
  assert.ok(p.skills.includes('React') && p.skills.includes('TypeScript') && p.skills.includes('RAG'));
  assert.ok(p.titles.includes('Senior Software Engineer') || p.titles.includes('Software Engineer'));
  assert.equal(p.years, 8);
  assert.equal(p.education, "Bachelor's");
  assert.ok(p.categories.includes('Engineering'));
});

test('categories follow 90/75 thresholds', () => {
  assert.equal(categoryFor(95), 'Excellent Match');
  assert.equal(categoryFor(90), 'Excellent Match');
  assert.equal(categoryFor(89), 'Good Match');
  assert.equal(categoryFor(75), 'Good Match');
  assert.equal(categoryFor(74), 'Potential Match');
});

test('strong match scores Excellent with explanation and emphasize list', () => {
  const m = scoreJob(extractProfile(RESUME), job(), { remoteOnly: true, minSalary: 100000 });
  assert.ok(m.score >= 90, `score ${m.score}`);
  assert.equal(m.category, 'Excellent Match');
  assert.ok(m.why.length && m.emphasize.includes('React'));
  assert.equal(m.hiringImmediately, false);
});

test('missing title skills and preference gaps are reported, never auto-reject', () => {
  const m = scoreJob(extractProfile(RESUME), job({ title: 'Senior Kubernetes Rust Engineer', remote: false, location: 'Berlin, Germany', salary: null }),
    { remoteOnly: true, minSalary: 100000 });
  assert.ok(m.score < 90);
  assert.ok(m.missing.some(x => x.includes('Kubernetes')));
  assert.ok(m.missing.some(x => /remote/i.test(x)));
  assert.ok(m.score >= 5);
});

test('hiring immediately only when feed verifies it', () => {
  const p = extractProfile(RESUME);
  assert.equal(scoreJob(p, job()).hiringImmediately, false);
  assert.equal(scoreJob(p, job({ hiringImmediately: true })).hiringImmediately, true);
});

test('matchJobs sorts by score and limits', () => {
  const jobs = [job({ id: 'a', title: 'Warehouse Associate', category: 'Operations' }), job({ id: 'b' }), job({ id: 'c', title: 'React Engineer' })];
  const out = matchJobs(extractProfile(RESUME), jobs, {}, 2);
  assert.equal(out.length, 2);
  assert.ok(out[0].score >= out[1].score);
  assert.notEqual(out[0].job.id, 'a');
});

test('privacy: save only on call, delete removes it', () => {
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  assert.equal(loadProfile(storage), null);
  saveProfile(storage, { skills: ['React'] }, { remoteOnly: true });
  assert.equal(loadProfile(storage).profile.skills[0], 'React');
  assert.equal(deleteMyData(storage), true);
  assert.equal(loadProfile(storage), null);
});

test('empty resume yields empty profile, not invented skills', () => {
  const p = extractProfile('');
  assert.deepEqual(p.skills, []);
  assert.equal(p.years, null);
});
