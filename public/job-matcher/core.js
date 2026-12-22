// ASAP AI Job Matcher core: transparent, rule-based, runs entirely in the browser.
// Job feeds on this site carry title/company/location/date/salary only (no full
// descriptions), so scores are estimates from those fields — never a guarantee,
// never an ATS score, and never used to reject anyone.

export const SKILLS = [
  // Engineering
  'JavaScript','TypeScript','React','React Native','Angular','Vue','Node.js','Python','Java','Spring Boot',
  'C++','C#','.NET','Go','Rust','Ruby','Rails','PHP','Swift','Kotlin','iOS','Android','SQL','PostgreSQL',
  'MySQL','MongoDB','Redis','GraphQL','REST','AWS','Azure','GCP','Docker','Kubernetes','Terraform','CI/CD',
  'Git','Linux','Machine Learning','AI','LLM','RAG','Data Analysis','Excel','Tableau','Power BI','Salesforce',
  'HubSpot','SEO','Content Marketing','Social Media','Copywriting','Figma','UX','UI','Product Management',
  'Project Management','Agile','Scrum','Customer Support','Customer Success','Sales','Account Management',
  'Business Development','Recruiting','HR','Accounting','Finance','Bookkeeping','Payroll','Legal','Compliance',
  'Nursing','Healthcare','Clinical','Pharmacy','Medical','Dental','Therapy','Operations','Logistics',
  'Supply Chain','Warehouse','Driving','Forklift','Teaching','Training','Writing','Editing','Communication',
  'Leadership','Team Management','Budgeting','Forecasting','CRM','Zendesk','Jira','Confluence','Slack',
  'Microsoft Office','Google Workspace','Data Entry','Scheduling','Inventory','Quality Assurance','Testing',
  'Security','Networking','Help Desk','Technical Support','DevOps','SRE','Architecture','Microservices',
  'HTML','CSS','WordPress','Shopify','Email Marketing','Paid Ads','Analytics','A/B Testing','Roadmapping',
  'Stakeholder Management','Onboarding','Benefits','Compensation','Tax','Audit','Risk','Underwriting',
];
const ALIASES = {
  'Node.js': ['node.js','nodejs','node'], 'React Native': ['react native'], 'Spring Boot': ['spring boot','spring'],
  'Machine Learning': ['machine learning','ml engineer'], 'AI': ['artificial intelligence','ai engineer','applied ai','generative ai','genai'],
  'LLM': ['llm','large language model'], 'RAG': ['rag','retrieval-augmented','retrieval augmented'],
  'CI/CD': ['ci/cd','continuous integration'], 'UX': ['ux','user experience'], 'UI': ['ui design','user interface'],
  'SEO': ['seo','search engine optimization'], 'HR': ['human resources',' hr '], 'SRE': ['sre','site reliability'],
  'REST': ['rest api','restful'], 'GCP': ['gcp','google cloud'], 'C#': ['c#','csharp'], '.NET': ['.net','dotnet'],
  'C++': ['c++'], 'Go': ['golang',' go '], 'Rails': ['rails','ruby on rails'],
};
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function has(text, skill) {
  const terms = ALIASES[skill] ?? [skill.toLowerCase()];
  return terms.some(t => new RegExp(`(^|[^a-z0-9+#.])${esc(t.trim())}([^a-z0-9+#]|$)`, 'i').test(text));
}
export const findSkills = text => SKILLS.filter(s => has(` ${String(text ?? '').toLowerCase()} `, s));

const TITLES = ['Software Engineer','Frontend Engineer','Backend Engineer','Full Stack Engineer','Mobile Engineer',
  'Data Analyst','Data Scientist','Data Engineer','Product Manager','Project Manager','Program Manager',
  'Designer','Product Designer','UX Designer','Marketing Manager','Content Writer','Sales Representative',
  'Account Executive','Account Manager','Customer Success Manager','Customer Support Specialist','Recruiter',
  'HR Manager','Operations Manager','Office Manager','Administrative Assistant','Accountant','Financial Analyst',
  'Nurse','Registered Nurse','Medical Assistant','Teacher','Warehouse Associate','Driver','DevOps Engineer',
  'Security Engineer','QA Engineer','AI Engineer','Machine Learning Engineer','Solutions Engineer','Support Engineer',
  'Business Analyst','Executive Assistant','Coordinator','Specialist','Consultant','Manager','Director','Engineer','Developer','Analyst'];
