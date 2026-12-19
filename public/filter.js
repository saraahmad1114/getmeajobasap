export function filterJobs(jobs, f, now = Date.now()) {
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const since = f.days ? new Date(now - f.days * 864e5).toISOString().slice(0, 10) : null;
  return jobs.filter(j => {
    const text = `${j.title} ${j.company}`.toLowerCase();
    return words.every(w => text.includes(w))
      && (!f.category || j.category === f.category)
      && (!f.region || j.regions.includes(f.region))
      && (!f.remote || j.remote)
      // Minimum pay only compares US dollars; other currencies are not converted.
      && (!f.salary || (j.salary?.currency === 'USD' && j.salary.max >= Number(f.salary)))
      && (!since || (j.posted && j.posted >= since))
      && (!f.saved || f.saved.has(j.id));
  });
}
