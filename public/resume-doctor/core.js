// Resume Doctor core logic. Pure, dependency-free, runs in browser and Node.
// Honest scope: transparent rule-based "smart analysis", not a hosted LLM and
// not an ATS. Nothing here invents facts about the user.

export const SKILLS = [
  'JavaScript','TypeScript','React','React Native','Angular','Vue','Node.js','Next.js','NestJS','Express',
  'Python','Django','Flask','FastAPI','Java','Spring Boot','Kotlin','Swift','Go','Rust','C++','C#','.NET','PHP','Laravel','Ruby','Rails',
  'SQL','PostgreSQL','MySQL','MongoDB','Redis','GraphQL','REST APIs','HTML','CSS','Tailwind',
  'AWS','Azure','GCP','Docker','Kubernetes','Terraform','CI/CD','Git','Linux','Firebase','Supabase',
  'Machine Learning','Data Analysis','Excel','Tableau','Power BI','Salesforce','HubSpot','Figma','Adobe Photoshop',
  'Project Management','Agile','Scrum','Customer Service','Sales','Marketing','SEO','Content Writing','Copywriting',
  'Accounting','Bookkeeping','QuickBooks','Nursing','Patient Care','HIPAA','Teaching','Curriculum Development',
  'Communication','Leadership','Team Management','Problem Solving','Time Management','Public Speaking',
  'Spanish','French','German','Mandarin','Forklift','CDL','Welding','HVAC','Plumbing','Electrical',
  'A/B Testing','Statistics','R','SAS','Spark','Kafka','Airflow','dbt','Snowflake','Databricks',
  'Cybersecurity','Networking','Technical Support','Quality Assurance','Testing','Selenium','Jest',
];

const RELATED = {
  React: ['JavaScript','TypeScript','Next.js','React Native'],
  'Node.js': ['JavaScript','Express','NestJS'],
  Python: ['Django','Flask','FastAPI','Data Analysis'],
  Java: ['Spring Boot','Kotlin'],
  AWS: ['Docker','Kubernetes','Terraform','Azure','GCP'],
  SQL: ['PostgreSQL','MySQL','Data Analysis'],
  'Machine Learning': ['Python','Statistics','Data Analysis'],
  'Project Management': ['Agile','Scrum','Leadership'],
  Sales: ['Customer Service','Communication','HubSpot','Salesforce'],
  Marketing: ['SEO','Content Writing','Copywriting'],
  Nursing: ['Patient Care','HIPAA'],
};

const ACTION_VERBS = ['achieved','built','created','delivered','designed','developed','drove','improved','increased','launched','led','managed','reduced','saved','shipped','trained','automated','optimized','resolved','supported','analyzed','implemented','coordinated','generated','maintained','produced','streamlined','negotiated','mentored','owned','partnered','presented','researched','supervised','transformed','won'];
const WEAK_STARTS = { 'responsible for': 'Owned', 'worked on': 'Built', 'helped': 'Supported', 'did': 'Delivered', 'made': 'Created', 'was in charge of': 'Led', 'tasked with': 'Delivered', 'assisted with': 'Supported', 'involved in': 'Contributed to' };

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const escapeXml = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const norm = s => String(s ?? '').toLowerCase();
export const lines = text => String(text ?? '').replace(/\r/g,'').split('\n').map(l => l.trim()).filter(Boolean);

export function findSkills(text) {
  const t = ` ${norm(text)} `;
  return SKILLS.filter(skill => {
    const pattern = new RegExp(`(?<![a-z0-9+#.])${escRe(norm(skill))}(?![a-z0-9+#])`, 'i');
    return pattern.test(t);
  });
}

const SECTION_RE = /^(summary|professional summary|profile|objective|experience|work experience|employment history|professional experience|skills|technical skills|core competencies|education|certifications?|projects?|achievements?|awards?)\s*:?$/i;
function sectionName(line) {
  const m = line.match(SECTION_RE);
  if (!m) return null;
  const key = norm(m[1]);
  if (key.includes('summary') || key === 'profile' || key === 'objective') return 'summary';
  if (key.includes('experience') || key.includes('employment')) return 'experience';
  if (key.includes('skill') || key.includes('competenc')) return 'skills';
  if (key.includes('education')) return 'education';
  if (key.includes('certification')) return 'certifications';
  if (key.includes('project')) return 'projects';
  return 'other';
}

