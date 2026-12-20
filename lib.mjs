// Turns each hiring system's public feed into one job shape.

const CATEGORIES = [
  ['Healthcare', /nurs|clinic|medical|physician|therap|pharm|patient|dental|health ?care/i],
  ['Data', /\bdata\b|analyst|analytics|machine learning|\bml\b|scientist/i],
  ['Design', /design|\bux\b|\bui\b|creative/i],
  ['Product', /product (manager|owner|lead|director)|program manager|project manager/i],
  ['Engineering', /engineer|developer|\bsre\b|devops|architect|software|security/i],
  ['Sales', /sales|account (executive|manager)|business development|\b[sb]dr\b|solutions/i],
  ['Marketing', /market|content|\bseo\b|brand|communications|growth/i],
  ['Support', /support|customer (success|service|experience)/i],
  ['Finance & Legal', /financ|account|legal|counsel|compliance|tax|payroll/i],
  ['People', /recruit|talent|\bhr\b|people/i],
  ['Operations', /operations|\bops\b|administrat|coordinator|assistant/i],
];
export const category = title => CATEGORIES.find(([, re]) => re.test(title))?.[0] ?? 'Other';

const REGIONS = [
  ['United States', /united states|\busa?\b|\bU\.S\.|new york|san francisco|seattle|austin|boston|chicago|denver|los angeles|atlanta|, (A[LKZR]|C[AOT]|DE|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY]|DC)\b/i],
  ['Canada', /canada|toronto|vancouver|montreal|ottawa/i],
  ['Europe', /europe|emea|united kingdom|\buk\b|london|ireland|dublin|germany|berlin|munich|france|paris|spain|madrid|barcelona|netherlands|amsterdam|sweden|stockholm|poland|warsaw|portugal|lisbon|italy|milan|switzerland|zurich|denmark|romania|serbia|belgrade/i],
  ['Asia-Pacific', /asia|apac|india|bangalore|bengaluru|singapore|japan|tokyo|korea|seoul|china|australia|sydney|melbourne|new zealand|philippines|indonesia|hong kong/i],
  ['Latin America', /latam|latin america|brazil|s[aã]o paulo|mexico|argentina|colombia|chile|peru/i],
  ['Africa & Middle East', /africa|nigeria|kenya|egypt|israel|tel aviv|dubai|\buae\b|saudi|qatar/i],
];
export const regions = location => REGIONS.filter(([, re]) => re.test(location)).map(([name]) => name);

// Yearly amounts only, so hourly and monthly pay never compare against annual minimums.
function pay(min, max, currency, interval) {
  if (!min || !/year|annual/i.test(interval ?? '')) return null;
  return { min, max: max ?? min, currency: currency ?? 'USD' };
}

function job(company, id, title, url, location, posted, remote, salary) {
  location = location || 'Not stated';
  return {
    id, company, title: title.trim(), url, location,
    posted: posted ? new Date(posted).toISOString().slice(0, 10) : null,
    remote: Boolean(remote) || /remote/i.test(`${location} ${title}`),
    salary, category: category(title), regions: regions(location),
  };
}

export const SOURCES = {
  smartrecruiters: {
    url: (c, offset = 0) => `https://api.smartrecruiters.com/v1/companies/${c}/postings?limit=100&offset=${offset}`,
    // Offset of the next page, or null on the last one.
    next: data => data.content.length && data.offset + data.content.length < data.totalFound
      ? data.offset + data.content.length : null,
    parse: (c, data) => data.content.map(j =>
      job(j.company?.name ?? c, `sr-${j.id}`, j.name, `https://jobs.smartrecruiters.com/${c}/${j.id}`,
        j.location?.fullLocation?.replace(/(, )+/g, ', '), j.releasedDate, j.location?.remote, null)),
  },
  workable: {
    url: c => `https://apply.workable.com/api/v1/widget/accounts/${c}`,
    parse: (c, data) => data.jobs.map(j =>
      job(data.name ?? c, `wk-${j.shortcode}`, j.title, j.url,
        [j.city, j.state, j.country].filter(Boolean).join(', '), j.published_on, j.telecommuting, null)),
  },
  recruitee: {
    url: c => `https://${c}.recruitee.com/api/offers/`,
    parse: (c, data) => data.offers.map(j =>
      job(j.company_name ?? c, `rc-${j.id}`, j.title, j.careers_url, j.location, j.published_at?.replace(' UTC', 'Z').replace(' ', 'T'),
        j.remote, null)),
  },
  greenhouse: {
    url: c => `https://boards-api.greenhouse.io/v1/boards/${c}/jobs`,
    parse: (c, data) => data.jobs.map(j =>
      job(c, `gh-${j.id}`, j.title, j.absolute_url, j.location?.name, j.first_published ?? j.updated_at, false, null)),
  },
  lever: {
    url: c => `https://api.lever.co/v0/postings/${c}?mode=json`,
    parse: (c, data) => data.map(j => {
      const s = j.salaryRange;
      return job(c, `lv-${j.id}`, j.text, j.hostedUrl, j.categories?.location, j.createdAt,
        j.workplaceType === 'remote', s ? pay(s.min, s.max, s.currency, s.interval) : null);
    }),
  },
  ashby: {
    url: c => `https://api.ashbyhq.com/posting-api/job-board/${c}?includeCompensation=true`,
    parse: (c, data) => data.jobs.filter(j => j.isListed !== false).map(j => {
      const s = j.compensation?.summaryComponents?.find(x => x.compensationType === 'Salary');
      return job(c, `ab-${j.id}`, j.title, j.jobUrl, j.location, j.publishedAt, j.isRemote,
        s ? pay(s.minValue, s.maxValue, s.currencyCode, s.interval) : null);
    }),
  },
};
