# ASAP AI Job Matcher

Signature feature at `/job-matcher/`: upload PDF/DOCX/TXT or paste a resume,
get estimated match scores against the site's real current listings
(`public/jobs.json`, the same full pool the homepage searches; falls back to
`latest.json`), each with why-you-may-be-qualified, possible gaps, skills to
emphasize, employer, posted date, and an Apply Now link to the employer's
official application page.

## Honest design (zero budget, static GitHub Pages)

- 100% in-browser, rule-based and transparent — not a hosted LLM. The resume
  is never uploaded to a server. PDF/DOCX parsing reuses Resume Doctor's
  pdf.js/mammoth CDN approach, with paste fallback.
- Employer feeds here carry title/company/location/date/pay only, no full
  descriptions. Scores are estimates from those fields:
  role fit 40 + skills named in title 30 + seniority 10 + preferences 20.
  90–100 Excellent, 75–89 Good, below 75 Potential. Not a guarantee, not an
  ATS score, never used to reject anyone.
- "Hiring immediately" is shown only if a feed ever verifies it
  (`hiringImmediately === true`); current feeds don't, so it never displays.
- Nothing is stored by default. Optional checkbox saves only the extracted
  profile + preferences in localStorage; "Delete my data" clears it and the UI.
- Core searching/applying stays free.

## Files

- `public/job-matcher/index.html`, `app.js`, `core.js`, `style.css`
- `test/job-matcher.test.mjs` — 8 tests (parser, categories, scoring,
  missing skills, hiring-immediately gate, sorting, privacy delete)
- Homepage nav/hero messaging + sitemap entry in `pages.mjs`

## Not yet

Hosted-LLM semantic matching, full job-description ingestion, accounts/sync,
saved-match alerts. Those need a backend/budget; the in-browser core is the
free path.
