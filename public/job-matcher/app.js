import { extractProfile, matchJobs, saveProfile, loadProfile, deleteMyData } from './core.js';

const $ = id => document.querySelector(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let resumeText = '', matches = [], poolInfo = '';

const SAMPLE = `Jordan Lee — Senior Software Engineer, 8 years of experience.
Skills: TypeScript, React, React Native, Node.js, Python, FastAPI, SQL, PostgreSQL, AWS, Docker, Kubernetes, GraphQL, REST APIs, CI/CD, Git, Agile, LLM, RAG, Machine Learning.
Experience: Senior Software Engineer 2018 - Present. Built React and TypeScript web apps, Node.js services, and AI features.
Education: Bachelor's Degree, Computer Science.`;

async function fileText(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('File is over 10 MB — paste the text instead.');
  const name = file.name.toLowerCase();
  if (name.endsWith('.txt')) return file.text();
  if (name.endsWith('.docx')) {
    const mammoth = await import('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/+esm');
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      pages.push((await page.getTextContent()).items.map(x => x.str).join(' '));
    }
    return pages.join('\n');
  }
  throw new Error('Please upload a PDF, DOCX, or TXT resume — or paste the text.');
}

async function loadJobs() {
  // Same full current-listings file the homepage searches; fall back to newest 1,000.
  for (const file of ['../jobs.json', '../latest.json']) {
    try {
      const res = await fetch(file);
      if (!res.ok) continue;
      const data = await res.json();
      if (data.jobs?.length) return data;
    } catch { /* try next */ }
  }
  throw new Error('Could not load current listings. Reload to try again.');
}

const money = s => s ? `$${Math.round(s.min / 1000)}k–$${Math.round(s.max / 1000)}k` : null;

function renderProfile(p) {
  const chips = list => el('div', { className: 'chips' }, ...(list.length ? list.map(x => el('span', { className: 'chip' }, x)) : [el('span', { className: 'muted' }, 'None detected — paste more of your resume')]));
  $('#profileOut').replaceChildren(
    el('p', {}, `Titles: ${p.titles.join(', ') || 'not detected'} · Experience: ${p.years ? p.years + '+ years' : 'not detected'} · Education: ${p.education ?? 'not detected'} · Fields: ${p.categories.join(', ') || 'not detected'}`),
    el('p', { className: 'muted' }, 'Skills detected:'), chips(p.skills));
  $('#profilePanel').hidden = false;
}

function renderResults() {
  const min = Number($('#minScore').value), sort = $('#sortBy').value;
  let list = matches.filter(m => m.score >= min);
  if (sort === 'date') list = [...list].sort((a, b) => String(b.job.posted ?? '').localeCompare(String(a.job.posted ?? '')));
  if (sort === 'salary') list = [...list].sort((a, b) => (b.job.salary?.max ?? 0) - (a.job.salary?.max ?? 0));
  $('#count').textContent = `${list.length} matches shown. ${poolInfo}`;
  $('#results').replaceChildren(...list.map(m => {
    const j = m.job;
    const facts = [j.company, j.location, j.remote && 'Remote', money(j.salary), j.posted && `Posted ${j.posted}`,
      m.hiringImmediately && 'Hiring immediately'].filter(Boolean).join(' · ');
    const details = el('details', {}, el('summary', {}, 'Why this score?'),
      el('p', { className: 'muted' }, `Role fit ${m.breakdown.role}/40 · Skills in title ${m.breakdown.skills}/30 · Seniority ${m.breakdown.seniority}/10 · Your preferences ${m.breakdown.preferences}/20`),
      el('p', {}, 'Why you may be qualified:'), el('ul', {}, ...m.why.map(w => el('li', {}, w))),
      ...(m.missing.length ? [el('p', {}, 'Possible gaps to check:'), el('ul', {}, ...m.missing.map(w => el('li', {}, w)))] : []),
      el('p', {}, `Emphasize in your application: ${m.emphasize.join(', ') || 'your most relevant experience'}`));
    return el('li', { className: 'match' },
      el('div', { className: 'score' }, `${m.score}%`, el('small', {}, m.category)),
      el('div', {}, el('h2', {}, j.title), el('p', {}, facts), details),
      el('a', { href: j.url, target: '_blank', rel: 'noopener noreferrer', className: 'apply' }, 'Apply Now'));
  }));
  $('#resultsPanel').hidden = false;
}

async function run() {
  $('#error').textContent = '';
  const text = resumeText || $('#paste').value.trim();
  if (text.length < 80) { $('#error').textContent = 'Add your resume first — upload a file or paste at least a few lines.'; return; }
  const profile = extractProfile(text);
  if (!profile.skills.length && !profile.titles.length) {
    $('#error').textContent = 'We could not detect skills or titles in that text. Paste your full resume, including a skills section.';
    renderProfile(profile); return;
  }
  const prefs = { remoteOnly: $('#remoteOnly').checked, location: $('#location').value.trim(),
    minSalary: Number($('#minSalary').value) || 0 };
  $('#pool').textContent = 'Loading current listings and scoring matches in your browser…';
  try {
    const data = await loadJobs();
    poolInfo = `Searched ${data.jobs.length.toLocaleString()} current listings (updated ${String(data.updated).slice(0, 10)}).`;
    matches = matchJobs(profile, data.jobs, prefs, 50);
    $('#pool').textContent = poolInfo;
    renderProfile(profile); renderResults();
    if ($('#saveConsent').checked) saveProfile(localStorage, profile, prefs);
    $('#resultsPanel').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { $('#error').textContent = e.message; $('#pool').textContent = ''; }
}

$('#file').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  $('#error').textContent = '';
  try { resumeText = await fileText(file); $('#paste').value = ''; $('#pool').textContent = `Read ${file.name} in your browser. Now tap “Find my matches”.`; }
  catch (err) { $('#error').textContent = `${err.message} You can paste the resume text instead.`; }
});
$('#drop').addEventListener('dragover', e => e.preventDefault());
$('#drop').addEventListener('drop', async e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0]; if (!file) return;
  try { resumeText = await fileText(file); $('#pool').textContent = `Read ${file.name} in your browser. Now tap “Find my matches”.`; }
  catch (err) { $('#error').textContent = err.message; }
});
$('#paste').addEventListener('input', () => { resumeText = ''; });
$('#sample').onclick = () => { resumeText = ''; $('#paste').value = SAMPLE; run(); };
$('#matchBtn').onclick = run;
$('#minScore').onchange = renderResults;
$('#sortBy').onchange = renderResults;
$('#deleteData').onclick = () => {
  const ok = deleteMyData(localStorage);
  resumeText = ''; matches = [];
  $('#paste').value = ''; $('#file').value = '';
  $('#profilePanel').hidden = true; $('#resultsPanel').hidden = true;
  $('#pool').textContent = ok ? 'Your saved Job Matcher data was deleted from this browser.' : 'Could not confirm deletion — clear site data in your browser settings.';
};

// Restore a previously consented profile's preferences (never a resume file).
const saved = loadProfile(localStorage);
if (saved?.prefs) {
  $('#remoteOnly').checked = Boolean(saved.prefs.remoteOnly);
  $('#location').value = saved.prefs.location ?? '';
  $('#minSalary').value = saved.prefs.minSalary || '';
  $('#saveConsent').checked = true;
  $('#pool').textContent = 'Loaded your saved preferences from this browser. Upload or paste your resume to match again, or tap “Delete my data”.';
}
