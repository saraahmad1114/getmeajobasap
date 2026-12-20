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
  return [
    { slug: 'remote', title: 'Remote jobs', query: 'remote=on', jobs: jobs.filter(j => j.remote) },
    ...group('category', j => [j.category], 'category', v => `${v} jobs`),
    ...group('region', j => j.regions, 'region', v => `Jobs in ${v}`),
  ].filter(c => c.jobs.length);
}

function layout(site, { title, description, path, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | ${esc(site.name)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(site.url + path)}">
<link rel="stylesheet" href="${path.endsWith('/') ? '../../' : ''}style.css">
${adTag(site.adsensePublisherId)}
</head>
<body>
<header><a class="brand" href="${path.endsWith('/') ? '../../' : './'}">${esc(site.name)}</a></header>
<main>
${body}
</main>
</body>
</html>
`;
}

function collectionPage(site, c, all, updated) {
  const companies = new Set(c.jobs.map(j => j.company)).size;
  const summary = `${c.jobs.length.toLocaleString('en-US')} open roles at ${companies} companies, updated ${updated}.`;
  const rows = c.jobs.slice(0, 100).map(j => `<li><div><h2>${esc(j.title)}</h2><p>${
    esc([j.company, j.location, j.posted && `Posted ${j.posted}`].filter(Boolean).join(' · '))
  }</p></div><a class="apply" href="${esc(j.url)}" rel="nofollow noopener" target="_blank">Apply</a></li>`).join('\n');
  return layout(site, {
    title: c.title, description: `${c.title}: ${summary} Apply on the employer's own page.`, path: `/jobs/${c.slug}/`,
    body: `<h1>${esc(c.title)}</h1>
<p>${esc(summary)} The newest ${Math.min(100, c.jobs.length)} are listed here. <a href="../../?${esc(c.query)}">Search and filter all of them</a>.</p>
<p class="trust"><strong>Apply at the source.</strong> Apply takes you straight to the employer&#39;s official application page, on its own site or the hiring system it uses. We never ask you to pay or to send us your details. Real employers don&#39;t charge you to apply, so stop if anyone asks for money.</p>
<ul class="results">
${rows}
</ul>
<nav aria-label="More job lists">${all.filter(o => o !== c).map(o => `<a href="../${o.slug}/">${esc(o.title)}</a>`).join(' ')}</nav>`,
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

export async function buildPages(jobs, updated, root = new URL('.', import.meta.url)) {
  const site = JSON.parse(await readFile(new URL('site.json', root)));
  const out = new URL('public/', root);
  const all = collections(jobs);
  await rm(new URL('jobs/', out), { recursive: true, force: true });
  for (const c of all) {
    await mkdir(new URL(`jobs/${c.slug}/`, out), { recursive: true });
    await writeFile(new URL(`jobs/${c.slug}/index.html`, out), collectionPage(site, c, all, updated));
  }
  await writeFile(new URL('privacy.html', out), privacy(site));
  const paths = ['/', ...all.map(c => `/jobs/${c.slug}/`), '/privacy.html'];
  await writeFile(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(p => `<url><loc>${esc(site.url + p)}</loc><lastmod>${updated}</lastmod></url>`).join('\n')}
</urlset>
`);
  await writeFile(new URL('robots.txt', out), `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`);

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
