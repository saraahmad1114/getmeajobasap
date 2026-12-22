// Writes the pages search engines can read without running JavaScript, plus sitemap, robots and ad files.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const adTag = id => /^ca-pub-\d+$/.test(id)
  ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${id}" crossorigin="anonymous"></script>`
  : '';

export function collections(jobs) {
  const group = (label, key, param, phrase) => [...new Set(jobs.flatMap(key))].filter(v => v !== 'Other').sort()
    .map(v => ({ slug: `${label}-${slug(v)}`, title: phrase(v), query: `${param}=${encodeURIComponent(v)}`,
      jobs: jobs.filter(j => key(j).includes(v)) }));
  const cats = group('category', j => [j.category], 'category', v => `${v} jobs`);
  const regs = group('region', j => j.regions, 'region', v => `Jobs in ${v}`);
  const remote = jobs.filter(j => j.remote);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const combos = [
    ...cats.map(c => ({ slug: `remote-${c.slug.replace('category-', '')}`, title: `Remote ${c.title.toLowerCase()}`,
      query: `remote=on&${c.query}`, jobs: c.jobs.filter(j => j.remote) })),
    ...cats.flatMap(c => regs.map(r => ({ slug: `${c.slug}-${r.slug.replace('region-', '')}`,
      title: `${c.title} in ${r.title.replace('Jobs in ', '')}`, query: `${c.query}&${r.query}`,
      jobs: c.jobs.filter(j => r.jobs.includes(j)) }))),
    ...regs.map(r => ({ slug: `remote-${r.slug}`, title: `Remote jobs in ${r.title.replace('Jobs in ', '')}`,
      query: `remote=on&${r.query}`, jobs: r.jobs.filter(j => j.remote) })),
    ...[100000, 150000, 200000].map(n => ({ slug: `salary-${n / 1000}k`, title: `Jobs paying $${n / 1000}k+`,
      query: `salary=${n}`, jobs: jobs.filter(j => j.salary?.max >= n) })),
    { slug: 'new-this-week', title: 'New jobs this week', query: 'days=7',
      jobs: jobs.filter(j => j.posted >= weekAgo) },
  ].filter(c => c.jobs.length >= 20);
  return [
    { slug: 'remote', title: 'Remote jobs', query: 'remote=on', jobs: remote },
    ...cats, ...regs, ...combos,
  ].filter(c => c.jobs.length);
}

export function companies(jobs) {
  const by = new Map();
  for (const j of jobs) {
    const key = j.company.toLowerCase();
    if (!by.has(key)) by.set(key, { name: j.company, jobs: [] });
    by.get(key).jobs.push(j);
  }
  const used = new Set();
  return [...by.values()].filter(c => c.jobs.length >= 3).map(c => {
    let s = slug(c.name) || 'company';
    for (let i = 2; used.has(s); i++) s = `${slug(c.name)}-${i}`;
    used.add(s);
    return { ...c, slug: s };
  }).sort((a, b) => b.jobs.length - a.jobs.length);
}

function layout(site, { title, description, path, body, schema = '' }) {
  const depth = path.split('/').filter(Boolean).length - (path.endsWith('/') ? 0 : 1);
  const up = '../'.repeat(Math.max(depth, 0)) || './';
  const url = site.url + path;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | ${esc(site.name)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)} | ${esc(site.name)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(site.url)}/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}style.css">
