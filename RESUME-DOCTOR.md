# AI Resume Doctor — architecture

## Reality of this codebase (inspected 2026-12-21)
getmeajobasap.com is a static GitHub Pages site: Node fetch pipeline
(`fetch-jobs.mjs`, `lib.mjs`), static page generation (`pages.mjs`), plain
HTML/CSS/JS in `public/`, daily GitHub Actions deploy. There is **no backend,
no auth, no database**, and the budget is $0.

## Honest architecture decision
Resume Doctor is therefore **100% client-side** at `/resume-doctor/`:
- `public/resume-doctor/index.html` — landing + 7-step app UI
- `public/resume-doctor/core.js` — pure, dependency-free logic (ES module,
  imported by the browser app and by Node tests)
- `public/resume-doctor/app.js` — extraction, UI state, storage, export
- `public/resume-doctor/style.css` — extends the site palette
- `test/resume-doctor.test.mjs` — node:test coverage

"AI" here is transparent, rule-based smart analysis — labeled as such in the
UI. It never claims to be an ATS score, never invents metrics/skills/titles,
and every rewrite needs user approval. A hosted LLM would require a backend
proxy (API keys must never ship to the frontend), auth, rate limiting, and a
budget; the core module boundaries (parse / analyze / match / rewrite /
truth-check) are where a provider could later be swapped in behind such a
proxy, configured by server-side environment variables.

## Privacy & security
- Resumes never leave the browser. PDF extraction uses pdf.js and DOCX uses
  mammoth, loaded from CDN; file content is treated as untrusted text only
  (never executed, instructions inside documents are ignored).
- Uploads validated by extension and 10 MB size cap.
- Saved versions live in `localStorage` on the user's device only, capped at
  20, with per-version delete and delete-all. No accounts means no cross-user
  data isolation problem — and no cross-device sync (a stated limitation).
- All user text is HTML/XML-escaped before rendering/export.

## Features
Upload (PDF/DOCX/TXT/paste/sample) → editable parsed profile → diagnostic
analysis with published methodology → job-description matching
(demonstrated / potentially demonstrated / not evidenced / clarify) →
accept/reject/edit/regenerate rewrites with metric prompts instead of invented
numbers → truth checker (new metrics, skills, dates, inflated titles,
certifications, leftover placeholders; export gated until fixed/confirmed/
acknowledged) → Classic/Modern ATS-friendly previews → print-to-PDF
(selectable text) and real .docx (OOXML zip built in-browser) → named
versions in localStorage.

## Limitations
- Heuristic parsing: unusual resume layouts may need edits in Review (by design).
- Skill dictionary is finite; matching explains itself and never auto-adds skills.
- PDF export uses the browser print dialog ("Save as PDF").
- No accounts/sync until/unless a backend exists.
