import { parseResume, analyzeResume, matchJob, suggestRewrites, regenerateSuggestion,
  truthCheck, profileToText, buildDocxXml, DOCX_CONTENT_TYPES, DOCX_RELS, validateUpload, escapeXml } from './core.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = escapeXml;
let profile = null, originalText = '', suggestions = [], template = 'classic', lastMatch = null, lastAnalysis = null;
const accepted = new Map();
const STEPS = ['Upload','Review','Analysis','Match','Improve','Verify','Export'];

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
function go(step) {
  $$('.panel').forEach(p => p.hidden = p.dataset.step !== step);
  $$('#steps li').forEach(li => li.toggleAttribute('aria-current', li.dataset.step === step));
  if (step === 'Analysis') renderAnalysis();
  if (step === 'Improve') renderSuggestions();
  if (step === 'Export') renderPreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$('#steps').innerHTML = STEPS.map(s => `<li data-step="${s}" tabindex="0">${s}</li>`).join('');
$$('#steps li').forEach(li => li.addEventListener('click', () => go(li.dataset.step)));
$$('[data-go]').forEach(b => b.addEventListener('click', () => { syncProfile(); go(b.dataset.go); }));
go('Upload');

/* ---------- extraction (untrusted input: text only, never executed) ---------- */
async function extractText(file) {
  const v = validateUpload(file.name, file.size);
  if (!v.ok) throw new Error(v.error);
  if (v.ext === 'txt') return file.text();
  if (v.ext === 'docx') {
    const mammoth = await import('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/+esm');
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value;
  }
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let lastY = null;
    for (const item of tc.items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > 2) out += '\n';
      out += item.str + ' ';
      lastY = item.transform[5];
    }
    out += '\n';
  }
  return out;
}

async function loadResume(text) {
  profile = parseResume(text);
  originalText = text;
  accepted.clear(); suggestions = suggestRewrites(profile);
  fillForm();
  toast('Resume parsed — review what we found.');
  go('Review');
}
async function handleFile(file) {
  $('#uploadError').textContent = '';
  try { toast('Reading your resume…'); await loadResume(await extractText(file)); }
  catch (e) { $('#uploadError').textContent = `${e.message} You can paste the text instead.`; }
}
$('#file').addEventListener('change', e => e.target.files[0] && handleFile(e.target.files[0]));
const drop = $('#drop');
['dragover','dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => {
  e.preventDefault(); drop.classList.toggle('over', ev === 'dragover');
  if (ev === 'drop' && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
}));
$('#parsePaste').addEventListener('click', async () => {
  $('#uploadError').textContent = '';
  try { await loadResume($('#paste').value); } catch (e) { $('#uploadError').textContent = e.message; }
});
$('#sample').addEventListener('click', () => loadResume(SAMPLE));

const SAMPLE = `Jordan Lee
jordan.lee@example.com | 555-014-2288 | linkedin.com/in/jordanlee
SUMMARY
Customer support specialist with 4 years helping SaaS users resolve billing and account issues quickly and kindly.
SKILLS
Customer Service, Salesforce, Excel, Communication, Technical Support
EXPERIENCE
Customer Support Specialist, BrightDesk, 2021 - Present
• Responsible for answering support tickets and helped new hires learn the queue
• Resolved 40+ tickets per day with 96% satisfaction
• Worked on help center articles
Support Associate, RetailCo, 2019 - 2021
• Assisted customers with returns and exchanges
• Trained 6 seasonal staff
EDUCATION
Associate Degree, City College, 2019`;

