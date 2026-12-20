import { filterJobs } from './filter.js';

const PAGE = 25;
const form = document.querySelector('#filters');
const list = document.querySelector('#jobs');
const count = document.querySelector('#count');
const more = document.querySelector('#more');
const saved = new Set(JSON.parse(localStorage.getItem('saved') ?? '[]'));
let jobs = [], shown = PAGE;

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

const money = s => {
  const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: s.currency, notation: 'compact' });
  return s.min === s.max ? f.format(s.min) : `${f.format(s.min)} to ${f.format(s.max)}`;
};

function row(j) {
  const save = el('button', { type: 'button', className: 'save' });
  const paint = () => {
    save.textContent = saved.has(j.id) ? 'Saved' : 'Save';
    save.setAttribute('aria-pressed', saved.has(j.id));
  };
  save.onclick = () => {
    saved.delete(j.id) || saved.add(j.id);
    localStorage.setItem('saved', JSON.stringify([...saved]));
    paint();
  };
  paint();
  const facts = [j.company, j.location, j.remote && 'Remote', j.salary && money(j.salary),
    j.posted && `Posted ${j.posted}`].filter(Boolean);
  return el('li', {},
    el('div', {}, el('h2', {}, j.title), el('p', {}, facts.join(' · '))),
    save,
    el('a', { href: j.url, target: '_blank', rel: 'noopener noreferrer', className: 'apply' }, 'Apply'));
}

const values = () => {
  const f = Object.fromEntries(new FormData(form));
  return { ...f, days: Number(f.days) || 0, saved: f.saved ? saved : null };
};

// Dashboard tiles summarise the whole list, not the current search.
function summarise() {
  const n = x => x.toLocaleString('en-US');
  const set = (id, text) => { document.querySelector(id).textContent = text; };
  set('#s-total', n(jobs.length));
  set('#s-companies', `open roles at ${n(new Set(jobs.map(j => j.company)).size)} companies`);
  set('#s-week', n(filterJobs(jobs, { days: 7 }).length));
  set('#s-remote', `${Math.round(100 * jobs.filter(j => j.remote).length / (jobs.length || 1))}%`);
  const totals = {};
  for (const j of jobs) if (j.category !== 'Other') totals[j.category] = (totals[j.category] ?? 0) + 1;
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 6);
  document.querySelector('#cards').replaceChildren(...top.map(([name, total]) => el('li', {},
    el('a', { href: `?category=${encodeURIComponent(name)}` },
      el('strong', {}, name), el('span', {}, `${n(total)} roles`)))));
  document.querySelector('#stats').hidden = false;
}

function render() {
  const hits = filterJobs(jobs, values());
  count.textContent = hits.length ? `${hits.length.toLocaleString()} jobs` : 'No jobs match these filters.';
  list.replaceChildren(...hits.slice(0, shown).map(row));
  more.hidden = hits.length <= shown;
}

// The address bar holds the filters, so any search can be bookmarked or shared.
function fromUrl() {
  form.reset();
  for (const [k, v] of new URLSearchParams(location.search)) {
    const field = form.elements[k];
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = true; else field.value = v;
  }
  shown = PAGE;
  render();
}

form.addEventListener('input', () => {
  const q = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
  history.replaceState(null, '', q.size ? `?${q}` : location.pathname);
  shown = PAGE;
  render();
});
form.addEventListener('submit', e => e.preventDefault());
more.onclick = () => { shown += PAGE; render(); };
// Nav, tile and bar links change the filters in place, without reloading the listings.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="?"]');
  if (!a || !jobs.length || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  fromUrl();
  form.scrollIntoView();
});
addEventListener('popstate', fromUrl);

async function load(file) {
  const res = await fetch(file);
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();
  jobs = data.jobs;
  for (const [name, key] of [['category', 'category'], ['region', 'regions']]) {
    const options = [...new Set(jobs.flatMap(j => j[key]))].sort();
    const select = form.elements[name];
    select.replaceChildren(select.options[0], ...options.map(o => el('option', { value: o }, o)));
  }
  document.querySelector('#updated').textContent = `Listings updated ${data.updated.slice(0, 10)}.`;
}

try {
  // A small file of the newest jobs gets something on screen while the full list downloads.
  await load('latest.json');
  fromUrl();
  count.textContent = 'Showing the newest jobs while the full list loads…';
  await load('jobs.json');
  summarise();
  fromUrl();
} catch {
  if (jobs.length) count.textContent = 'Only the newest jobs could be loaded. Reload to try again.';
  else count.textContent = 'Could not load listings. Run "npm run fetch", then reload.';
}
