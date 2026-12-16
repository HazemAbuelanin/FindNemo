<div align="center">

# 🐠 Find Nemo

**Drop in your CV. Find the companies and jobs that fit you, and keep finding them.**

A self-updating career database that runs on your own computer: no account, no cloud, no `npm install`.

![Node.js 18+](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=node.js&logoColor=white)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-blue)
![Runs locally](https://img.shields.io/badge/runs-100%25%20locally-8A2BE2)
![Companies](https://img.shields.io/badge/seed%20database-~500%20AI%2FML%20%26%20robotics%20companies-orange)

<img src="docs/demo.gif" alt="Find Nemo first run: a sample CV is uploaded and saved, then the Inbox, a job's match breakdown, keyboard triage, the command palette, Companies, Jobs, Tracker and Insights, in the dark theme" width="900">

<sub>First run with a sample profile (a fictional CV): read the CV → save the profile → triage new matches in the Inbox, see why a job fits, jump anywhere with Ctrl/⌘K.</sub>

</div>

---

## Why Find Nemo?

Job hunting means checking dozens of careers pages, LinkedIn searches and job boards every day, and losing track of where you applied. Find Nemo does the watching for you:

- 📄 **Your CV is the only setup.** It reads PDF, Word, Markdown, text, JSON Resume or a LinkedIn PDF, and pulls out your target roles, skills, focus areas, level and country.
- 📥 **An inbox for your job hunt.** New matches since your last visit, best first. Go through them with the keyboard: <kbd>j</kbd>/<kbd>k</kbd> to move, <kbd>s</kbd> save, <kbd>a</kbd> applied, <kbd>d</kbd> dismiss.
- 🎯 **Everything is scored for you, and explained.** Every company and job gets a **% match**. Open a job to see the points each factor added, what the posting asks for (years, degree, visa, work mode, pay) and the skills you're missing.
- 🔄 **It keeps searching.** A small built-in server runs your LinkedIn searches, polls Greenhouse, Ashby, Lever and SmartRecruiters boards, and discovers new companies from Y Combinator, Wikidata and hiring signals.
- ⭐ **Nothing gets lost.** Matching jobs are auto-saved with their full posting text, so they stay readable after the employer takes them down. You also get a desktop notification.
- 📋 **A built-in tracker.** A drag-and-drop board from *Starred* to *Offer*, follow-up reminders, and notes per job.
- 📤 **Your data, your way.** Export companies, jobs, the archive, saved matches and your tracker as CSV, JSON or NDJSON, from the app or from an [export API](#export-api) for your own scripts.
- 🔒 **Private by design.** Your CV never leaves your browser. Your profile, tracker and saved jobs stay in `data/`, which is git-ignored.

It ships with a curated seed database of about 500 AI/ML and robotics companies and labs, in Egypt and worldwide. From there, your profile drives everything: which LinkedIn searches run, which job-board postings are kept, which local companies are discovered, and how each company and job is scored for you.

## Screenshots

| Inbox | Why a job matches |
|:---:|:---:|
| <img src="docs/inbox.png" alt="Inbox: new matches since last week, with counts, a 14-day chart and new companies" width="440"> | <img src="docs/job.png" alt="Job panel: match score broken down by factor, skill gaps and what the posting asks for" width="440"> |
| **Command palette (Ctrl/⌘K)** | **Companies** |
| <img src="docs/cmdk.png" alt="Command palette searching jobs, companies and actions" width="440"> | <img src="docs/companies.png" alt="Companies tab, sorted by best fit" width="440"> |
| **Jobs: "Matches me"** | **Application tracker** |
| <img src="docs/jobs.png" alt="Jobs tab, filtered to matches" width="440"> | <img src="docs/tracker.png" alt="Tracker board with auto-saved matches and applications" width="440"> |

<sub>Captured with a fictional sample profile (Sam Rivera, robotics/ML engineer).</sub>

## Quick start

**1. Download** — [**Download ZIP**](https://github.com/HazemAbuelanin/FindNemo/archive/refs/heads/main.zip) and unzip it, or clone it:

```bash
git clone https://github.com/HazemAbuelanin/FindNemo.git
```

**2. Launch** — the app opens in your browser at http://localhost:8787:

| | |
|---|---|
| **Windows** | Double-click **`start-windows.cmd`** |
| **macOS** | Double-click **`start-macos.command`**. The first time, macOS may block it because it was downloaded: right-click it and choose **Open** (on macOS 15 and later: **System Settings → Privacy & Security → Open Anyway**). |
| **Linux** | Run **`./start-linux.sh`** |
| **Any terminal** | `npm start` (or `node server.mjs --open`) |

Find Nemo needs [Node.js](https://nodejs.org) 18 or newer, and nothing else. If it's missing, the launcher offers to install it (winget on Windows, Homebrew on macOS) or opens the download page. Keep the window that opens while you use the app; close it to stop Find Nemo. Launching it again while it runs just opens the app.

**3. Set up your profile.** The first page is **My profile**:

1. Drop in your CV (PDF, Word `.docx`, text, Markdown or [JSON Resume](https://jsonresume.org)), or paste its text. A LinkedIn profile saved as PDF works too.
2. Check what it found: the job titles you're after, skills, focus areas, years of experience and levels, and your country. Change anything, then **Save profile**.
3. The server starts searching for you right away. Results show up in every tab as they arrive.

### Run it in the background (Linux)

To have Find Nemo start at login and keep searching without a window open:

```bash
./scripts/install.sh      # systemd user service + a "Find Nemo" app-menu entry
./scripts/uninstall.sh    # remove it (your data/ is kept)
```

On macOS and Windows, use the launcher above, or any process manager with `node server.mjs`.

You can also open `site/index.html` directly as a file, without the server. You then get the seed database, profile matching and in-browser search, but no scheduled scraping, auto-saving or archive.

## What follows your profile

| Where | What changes |
|---|---|
| Every tab | A **% match** on each company and job, with the reasons (title, skills, focus areas, level, place). |
| Inbox | New matches since your last visit, jobs saved to apply, follow-ups due, new matching companies, and saved jobs that closed. |
| Job panel | Click a job title: the score broken down by factor, gaps (missing skills, level, years, visa), and the posting text with your skills highlighted. |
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

- `PORT` (default `8787`) and `HOST` (default `127.0.0.1`). Use `HOST=0.0.0.0` to open the app from your phone on the same network. Browsers offer to install it as an app when it's served from `localhost` or over HTTPS. Writes are still accepted only from the computer itself, unless you also set `ALLOW_LAN_WRITES=1`.
- `JINA_API_KEY`: an optional free key from jina.ai. It raises the reader's rate limit, which makes LinkedIn and enrichment about 8× faster.
- `GIT_SNAPSHOT=1`: commit the scraped data (`data/live.json`, `data/jobs_archive.json`) to your local clone once a day, as a history of how the database grows. It's off by default. Don't push those commits to a public fork, because the data reflects your own searches.

For the Linux service, set these with `systemctl --user edit find-nemo` and add a line such as `Environment=JINA_API_KEY=...`.

## Keyboard

| Key | Does |
|---|---|
| <kbd>j</kbd> / <kbd>k</kbd> | Next / previous job (Inbox, Jobs, and inside the job panel) |
| <kbd>o</kbd> or <kbd>Enter</kbd> | Open the selected job |
| <kbd>s</kbd> · <kbd>a</kbd> · <kbd>d</kbd> | Save · mark applied · dismiss |
| <kbd>1</kbd>–<kbd>7</kbd> | Inbox, Companies, Jobs, Tracker, Discover, Insights, Profile |
| <kbd>/</kbd> · <kbd>?</kbd> · <kbd>Esc</kbd> | Search · all shortcuts · close a panel |

## Export API

Everything the app knows is available while the server runs. In the app, use **Tracker → Export data…** (or Settings). From scripts:

```bash
curl 'http://localhost:8787/api/export'                                  # list the datasets
curl 'http://localhost:8787/api/export/jobs?format=csv&matched=1' -o jobs.csv
curl 'http://localhost:8787/api/export/companies.csv?min=70' -o companies.csv
curl 'http://localhost:8787/api/export/saved-jobs?since=2026-12-01'      # JSON, with posting text
curl 'http://localhost:8787/api/export/all' -o find-nemo.json             # everything in one file
```

| Dataset | Contents |
|---|---|
| `companies` | Every company (seed, discovered, added by you) with your match score and tracker status |
| `jobs` | Open jobs the server knows now, with match score, sources and whether you saved them |
| `archive` | Every relevant posting ever seen, including closed ones |
| `saved-jobs` | Auto-saved and starred jobs, with the saved posting text |
| `saved-companies` | Companies auto-saved for you, from their saved snapshot |
| `tracker` | Your tracked companies and jobs: status, follow-up, contact, notes |
| `profile`, `all` | Your profile, or everything above in one JSON file (JSON only) |

Query options: `format=json|ndjson|csv` (or a `.csv`/`.ndjson` suffix), `matched=1` (at or above your profile's thresholds), `min=<score>`, `since=<ISO date>`, `limit=<n>`, `download=1`, `pretty=1`. API keys are never part of an export, and CSV cells that start like a spreadsheet formula are made safe.

`GET /api/job?key=<job key>` returns one job with its posting text. The text is fetched once and cached in `data/descriptions.json`.

## Development

```bash
npm start         # start the server and open the app (node server.mjs --open)
npm run serve     # start the server only, without opening a browser
npm test          # or: node --test test/*.test.mjs  (no dependencies to install)
```

Tests cover profile matching and scoring, reading posting text, merging duplicate postings across sources, LinkedIn parsing, the archive, and the export API.

## Files

```
server.mjs        HTTP server + scheduler (API: /api/live, /api/status, /api/archive, /api/saved, /api/job, /api/export, POST /api/run/:task, GET|PUT /api/store)
scraper/          lib (http, reader, classifiers, duplicate merging), jobs (job boards, LinkedIn, archive, posting text), discover, maintain, saved (auto-save), export
site/             the app: index.html, app.js, match.js (profile scoring, shared with the server), cv.js (CV reader), data.js (seed database), sw.js + manifest (installable app)
test/             node:test suites (npm test)
tools/bundle.mjs  builds Find_Nemo.html, a single offline file with the seed data
start-*          double-click launchers: start-windows.cmd, start-macos.command, start-linux.sh
scripts/          launch.sh (shared by the macOS and Linux launchers), install.sh / uninstall.sh / find-nemo.service (Linux, systemd)
docs/             README screenshots and demo GIF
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