/* ---------- review form ---------- */
function fillForm() {
  $('#f-name').value = profile.name; $('#f-email').value = profile.email; $('#f-phone').value = profile.phone;
  $('#f-links').value = profile.links.join('\n'); $('#f-summary').value = profile.summary;
  $('#f-skills').value = profile.skills.join(', ');
  $('#f-experience').value = profile.experience.map(e =>
    [e.heading, e.subheading, ...(e.bullets || []).map(b => `• ${b}`)].filter(Boolean).join('\n')).join('\n\n');
  $('#f-education').value = profile.education.join('\n');
  $('#f-certifications').value = profile.certifications.join('\n');
  $('#f-projects').value = profile.projects.join('\n');
}
const splitLines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
function syncProfile() {
  if (!profile) return;
  profile.name = $('#f-name').value.trim(); profile.email = $('#f-email').value.trim();
  profile.phone = $('#f-phone').value.trim(); profile.links = splitLines($('#f-links').value);
  profile.summary = $('#f-summary').value.trim();
  profile.skills = $('#f-skills').value.split(',').map(s => s.trim()).filter(Boolean);
  profile.experience = $('#f-experience').value.split(/\n\s*\n/).filter(Boolean).map(block => {
    const ls = splitLines(block); const bullets = ls.filter(l => /^[•\-*]/.test(l)).map(l => l.replace(/^[•\-*]\s*/, ''));
    const heads = ls.filter(l => !/^[•\-*]/.test(l));
    return { heading: heads[0] || '', subheading: heads[1] || '', bullets };
  });
  profile.education = splitLines($('#f-education').value);
  profile.certifications = splitLines($('#f-certifications').value);
  profile.projects = splitLines($('#f-projects').value);
  // Re-derive suggestions from edited profile, keeping accepted text by original.
  suggestions = suggestRewrites(profile);
}

/* ---------- analysis ---------- */
function renderAnalysis() {
  if (!profile) return;
  syncProfile();
  lastAnalysis = analyzeResume(profile);
  const a = lastAnalysis;
  $('#analysisOut').innerHTML = `
    <div class="score"><b>${a.score}</b><div><strong>Diagnostic score / 100</strong>
    <p class="muted">${esc(a.methodology)}</p></div></div>
    <table class="checks">${a.checks.map(c => `<tr><td>${esc(c.label)}</td><td>${c.earned} / ${c.points}</td></tr>`).join('')}</table>
    <h3>Strengths</h3><ul>${a.strengths.map(s => `<li>${esc(s)}</li>`).join('') || '<li>—</li>'}</ul>
    <h3>Improvement opportunities</h3><ul>${a.gaps.map(s => `<li>${esc(s)}</li>`).join('') || '<li>None found.</li>'}</ul>
    <h3>Recommendations</h3><ul>${a.recommendations.map(s => `<li>${esc(s)}</li>`).join('') || '<li>Looks solid — tailor it to each job next.</li>'}</ul>`;
}

