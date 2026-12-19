# getmeajobasap.com

Settings (domain, AdSense publisher ID, contact email) are in `site.json`.

A free job search over employers' own public hiring feeds. No accounts or payments; ads are optional. Node 18+, no dependencies.

    npm run fetch   # refresh public/jobs.json
    npm start       # http://localhost:3000
    npm test

Add employers in `companies.json`. To host it, upload `public/` to any static host and re-run the fetch on a schedule.