const CATEGORY_HINTS = [
  ['Engineering', /engineer|developer|software|devops|sre|architect|security|qa|mobile|frontend|backend|full.?stack/i],
  ['Data', /\bdata\b|analyst|analytics|machine learning|scientist/i],
  ['Design', /design|ux|ui|creative/i],
  ['Product', /product manager|product owner|program manager|project manager/i],
  ['Healthcare', /nurs|clinic|medical|physician|therap|pharm|patient|dental|health/i],
  ['Sales', /sales|account executive|business development/i],
  ['Marketing', /marketing|content|seo|brand|communications|growth/i],
  ['Support', /customer support|customer success|customer service|help desk|support specialist/i],
  ['Finance & Legal', /accountant|accounting|finance|legal|compliance|tax|payroll|bookkeep/i],
  ['People', /recruit|talent|human resources|\bhr\b|people operations/i],
  ['Operations', /operations|logistics|warehouse|supply chain|administrative|coordinator|assistant/i],
];

export function extractProfile(text) {
  const raw = String(text ?? '');
  const lower = ` ${raw.toLowerCase()} `;
  const skills = findSkills(raw);
  const titles = TITLES.filter(t => lower.includes(t.toLowerCase())).slice(0, 6);
  const yearMatches = [...raw.matchAll(/(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)].map(m => Number(m[1]));
  const ranges = [...raw.matchAll(/\b(19|20)(\d{2})\s*[-–—]\s*(?:(19|20)(\d{2})|present|current)\b/gi)]
    .map(m => (m[3] ? Number(m[3] + m[4]) : new Date().getFullYear()) - Number(m[1] + m[2]));
  const years = Math.max(0, ...yearMatches, ...ranges, 0) || null;
  const education = /ph\.?d|doctorate/i.test(raw) ? 'Doctorate'
    : /master'?s|mba|m\.s\.|m\.a\./i.test(raw) ? "Master's"
    : /bachelor'?s|b\.s\.|b\.a\.|undergraduate/i.test(raw) ? "Bachelor's"
    : /associate/i.test(raw) ? 'Associate' : /high school|ged/i.test(raw) ? 'High school' : null;
  const categories = CATEGORY_HINTS.filter(([, re]) => re.test(raw)).map(([c]) => c);
  return { skills, titles, years, education, categories };
}

export const categoryFor = score => score >= 90 ? 'Excellent Match' : score >= 75 ? 'Good Match' : 'Potential Match';

const STOP = new Set(['the','and','for','with','senior','sr','junior','jr','lead','staff','principal','manager','director','specialist','associate','i','ii','iii','iv','of','in','to','a','an','remote']);
const tokens = s => [...new Set(String(s ?? '').toLowerCase().replace(/[^a-z0-9+# ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)))];
const seniority = title => /principal|staff|director|vp|head/i.test(title) ? 8
  : /senior|sr\.?|lead|manager/i.test(title) ? 5
  : /junior|jr\.?|entry|associate|intern/i.test(title) ? 0 : 2;

// Fast title-skill lookup (scoring 70k listings must stay snappy in-browser).
const SKILL_BY_PHRASE = new Map();
for (const s of SKILLS) for (const t of (ALIASES[s] ?? [s.toLowerCase()])) SKILL_BY_PHRASE.set(t.trim(), s);
function titleSkills(title) {
  const words = String(title).toLowerCase().replace(/[^a-z0-9+#./ ]/g, ' ').split(/\s+/).filter(Boolean);
  const found = new Set();
  for (let i = 0; i < words.length; i++) {
    for (const phrase of [words[i], words.slice(i, i + 2).join(' '), words.slice(i, i + 3).join(' ')]) {
      const s = SKILL_BY_PHRASE.get(phrase);
      if (s) found.add(s);
    }
  }
  return [...found];
}

export function scoreJob(profile, job, prefs = {}) {
  const title = job.title ?? '';
  const jobSkills = titleSkills(title);
  const matchedSkills = jobSkills.filter(s => profile.skills.includes(s));
  const missingSkills = jobSkills.filter(s => !profile.skills.includes(s));
  const profileTokens = new Set([...profile.titles.flatMap(tokens), ...profile.skills.flatMap(tokens)]);
  const jobTokens = tokens(title);
  const titleHits = jobTokens.filter(t => profileTokens.has(t));

  // Role fit (40): title-word overlap + category alignment.
  let role = jobTokens.length ? 30 * (titleHits.length / jobTokens.length) : 0;
  if (job.category && profile.categories.includes(job.category)) role += 10;
  // Skills named in the listing title (30). No skills in title = neutral, not zero.
  const skillsScore = jobSkills.length ? 30 * (matchedSkills.length / jobSkills.length) : 15;
  // Seniority fit (10).
  const need = seniority(title);
  const seniorityScore = profile.years == null ? 5 : profile.years >= need ? 10 : Math.max(0, 10 - 3 * (need - profile.years));
  // Preferences (20): remote, location text, minimum salary. Unset = neutral.
  let pref = 0, prefParts = 0;
  const prefNotes = [], prefGaps = [];
  if (prefs.remoteOnly) { prefParts++; if (job.remote) { pref += 1; prefNotes.push('Remote, as you asked'); } else prefGaps.push('Not listed as remote'); }
  if (prefs.location) {
    prefParts++;
    const loc = `${job.location ?? ''} ${(job.regions ?? []).join(' ')}`.toLowerCase();
    if (job.remote || loc.includes(prefs.location.toLowerCase())) { pref += 1; prefNotes.push(`Location fits: ${job.location}`); }
    else prefGaps.push(`Location is ${job.location}, not ${prefs.location}`);
  }
  if (prefs.minSalary) {
    prefParts++;
    if (job.salary?.max >= prefs.minSalary) { pref += 1; prefNotes.push('Pay range meets your minimum'); }
    else if (job.salary) prefGaps.push('Listed pay is below your minimum');
    else prefGaps.push('Pay not listed — confirm with employer');
  }
  const prefScore = prefParts ? 20 * (pref / prefParts) : 12;

  const score = Math.max(5, Math.min(98, Math.round(role + skillsScore + seniorityScore + prefScore)));
  const why = [];
  if (matchedSkills.length) why.push(`Your resume shows ${matchedSkills.join(', ')}, named in this listing`);
  if (titleHits.length) why.push(`Title overlap: ${titleHits.join(', ')}`);
  if (job.category && profile.categories.includes(job.category)) why.push(`${job.category} background matches this ${job.category} role`);
  if (profile.years != null && profile.years >= need && need > 0) why.push(`${profile.years}+ years fits the seniority in the title`);
  why.push(...prefNotes);
  if (!why.length) why.push('Broad background overlap — review the listing to judge fit');
  const missing = [...missingSkills.map(s => `${s} is in the title but not on your resume`), ...prefGaps];
  if (profile.years != null && profile.years < need) missing.push(`Title suggests ~${need}+ years; your resume shows ${profile.years}`);
  return {
    job, score, category: categoryFor(score), why, missing,
    emphasize: matchedSkills.length ? matchedSkills : profile.skills.slice(0, 5),
    // Only ever true when the feed itself verifies it — current feeds do not.
    hiringImmediately: job.hiringImmediately === true,
    breakdown: { role: Math.round(role), skills: Math.round(skillsScore), seniority: Math.round(seniorityScore), preferences: Math.round(prefScore) },
  };
}

export function matchJobs(profile, jobs, prefs = {}, limit = 50) {
  return jobs.map(j => scoreJob(profile, j, prefs))
    .sort((a, b) => b.score - a.score || String(b.job.posted ?? '').localeCompare(String(a.job.posted ?? '')))
    .slice(0, limit);
}

export const STORAGE_KEY = 'jobMatcherProfile';
export function saveProfile(storage, profile, prefs) {
  storage.setItem(STORAGE_KEY, JSON.stringify({ profile, prefs, savedAt: new Date().toISOString() }));
}
export function loadProfile(storage) {
  try { return JSON.parse(storage.getItem(STORAGE_KEY)); } catch { return null; }
}
export function deleteMyData(storage) {
  storage.removeItem(STORAGE_KEY);
  return storage.getItem(STORAGE_KEY) == null;
}