${schema}${adTag(site.adsensePublisherId)}
</head>
<body>
<header><a class="brand" href="${up}">${esc(site.name)}</a></header>
<main>
${body}
</main>
<footer><p><a href="${up}about/">About</a> · <a href="${up}privacy.html">Privacy policy</a> · Free job search — apply on the employer&#39;s own page.</p></footer>
</body>
</html>
`;
}

const crumbs = (site, trail) => `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site.url + path })),
})}</script>\n`;

const jobRows = (list, up) => list.map(j => `<li><div><h2>${esc(j.title)}</h2><p>${
  esc([j.location, j.posted && `Posted ${j.posted}`, j.salary && `$${Math.round(j.salary.min / 1000)}k–$${Math.round(j.salary.max / 1000)}k`].filter(Boolean).join(' · '))
}</p><p><a href="${up}companies/${slug(j.company)}/">${esc(j.company)}</a> jobs</p></div><a class="apply" href="${esc(j.url)}" rel="nofollow noopener" target="_blank" aria-label="Apply for ${esc(j.title)} at ${esc(j.company)}">Apply</a></li>`).join('\n');

function collectionPage(site, c, all, updated) {
  const nCompanies = new Set(c.jobs.map(j => j.company)).size;
  const summary = `${c.jobs.length.toLocaleString('en-US')} open roles at ${nCompanies} companies, updated ${updated}.`;
  const top = [...new Map(c.jobs.map(j => [j.company, 0])).keys()].slice(0, 5);
  const rows = jobRows(c.jobs.slice(0, 100), '../../');
  return layout(site, {
    title: c.title, description: `${c.title}: ${summary} Free to apply, straight on the employer's own page — no account, no paywall.`,
    path: `/jobs/${c.slug}/`,
    schema: crumbs(site, [['Home', '/'], [c.title, `/jobs/${c.slug}/`]]),
    body: `<nav aria-label="Breadcrumb"><a href="../../">Home</a> › ${esc(c.title)}</nav>
<h1>${esc(c.title)}</h1>
<p>${esc(summary)} The newest ${Math.min(100, c.jobs.length)} are listed here${top.length ? `, including roles at ${esc(top.join(', '))}` : ''}. <a href="../../?${esc(c.query)}">Search and filter all of them</a>.</p>
<p class="trust"><strong>Apply at the source.</strong> Apply takes you straight to the employer&#39;s official application page, on its own site or the hiring system it uses. We never ask you to pay or to send us your details. Real employers don&#39;t charge you to apply, so stop if anyone asks for money.</p>
<ul class="results">
${rows}
</ul>
<nav aria-label="More job lists">${all.filter(o => o !== c && !o.slug.includes('-category-') && o.jobs.length >= 100).slice(0, 40).map(o => `<a href="../${o.slug}/">${esc(o.title)}</a>`).join(' ')}</nav>`,
  });
}

const privacy = site => layout(site, {
  title: 'Privacy policy', description: `How ${site.name} handles data, cookies and advertising.`, path: '/privacy.html',
  body: `<h1>Privacy policy</h1>
<p>You can use ${esc(site.name)} without an account. Jobs you save are stored in your own browser and are not sent to us. Our hosting provider may log technical details such as your IP address.</p>
<h2>Advertising</h2>
<p>We may show ads from Google. Third-party vendors, including Google, use cookies to serve ads based on your earlier visits to this and other websites. Google's advertising cookies let it and its partners do this. You can turn off personalised ads in <a href="https://adssettings.google.com">Google Ads Settings</a>, and read <a href="https://policies.google.com/technologies/partner-sites">how Google uses data from sites like this one</a>.</p>
<h2>Listings</h2>
<p>Listings come from employers' public hiring feeds. Applications happen on the employer's site under the employer's own privacy policy.</p>
${site.contactEmail ? `<h2>Contact</h2>\n<p><a href="mailto:${esc(site.contactEmail)}">${esc(site.contactEmail)}</a></p>` : ''}`,
});

function companyPage(site, c, updated) {
  const cats = [...new Set(c.jobs.map(j => j.category))].filter(x => x !== 'Other');
  const places = [...new Set(c.jobs.map(j => j.location))].slice(0, 5);
  const remote = c.jobs.filter(j => j.remote).length;
  return layout(site, {
    title: `${c.name} jobs`, path: `/companies/${c.slug}/`,
    description: `${c.jobs.length} open jobs at ${c.name}${remote ? `, ${remote} remote` : ''}, updated ${updated}. Apply free on ${c.name}'s own application page.`,
    schema: crumbs(site, [['Home', '/'], [`${c.name} jobs`, `/companies/${c.slug}/`]]),
    body: `<nav aria-label="Breadcrumb"><a href="../../">Home</a> › ${esc(c.name)} jobs</nav>
<h1>${esc(c.name)} jobs</h1>
<p>${c.jobs.length.toLocaleString('en-US')} open roles at ${esc(c.name)}, updated ${updated}${remote ? ` — ${remote} of them remote` : ''}${cats.length ? `. Hiring in ${esc(cats.join(', '))}` : ''}${places.length ? `, including ${esc(places.join('; '))}` : ''}. <a href="../../?q=${encodeURIComponent(c.name)}">Search and filter ${esc(c.name)} jobs</a>.</p>
<p class="trust"><strong>Apply at the source.</strong> Apply takes you straight to the employer&#39;s official application page. We never ask you to pay or to send us your details.</p>
<ul class="results">
${jobRows(c.jobs.slice(0, 200), '../../')}
</ul>`,
  });
}

