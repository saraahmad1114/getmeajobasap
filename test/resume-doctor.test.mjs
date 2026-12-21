import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResume, analyzeResume, extractJobRequirements, matchJob, suggestRewrites,
  truthCheck, buildDocxXml, validateUpload, profileToText } from '../public/resume-doctor/core.js';

const RESUME = `Jordan Lee
jordan.lee@example.com | 555-014-2288 | linkedin.com/in/jordanlee
SUMMARY
Customer support specialist with 4 years helping SaaS users resolve billing and account issues quickly and kindly every day.
SKILLS
Customer Service, Salesforce, Excel, Communication, Technical Support
EXPERIENCE
Customer Support Specialist, BrightDesk, 2021 - Present
• Responsible for answering support tickets and helped new hires
• Resolved 40+ tickets per day with 96% satisfaction
Support Associate, RetailCo, 2019 - 2021
• Assisted customers with returns
EDUCATION
Associate Degree, City College, 2019`;

test('parses structured profile', () => {
  const p = parseResume(RESUME);
  assert.equal(p.name, 'Jordan Lee');
  assert.equal(p.email, 'jordan.lee@example.com');
  assert.match(p.phone, /555-014-2288/);
  assert.ok(p.skills.includes('Salesforce'));
  assert.equal(p.experience.length, 2);
  assert.equal(p.experience[0].bullets.length, 2);
  assert.ok(p.education[0].includes('City College'));
});

test('analysis is transparent and bounded', () => {
  const a = analyzeResume(parseResume(RESUME));
  assert.ok(a.score > 40 && a.score <= 100);
  assert.equal(a.checks.reduce((x, c) => x + c.points, 0), 100);
  assert.match(a.methodology, /not an ATS score/);
  assert.ok(a.strengths.length && a.recommendations.length);
});

test('job matching categorizes skills', () => {
  const jd = `Customer Support Specialist
Requirements:
- 3+ years experience
- Salesforce, Customer Service, SQL required
Preferred:
- HubSpot, Excel`;
  const req = extractJobRequirements(jd);
  assert.ok(req.requiredSkills.includes('SQL'));
  assert.ok(req.preferredSkills.includes('HubSpot'));
  assert.equal(req.yearsExperience, 3);
  const m = matchJob(parseResume(RESUME), jd);
  assert.ok(m.demonstrated.some(d => d.skill === 'Salesforce'));
  assert.ok(m.notEvidenced.some(d => d.skill === 'SQL'));
  assert.ok(m.percent > 0 && m.percent < 100);
  assert.match(m.explanation, /not automatically missing skills/);
});

test('rewrites never invent numbers', () => {
  const s = suggestRewrites(parseResume(RESUME));
  assert.ok(s.length >= 3);
  for (const x of s) {
    const origNums = new Set(x.original.match(/\d+/g) || []);
    for (const n of x.suggested.match(/\d+/g) || []) assert.ok(origNums.has(n), `invented ${n}`);
  }
  assert.ok(s.some(x => x.suggested.includes('[add a real metric')));
});

test('truth checker flags invented metric, skill, date, title', () => {
  const fake = RESUME + '\nSenior Lead: increased revenue 250% using Kubernetes in 2015. PMP certified.';
  const r = truthCheck(RESUME, fake);
  const types = new Set(r.flags.map(f => f.type));
  assert.ok(types.has('metric') && types.has('skill') && types.has('date') && types.has('title') && types.has('certification'));
  assert.equal(truthCheck(RESUME, RESUME).ok, true);
  // User-confirmed facts clear flags.
  assert.equal(truthCheck(RESUME, RESUME + '\nLed team of 4', 'Led team of 4').ok, true);
});

test('docx xml contains content and escapes XML', () => {
  const p = parseResume(RESUME); p.name = 'Jordan <Lee> & Co';
  const xml = buildDocxXml(p, 'modern');
  assert.ok(xml.includes('Jordan &lt;Lee&gt; &amp; Co'));
  assert.ok(xml.includes('Salesforce'));
  assert.ok(xml.startsWith('<?xml'));
});

test('upload validation and invalid input', () => {
  assert.equal(validateUpload('r.pdf', 1000).ok, true);
  assert.equal(validateUpload('r.exe', 1000).ok, false);
  assert.equal(validateUpload('r.pdf', 11 * 1024 * 1024).ok, false);
  assert.throws(() => parseResume(''));
  assert.throws(() => extractJobRequirements('  '));
  assert.ok(profileToText(parseResume(RESUME)).includes('EXPERIENCE'));
});