/* ---------- matching ---------- */
$('#matchBtn').addEventListener('click', () => {
  if (!profile) { toast('Upload a resume first.'); return; }
  syncProfile();
  try {
    lastMatch = matchJob(profile, $('#jd').value);
    const m = lastMatch;
    const chips = (arr, cls, extra = () => '') => arr.length
      ? `<div class="chips">${arr.map(d => `<span class="chip ${cls}">${esc(d.skill)}${d.required ? ' (required)' : ''}${extra(d)}</span>`).join('')}</div>` : '<p class="muted">None.</p>';
    $('#matchOut').innerHTML = `
      <div class="score"><b>${m.percent}%</b><div><strong>Explainable compatibility</strong><p class="muted">${esc(m.explanation)}</p></div></div>
      <h3>Demonstrated skills</h3>${chips(m.demonstrated, 'good')}
      <h3>Potentially demonstrated — document them better</h3>${chips(m.potential, 'maybe', d => ` · related: ${esc(d.evidence.join(', '))}`)}
      <h3>Not evidenced in your resume</h3>${chips(m.notEvidenced, 'miss')}
      <p class="muted">Never add a skill you don't have. If you do have it, add real evidence to your resume in Review.</p>
      ${m.clarify.length ? `<h3>Needs clarification</h3><ul>${m.clarify.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}`;
  } catch (e) { $('#matchOut').innerHTML = `<p class="error">${esc(e.message)}</p>`; }
});

/* ---------- rewrites ---------- */
function renderSuggestions() {
  if (!profile) return;
  syncProfile();
  const box = $('#suggestions');
  if (!suggestions.length) { box.innerHTML = '<p class="muted">No bullets or summary found to improve.</p>'; return; }
  box.innerHTML = suggestions.map((s, i) => `
    <article class="sugg ${accepted.has(s.id) ? 'accepted' : ''}" data-i="${i}">
      <strong>${esc(s.section)}</strong>
      <p class="orig">${esc(s.original)}</p>
      <label>Suggested<textarea rows="3" class="suggText">${esc(accepted.get(s.id) ?? s.suggested)}</textarea></label>
      <p class="muted">${esc(s.explanation)}</p>
      <p class="actions">
        <button class="btn solid" data-act="accept" type="button">Accept</button>
        <button class="btn" data-act="reject" type="button">Reject</button>
        <button class="btn" data-act="regen" type="button">Regenerate</button>
      </p>
    </article>`).join('');
  box.querySelectorAll('.sugg').forEach(card => {
    const i = Number(card.dataset.i); let variant = 0;
    card.querySelector('[data-act=accept]').addEventListener('click', () => {
      accepted.set(suggestions[i].id, card.querySelector('.suggText').value.trim());
      card.classList.add('accepted'); card.classList.remove('rejected'); toast('Accepted — original preserved.');
    });
    card.querySelector('[data-act=reject]').addEventListener('click', () => {
      accepted.delete(suggestions[i].id); card.classList.add('rejected'); card.classList.remove('accepted');
    });
    card.querySelector('[data-act=regen]').addEventListener('click', () => {
      variant = variant ? 0 : 1;
      suggestions[i] = regenerateSuggestion(suggestions[i], variant);
      card.querySelector('.suggText').value = suggestions[i].suggested;
    });
  });
}
function finalProfile() {
  syncProfile();
  const p = structuredClone(profile);
  for (const s of suggestions) {
    if (!accepted.has(s.id)) continue;
    const text = accepted.get(s.id);
    if (s.id === 'summary') p.summary = text;
    else {
      const [, ei, bi] = s.id.split('-').map(Number);
      if (p.experience[ei]?.bullets[bi] !== undefined) p.experience[ei].bullets[bi] = text;
    }
  }
  return p;
}

/* ---------- truth checker ---------- */
function runVerify() {
  if (!profile) return null;
  const result = truthCheck(originalText, profileToText(finalProfile()), $('#confirmed').value);
  $('#verifyOut').innerHTML = result.ok
    ? '<p class="ok">✅ No unsupported claims detected. Every number, skill, date, and title traces to your original resume or facts you confirmed.</p>'
    : result.flags.map(f => `<p class="flag"><strong>${esc(f.type)}:</strong> ${esc(f.message)}</p>`).join('');
  return result;
}
$('#verifyBtn').addEventListener('click', runVerify);

/* ---------- export ---------- */
$$('[data-template]').forEach(b => b.addEventListener('click', () => {
  template = b.dataset.template;
  $$('[data-template]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderPreview();
}));
function renderPreview() {
  if (!profile) { $('#preview').innerHTML = '<p>Upload a resume first.</p>'; return; }
  const p = finalProfile();
  $('#preview').className = `preview ${template}`;
  $('#preview').innerHTML = `
    <h1>${esc(p.name || 'Your Name')}</h1>
    <p class="contact">${esc([p.email, p.phone, ...p.links].filter(Boolean).join(' | '))}</p>
    ${p.summary ? `<h2>Summary</h2><p>${esc(p.summary)}</p>` : ''}
    ${p.skills.length ? `<h2>Skills</h2><p>${esc(p.skills.join(', '))}</p>` : ''}
    ${p.experience.length ? `<h2>Experience</h2>${p.experience.map(e =>
      `${e.heading ? `<p><strong>${esc(e.heading)}</strong></p>` : ''}${e.subheading ? `<p>${esc(e.subheading)}</p>` : ''}<ul>${(e.bullets || []).map(b => `<li>${esc(b)}</li>`).join('')}</ul>`).join('')}` : ''}
    ${p.projects.length ? `<h2>Projects</h2><ul>${p.projects.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${p.education.length ? `<h2>Education</h2>${p.education.map(x => `<p>${esc(x)}</p>`).join('')}` : ''}
    ${p.certifications.length ? `<h2>Certifications</h2>${p.certifications.map(x => `<p>${esc(x)}</p>`).join('')}` : ''}`;
}
function exportGate() {
  $('#exportError').textContent = '';
  if (!profile) { $('#exportError').textContent = 'Upload a resume first.'; return false; }
  const result = runVerify();
  if (result && !result.ok && !$('#ack').checked) {
    $('#exportError').textContent = 'Truth checker found flags. Fix them, confirm the facts in Verify, or check the acknowledgment box there before exporting.';
    go('Verify'); return false;
  }
  return true;
}
$('#pdfBtn').addEventListener('click', () => { if (exportGate()) { renderPreview(); window.print(); } });

// Minimal stored (uncompressed) ZIP writer — a .docx is a zip of XML parts.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(bytes) { let c = 0xFFFFFFFF; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = enc.encode(name), data = enc.encode(content), crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(8, 0, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(head.buffer), nameBytes, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, nameBytes.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)],
    { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
$('#docxBtn').addEventListener('click', () => {
  if (!exportGate()) return;
  const blob = zipStore([
    ['[Content_Types].xml', DOCX_CONTENT_TYPES],
    ['_rels/.rels', DOCX_RELS],
    ['word/document.xml', buildDocxXml(finalProfile(), template)],
  ]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(profile.name || 'resume').replace(/[^\w]+/g, '-')}-resume.docx`;
  a.click(); URL.revokeObjectURL(a.href);
  toast('DOCX downloaded.');
});

/* ---------- versions (localStorage only) ---------- */
const KEY = 'resume-doctor-versions';
const loadVersions = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
function renderVersions() {
  const vs = loadVersions();
  $('#versions').innerHTML = vs.length ? vs.map((v, i) => `<li><div><h2>${esc(v.name)}</h2>
    <p>${esc(new Date(v.savedAt).toLocaleString())} · score ${v.score ?? '—'}${v.matchPercent != null ? ` · match ${v.matchPercent}%` : ''}</p></div>
    <button class="btn" data-load="${i}" type="button">Load</button>
    <button class="btn danger" data-del="${i}" type="button">Delete</button></li>`).join('')
    : '<li><div><p>No saved versions yet.</p></div></li>';
  $$('#versions [data-load]').forEach(b => b.addEventListener('click', () => {
    const v = loadVersions()[Number(b.dataset.load)];
    profile = v.profile; originalText = v.originalText || profileToText(profile);
    accepted.clear(); suggestions = suggestRewrites(profile); fillForm(); toast('Version loaded.'); go('Review');
  }));
  $$('#versions [data-del]').forEach(b => b.addEventListener('click', () => {
    const vs2 = loadVersions(); vs2.splice(Number(b.dataset.del), 1);
    localStorage.setItem(KEY, JSON.stringify(vs2)); renderVersions(); toast('Version deleted.');
  }));
}
$('#saveBtn').addEventListener('click', () => {
  if (!profile) { toast('Upload a resume first.'); return; }
  const name = prompt('Name this version (e.g. Support role — BrightDesk):', `${profile.name || 'Resume'} — ${new Date().toLocaleDateString()}`);
  if (!name) return;
  const vs = loadVersions();
  vs.unshift({ name, savedAt: Date.now(), profile: finalProfile(), originalText,
    jd: $('#jd').value, score: lastAnalysis?.score ?? analyzeResume(profile).score,
    matchPercent: lastMatch?.percent ?? null });
  localStorage.setItem(KEY, JSON.stringify(vs.slice(0, 20)));
  renderVersions(); toast('Version saved in this browser.');
});
$('#deleteAll').addEventListener('click', () => {
  if (!confirm('Delete all saved Resume Doctor versions from this browser?')) return;
  localStorage.removeItem(KEY); renderVersions(); toast('All Resume Doctor data deleted.');
});
renderVersions();