const DATE_RE = /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*)?\d{4}\s*(?:-|–|—|to)\s*(?:present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d{4}|\d{4})/i;

export function parseResume(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Resume text is empty.');
  const ls = lines(text);
  const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [''])[0];
  const phone = (text.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/) || [''])[0];
  const links = [...new Set(text.match(/(?:https?:\/\/|www\.)[^\s,)]+|(?:linkedin|github)\.com\/[^\s,)]+/gi) || [])];
  // Name: first short line without contact markers, before any section.
  let name = '';
  for (const l of ls.slice(0, 5)) {
    if (sectionName(l)) break;
    if (!l.includes('@') && !/\d{3}/.test(l) && l.split(/\s+/).length <= 5 && /^[A-Za-z][A-Za-z .'-]+$/.test(l)) { name = l; break; }
  }
  const sections = { summary: [], experience: [], skills: [], education: [], certifications: [], projects: [], other: [] };
  let current = 'other';
  for (const l of ls) {
    const s = sectionName(l);
    if (s) { current = s; continue; }
    sections[current].push(l);
  }
  // Experience entries: split on lines containing a date range.
  const experience = [];
  let entry = null;
  for (const l of sections.experience) {
    const bullet = /^[•\-*▪·]/.test(l);
    const clean = l.replace(/^[•\-*▪·]\s*/, '');
    if (!bullet && DATE_RE.test(l)) {
      entry = { heading: clean, bullets: [] };
      experience.push(entry);
    } else if (bullet) {
      if (!entry) { entry = { heading: '', bullets: [] }; experience.push(entry); }
      entry.bullets.push(clean);
    } else if (entry && !entry.bullets.length && entry.heading && !entry.subheading) {
      entry.subheading = clean;
    } else if (!entry) {
      entry = { heading: clean, bullets: [] }; experience.push(entry);
    } else {
      entry.bullets.push(clean);
    }
  }
  const skillText = sections.skills.join(', ');
  const listed = skillText.split(/[,|•·;]/).map(s => s.trim()).filter(s => s.length > 1 && s.length < 40);
  const skills = [...new Set([...findSkills(text), ...listed])].slice(0, 60);
  return {
    name, email, phone, links,
    summary: sections.summary.join(' '),
    experience,
    skills,
    education: sections.education,
    certifications: sections.certifications,
    projects: sections.projects,
    rawText: text,
  };
}

export function profileToText(p) {
  const parts = [p.name, [p.email, p.phone, ...(p.links || [])].filter(Boolean).join(' | ')];
  if (p.summary) parts.push('SUMMARY', p.summary);
  if (p.skills?.length) parts.push('SKILLS', p.skills.join(', '));
  if (p.experience?.length) {
    parts.push('EXPERIENCE');
    for (const e of p.experience) {
      if (e.heading) parts.push(e.heading);
      if (e.subheading) parts.push(e.subheading);
      for (const b of e.bullets || []) parts.push(`• ${b}`);
    }
  }
  if (p.projects?.length) parts.push('PROJECTS', ...p.projects);
  if (p.education?.length) parts.push('EDUCATION', ...p.education);
  if (p.certifications?.length) parts.push('CERTIFICATIONS', ...p.certifications);
  return parts.filter(Boolean).join('\n');
}

export function analyzeResume(profile) {
  const bullets = (profile.experience || []).flatMap(e => e.bullets || []);
  const quantified = bullets.filter(b => /\d/.test(b));
  const strong = bullets.filter(b => ACTION_VERBS.includes(norm(b).split(/\s+/)[0]));
  const words = profileToText(profile).split(/\s+/).filter(Boolean).length;
  const checks = [
    { id: 'contact', label: 'Contact info (email + phone)', points: 10, earned: (profile.email ? 6 : 0) + (profile.phone ? 4 : 0) },
    { id: 'summary', label: 'Professional summary (40+ words)', points: 15, earned: !profile.summary ? 0 : profile.summary.split(/\s+/).length >= 40 ? 15 : 8 },
    { id: 'experience', label: 'Experience entries with bullets', points: 20, earned: Math.min(20, (profile.experience?.length || 0) * 6 + Math.min(8, bullets.length)) },
    { id: 'quantified', label: 'Bullets with measurable impact', points: 20, earned: bullets.length ? Math.round(20 * quantified.length / bullets.length) : 0 },
    { id: 'verbs', label: 'Bullets starting with action verbs', points: 15, earned: bullets.length ? Math.round(15 * strong.length / bullets.length) : 0 },
    { id: 'skills', label: 'Skills listed (8+)', points: 10, earned: Math.min(10, Math.round((profile.skills?.length || 0) / 8 * 10)) },
    { id: 'education', label: 'Education present', points: 5, earned: profile.education?.length ? 5 : 0 },
    { id: 'length', label: 'Length 300–900 words', points: 5, earned: words >= 300 && words <= 900 ? 5 : words >= 150 ? 3 : 0 },
  ];
  const score = checks.reduce((a, c) => a + c.earned, 0);
  const strengths = [], gaps = [], recommendations = [];
  if (profile.summary) strengths.push('Has a professional summary.'); else { gaps.push('No professional summary found.'); recommendations.push('Add a 2–3 sentence summary naming your role, years of experience, and strongest skills.'); }
  if (bullets.length && quantified.length / bullets.length >= 0.4) strengths.push(`${quantified.length} of ${bullets.length} bullets include measurable impact.`);
  else if (bullets.length) { gaps.push(`Only ${quantified.length} of ${bullets.length} bullets include numbers.`); recommendations.push('Add real numbers you can verify — team size, volume, time saved, revenue, users. Never invent metrics.'); }
  if (bullets.length && strong.length / bullets.length < 0.5) { gaps.push('Many bullets start with weak phrasing.'); recommendations.push('Start bullets with action verbs: built, led, reduced, shipped, trained.'); }
  else if (bullets.length) strengths.push('Bullets mostly start with strong action verbs.');
  if ((profile.skills?.length || 0) >= 8) strengths.push(`${profile.skills.length} skills identified.`);
  else { gaps.push('Few skills detected.'); recommendations.push('Add a skills section with tools and abilities you genuinely have.'); }
  if (!profile.email || !profile.phone) gaps.push('Missing email or phone.');
  if (!profile.education?.length) gaps.push('No education section detected.');
  if (words < 300) recommendations.push('Resume looks short — add detail on responsibilities and outcomes.');
  if (words > 900) recommendations.push('Resume looks long — trim older or less relevant detail.');
  return { score, maxScore: 100, checks, strengths, gaps, recommendations, stats: { bullets: bullets.length, quantified: quantified.length, strongVerbs: strong.length, words },
    methodology: 'Transparent diagnostic: points for contact info (10), summary (15), experience detail (20), quantified impact (20), action verbs (15), skills (10), education (5), length (5). This is not an ATS score and does not guarantee interviews.' };
}

export function extractJobRequirements(jd) {
  if (typeof jd !== 'string' || !jd.trim()) throw new Error('Job description is empty.');
  const ls = lines(jd);
  const title = ls.find(l => l.length < 80 && !/[.!?]$/.test(l)) || '';
  const required = [], preferred = [];
  let mode = 'required';
  for (const l of ls) {
    const low = norm(l);
    if (/preferred|nice to have|bonus|plus/.test(low) && l.length < 60) mode = 'preferred';
    else if (/required|requirements|qualifications|must have|what you.ll need/.test(low) && l.length < 60) mode = 'required';
    for (const s of findSkills(l)) (mode === 'preferred' ? preferred : required).push(s);
  }
  const req = [...new Set(required)];
  const pref = [...new Set(preferred)].filter(s => !req.includes(s));
  const years = (jd.match(/(\d+)\+?\s*(?:years|yrs)/i) || [])[1];
  return { title, requiredSkills: req, preferredSkills: pref, yearsExperience: years ? Number(years) : null };
}

export function matchJob(profile, jd) {
  const req = extractJobRequirements(jd);
  const resumeText = profileToText(profile);
  const have = new Set(findSkills(resumeText).map(norm));
  const demonstrated = [], potential = [], notEvidenced = [], clarify = [];
  for (const skill of [...req.requiredSkills, ...req.preferredSkills]) {
    const required = req.requiredSkills.includes(skill);
    if (have.has(norm(skill))) demonstrated.push({ skill, required });
    else {
      const related = (RELATED[skill] || []).filter(r => have.has(norm(r)));
      if (related.length) potential.push({ skill, required, evidence: related });
      else notEvidenced.push({ skill, required });
    }
  }
  if (req.yearsExperience) clarify.push(`Job asks for ${req.yearsExperience}+ years — confirm your total relevant experience before applying.`);
  if (!req.requiredSkills.length && !req.preferredSkills.length) clarify.push('No known skills detected in this job description — matching may be incomplete.');
  const total = req.requiredSkills.length + req.preferredSkills.length;
  const weighted = demonstrated.reduce((a, d) => a + (d.required ? 2 : 1), 0) + potential.reduce((a, d) => a + (d.required ? 1 : 0.5), 0);
  const max = req.requiredSkills.length * 2 + req.preferredSkills.length;
  const percent = max ? Math.round(100 * weighted / max) : 0;
  return { requirements: req, demonstrated, potential, notEvidenced, clarify, percent,
    explanation: `Compatibility ${percent}%: demonstrated required skills count double, preferred single, potentially-demonstrated half. ${demonstrated.length} demonstrated, ${potential.length} potentially demonstrated, ${notEvidenced.length} not evidenced of ${total} skills found. Missing keywords are not automatically missing skills — only add skills you truly have.` };
}

function rewriteBullet(bullet, variant = 0) {
  let text = bullet.trim().replace(/\.$/, '');
  let why = [];
  for (const [weak, strong] of Object.entries(WEAK_STARTS)) {
    if (norm(text).startsWith(weak)) { text = strong + text.slice(weak.length); why.push(`Replaced weak opening “${weak}” with an action verb.`); break; }
  }
  text = text.replace(/\b(in order to|due to the fact that|a lot of|various|etc\.?)\b/gi, m => ({ 'in order to': 'to', 'due to the fact that': 'because', 'a lot of': 'many', various: 'multiple', etc: '' }[norm(m)] ?? m)).replace(/\s{2,}/g, ' ').trim();
  if (!ACTION_VERBS.includes(norm(text).split(/\s+/)[0]) && variant === 1) { text = `Delivered ${text.charAt(0).toLowerCase()}${text.slice(1)}`; why.push('Led with an action verb.'); }
  if (!/\d/.test(text)) { text += ' [add a real metric: size, volume, time, or result]'; why.push('Prompts for a verifiable metric — no number was invented.'); }
  if (!why.length) why.push('Tightened wording while preserving your facts.');
  return { suggested: text.charAt(0).toUpperCase() + text.slice(1), explanation: why.join(' ') };
}

export function suggestRewrites(profile) {
  const out = [];
  if (profile.summary) {
    const r = rewriteBullet(profile.summary);
    out.push({ id: 'summary', section: 'Summary', original: profile.summary, ...r });
  }
  (profile.experience || []).forEach((e, ei) => (e.bullets || []).forEach((b, bi) => {
    out.push({ id: `exp-${ei}-${bi}`, section: e.heading || 'Experience', original: b, ...rewriteBullet(b) });
  }));
  return out;
}
export function regenerateSuggestion(suggestion, variant) {
  return { ...suggestion, ...rewriteBullet(suggestion.original, variant) };
}

const numbersIn = t => new Set((String(t).match(/\d[\d,.]*%?/g) || []).map(n => n.replace(/,/g, '')));
const datesIn = t => new Set((String(t).match(/\b(?:19|20)\d{2}\b/g) || []));

export function truthCheck(originalText, finalText, confirmedText = '') {
  const source = `${originalText}\n${confirmedText}`;
  const flags = [];
  const srcNums = numbersIn(source);
  for (const n of numbersIn(finalText)) if (!srcNums.has(n)) flags.push({ type: 'metric', claim: n, message: `Number “${n}” does not appear in your original resume or confirmed facts. Verify or remove it.` });
  const srcSkills = new Set(findSkills(source).map(norm));
  for (const s of findSkills(finalText)) if (!srcSkills.has(norm(s))) flags.push({ type: 'skill', claim: s, message: `Skill “${s}” is not evidenced in your original resume. Only keep it if you truly have it and confirm it.` });
  const srcDates = datesIn(source);
  for (const d of datesIn(finalText)) if (!srcDates.has(d)) flags.push({ type: 'date', claim: d, message: `Year “${d}” was not in your original resume. Check employment/education dates.` });
  for (const title of ['senior', 'lead', 'manager', 'director', 'principal', 'chief', 'vp', 'head of']) {
    if (new RegExp(`\\b${title}\\b`, 'i').test(finalText) && !new RegExp(`\\b${title}\\b`, 'i').test(source))
      flags.push({ type: 'title', claim: title, message: `Title word “${title}” was added. Do not inflate job titles.` });
  }
  for (const cert of ['PMP','AWS Certified','CPA','RN','CISSP','Scrum Master','Google Certified','Microsoft Certified']) {
    if (norm(finalText).includes(norm(cert)) && !norm(source).includes(norm(cert)))
      flags.push({ type: 'certification', claim: cert, message: `Certification “${cert}” was not in your original resume.` });
  }
  // Placeholder prompts must not ship.
  if (/\[add a real metric/i.test(finalText)) flags.push({ type: 'placeholder', claim: '[add a real metric…]', message: 'A metric placeholder is still in the text. Replace it with a real number or delete it.' });
  return { flags, ok: flags.length === 0 };
}

export function buildDocxXml(profile, template = 'classic') {
  const p = (text, opts = {}) => `<w:p><w:pPr>${opts.align ? `<w:jc w:val="${opts.align}"/>` : ''}${opts.spaceAfter ? `<w:spacing w:after="${opts.spaceAfter}"/>` : ''}</w:pPr><w:r><w:rPr>${opts.bold ? '<w:b/>' : ''}${opts.size ? `<w:sz w:val="${opts.size}"/>` : ''}${opts.color ? `<w:color w:val="${opts.color}"/>` : ''}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
  const accent = template === 'modern' ? 'B45309' : '111827';
  const heading = t => p(t.toUpperCase(), { bold: true, size: 24, color: accent, spaceAfter: 80 });
  const body = [
    p(profile.name || 'Your Name', { bold: true, size: 36, align: template === 'modern' ? 'left' : 'center' }),
    p([profile.email, profile.phone, ...(profile.links || [])].filter(Boolean).join(' | '), { size: 20, align: template === 'modern' ? 'left' : 'center', spaceAfter: 200 }),
  ];
  if (profile.summary) body.push(heading('Summary'), p(profile.summary, { size: 22, spaceAfter: 160 }));
  if (profile.skills?.length) body.push(heading('Skills'), p(profile.skills.join(', '), { size: 22, spaceAfter: 160 }));
  if (profile.experience?.length) {
    body.push(heading('Experience'));
    for (const e of profile.experience) {
      if (e.heading) body.push(p(e.heading, { bold: true, size: 23 }));
      if (e.subheading) body.push(p(e.subheading, { size: 21 }));
      for (const b of e.bullets || []) body.push(p(`• ${b}`, { size: 22 }));
    }
  }
  if (profile.projects?.length) body.push(heading('Projects'), ...profile.projects.map(x => p(`• ${x}`, { size: 22 })));
  if (profile.education?.length) body.push(heading('Education'), ...profile.education.map(x => p(x, { size: 22 })));
  if (profile.certifications?.length) body.push(heading('Certifications'), ...profile.certifications.map(x => p(x, { size: 22 })));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`;
}

export const DOCX_CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
export const DOCX_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

export function validateUpload(name, size) {
  const ext = norm(name).split('.').pop();
  if (!['pdf', 'docx', 'txt'].includes(ext)) return { ok: false, error: 'Please upload a PDF, DOCX, or TXT resume.' };
  if (size > 10 * 1024 * 1024) return { ok: false, error: 'File is over the 10 MB limit.' };
  if (!size) return { ok: false, error: 'That file is empty.' };
  return { ok: true, ext };
}
