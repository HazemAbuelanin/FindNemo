# Find Nemo

A self-updating career database that runs on your own computer. Upload your CV, and Find Nemo finds companies and job openings that fit you, keeps tracking them, and helps you manage your applications.

It ships with a curated seed database of about 500 AI/ML and robotics companies and labs (in Egypt and worldwide). From there, your profile drives everything: which LinkedIn searches run, which job-board postings are kept, which local companies are discovered, and how every company and job is scored for you.

- **No account, no cloud.** Your CV is read inside your browser, and the file is never uploaded or stored. Your profile, tracker and saved jobs stay on your computer, in `data/` (git-ignored).
- **No dependencies.** You only need Node.js 18 or newer. There is nothing to `npm install`.

## Quick start

```bash
git clone https://github.com/HazemAbuelanin/FindNemo.git
cd FindNemo
node server.mjs
```

Open http://localhost:8787. The first page is **My profile**:

1. Drop in your CV (PDF, Word `.docx`, text, Markdown or [JSON Resume](https://jsonresume.org)), or paste its text. A LinkedIn profile saved as PDF works too.
2. Check what it found: the job titles you're after, skills, focus areas, years of experience and levels, and your country. Change anything, then **Save profile**.
3. The server starts searching for you right away. Results show up in every tab as they arrive.

On Linux you can install Find Nemo as a background service that starts at login:

```bash
./scripts/install.sh      # systemd user service + an app-menu entry
./scripts/uninstall.sh    # remove it (your data/ is kept)
```

On macOS and Windows, run `node server.mjs` in a terminal, or use any process manager.

You can also open `site/index.html` directly as a file, without the server. You then get the seed database, profile matching and in-browser search, but no scheduled scraping, auto-saving or archive.

## What follows your profile

| Where | What changes |
|---|---|
| Every tab | A **% match** on each company and job, with the reasons (title, skills, focus areas, level, place). |
| Companies | A **Home / Elsewhere** toggle for your country, a "Matches my profile" filter, and a "Best fit for my profile" sort. |
| Jobs | One-click LinkedIn searches for your titles, a "Matches me" filter, and job-site links pre-filled with your title and country. |
| Server: LinkedIn | Runs your searches twice a day: your titles in your country, plus remote roles worldwide. You can write your own list instead (`keywords @ location`, one per line). |
| Server: job boards | Keeps postings that are AI/robotics roles, that match your titles or skills, or that are engineering roles in your country. |
| Server: discovery | Adds companies that post relevant jobs (hiring signals), and notable tech companies in your country (Wikidata). |
| Server: auto-save | Saves matching jobs and new companies for good, including the posting text, so they stay readable after the employer takes them down. Sends a desktop notification on Linux and macOS. |
| Insights | Outreach targets ranked by fit, with your country first. |

When you save a profile with new titles, skills or a new country, the server re-runs the affected tasks immediately.

**Better CV reading (optional).** If you add a Gemini API key in Settings, you can tick "Also ask Gemini to read it" when you upload. This sends the CV text to Google, so it's off by default.

## What the server does automatically

| Task | Every | What it does |
|---|---|---|
| `yc` | 1 day | Adds active robotics, physical-AI and ML-infrastructure companies from the Y Combinator directory (yc-oss API). |
| `wikidata` | 7 days | Adds notable robotics, AI and semiconductor companies worldwide, plus tech companies in your country. |
| `probe` | 1 hour | Looks for public job boards (Greenhouse, Ashby, Lever, SmartRecruiters) for companies that don't have one yet. |
| `jobs_ats` | 6 hours | Pulls openings from every known job board and keeps the ones relevant to you. |
| `linkedin` | 12 hours | Runs your LinkedIn searches through the public guest endpoint (via the r.jina.ai reader). |
| `signal` | after `linkedin` | Adds companies that aren't in the database yet but post relevant jobs (recruiters are skipped). |
| `links` | 7 days | Checks websites and careers pages, and flags links that fail twice in a row. |
| `match` | after every scrape | Scores everything against your profile and auto-saves new matches. |
| `describe` | 1 hour | Saves the full text of saved jobs. |

When the server starts, it catches up on anything overdue. A failed task is retried after an hour. You can run a task from the status pill in the header, or with `node server.mjs --run <task>`.

**Job archive.** Every relevant posting the server sees is kept in `data/jobs_archive.json`. Postings that disappear are marked *Closed* with a date. Tick **Archive (all ever seen)** in Jobs to see them all.

**Backups.** Each day the server writes a compressed copy of your tracker, profile, saved matches and the archive to `data/backups/`, keeping the last 30 days. You can also export or import a JSON backup in Settings.

## Options (environment variables)

- `PORT` (default `8787`) and `HOST` (default `127.0.0.1`). Use `HOST=0.0.0.0` to open the app from your phone on the same network. Writes are still accepted only from the computer itself, unless you also set `ALLOW_LAN_WRITES=1`.
- `JINA_API_KEY`: an optional free key from jina.ai. It raises the reader's rate limit, which makes LinkedIn and enrichment about 8× faster.
- `GIT_SNAPSHOT=1`: commit the scraped data (`data/live.json`, `data/jobs_archive.json`) to your local clone once a day, as a history of how the database grows. It's off by default. Don't push those commits to a public fork, because the data reflects your own searches.

For the Linux service, set these with `systemctl --user edit find-nemo` and add a line such as `Environment=JINA_API_KEY=...`.

## Files

```
server.mjs        HTTP server + scheduler (API: /api/live, /api/status, /api/archive, /api/saved, POST /api/run/:task, GET|PUT /api/store)
scraper/          lib (http, reader, classifiers), jobs (job boards, LinkedIn, archive, posting text), discover, maintain, saved (auto-save)
site/             the app: index.html, app.js, match.js (profile scoring, shared with the server), cv.js (CV reader), data.js (seed database)
tools/bundle.mjs  builds Find_Nemo.html, a single offline file with the seed data
scripts/          install.sh / uninstall.sh / find-nemo.service (Linux, systemd)
data/             created at first run: everything personal and scraped. Git-ignored.
```

## Privacy

- The CV file is parsed in the browser. PDF reading loads pdf.js from the jsDelivr CDN the first time; the file itself never leaves your machine.
- Your profile, tracker, notes and API keys are stored in `data/store.json` and in your browser's local storage. Neither is ever committed: everything under `data/` is git-ignored.
- The server only contacts public sources: company job-board APIs, LinkedIn's public job search (through r.jina.ai), DuckDuckGo, Wikidata, Y Combinator's open directory, and company websites. It sends no personal data, only search terms built from your profile (job titles and your country).
- API keys are never sent to other devices, even in LAN mode.

## Limits

- The seed database focuses on AI/ML and robotics. Profiles in other fields still get profile-driven LinkedIn searches, job-board matches and scoring, but fewer companies.
- LinkedIn and web pages are read through a free public reader that allows about 20 requests a minute without a key.
- Scanned (image-only) PDFs have no text to read. Paste the text instead.