const about = site => layout(site, {
  title: 'About — free job search, apply direct', path: '/about/',
  description: `How ${site.name} works: free job listings from company career pages, applying straight on the employer's own page. No account, no paywall.`,
  schema: crumbs(site, [['Home', '/'], ['About', '/about/']]),
  body: `<h1>About ${esc(site.name)}</h1>
<p>${esc(site.name)} is a completely free job search. Listings come from employers' public hiring feeds — the same jobs on their own career pages — and every Apply button takes you straight to the employer's official application page.</p>
<h2>Why apply direct?</h2>
<p>Applying on the employer's own page means your application goes into their real hiring system, not a third-party pile. There is no account to create, no premium tier, and no fee — real employers don't charge you to apply, so stop if anyone asks for money.</p>
<h2>How listings are updated</h2>
<p>Listings are refreshed daily from company career pages. Pay and region are read from each listing and may be missing or approximate, so confirm details with the employer.</p>
<p><a href="../">Browse jobs</a> · <a href="../jobs/remote/">Remote jobs</a> · <a href="../jobs/new-this-week/">New jobs this week</a></p>`,
});

const notFound = site => layout(site, {
  title: 'Page not found', path: '/404.html',
  description: 'That page is gone — the job may have closed. Browse current free listings instead.',
  body: `<h1>That job may have closed</h1>
<p>This page doesn't exist anymore. Listings refresh daily, so the role was probably filled or removed.</p>
<p><a href="./">Browse all jobs</a> · <a href="jobs/remote/">Remote jobs</a> · <a href="jobs/new-this-week/">New jobs this week</a></p>`,
});

export async function buildPages(jobs, updated, root = new URL('.', import.meta.url)) {
  const site = JSON.parse(await readFile(new URL('site.json', root)));
  const out = new URL('public/', root);
  const all = collections(jobs);
  const firms = companies(jobs);
  await rm(new URL('jobs/', out), { recursive: true, force: true });
  await rm(new URL('companies/', out), { recursive: true, force: true });
  for (const c of all) {
    await mkdir(new URL(`jobs/${c.slug}/`, out), { recursive: true });
    await writeFile(new URL(`jobs/${c.slug}/index.html`, out), collectionPage(site, c, all, updated));
  }
  for (const c of firms) {
    await mkdir(new URL(`companies/${c.slug}/`, out), { recursive: true });
    await writeFile(new URL(`companies/${c.slug}/index.html`, out), companyPage(site, c, updated));
  }
  await mkdir(new URL('about/', out), { recursive: true });
  await writeFile(new URL('about/index.html', out), about(site));
  await writeFile(new URL('404.html', out), notFound(site));
  await writeFile(new URL('privacy.html', out), privacy(site));
  const paths = ['/', '/about/', '/resume-doctor/',   '/job-matcher/',...all.map(c => `/jobs/${c.slug}/`), ...firms.map(c => `/companies/${c.slug}/`)];
  await writeFile(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(p => `<url><loc>${esc(site.url + p)}</loc><lastmod>${updated}</lastmod></url>`).join('\n')}
</urlset>
`);
  await writeFile(new URL('robots.txt', out),
    `User-agent: *\nAllow: /\nDisallow: /*?saved=\nDisallow: /*?q=\nSitemap: ${site.url}/sitemap.xml\n`);

  // Keep the home page's generated parts between their markers.
  const home = new URL('index.html', out);
  const between = (html, name, content) =>
    html.replace(new RegExp(`(<!--${name}-->)[\\s\\S]*?(<!--/${name}-->)`), (_, a, b) => a + content + b);
  let html = await readFile(home, 'utf8');
  html = between(html, 'ads', adTag(site.adsensePublisherId));
  html = between(html, 'lists', all.map(c => `<a href="jobs/${c.slug}/">${esc(c.title)}</a>`).join(' '));
  await writeFile(home, html);

  const id = site.adsensePublisherId;
  if (adTag(id)) await writeFile(new URL('ads.txt', out), `google.com, ${id.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`);
  else await rm(new URL('ads.txt', out), { force: true });
  return paths.length;
}
