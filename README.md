# find_nemo

A personal career database for **AI/ML and robotics**, covering Egypt and the rest of the world, that keeps itself up to date.
Your laptop is the server: while it's on, `server.mjs` serves the app at **http://localhost:8787** and scrapes on a schedule.

## Quick start

```bash
cd find_nemo
./scripts/install.sh          # systemd user service: starts at login, restarts on failure
# or run it by hand:
node server.mjs               # Ctrl+C to stop
```

Then open http://localhost:8787. Once installed, you can also open "Find Nemo" from the app menu.

You need only Node ≥ 18. There are no npm packages.

## What it does automatically

| Task | Every | What it does |
|---|---|---|
| `yc` | 1 day | Reads the Y Combinator directory (yc-oss API) and adds active robotics, physical-AI and ML-infra companies. It uses a three-tier filter based on tags, team size and keywords. |
| `wikidata` | 7 days | Adds notable robotics, AI and semiconductor companies worldwide (with ≥ 4 Wikipedia languages), plus Egyptian tech companies. |
| `probe` | 1 hour | Looks for public job boards (Greenhouse, Ashby, Lever, SmartRecruiters) for companies that don't have one yet. It checks 40 companies per run and verifies the company name. |
| `jobs_ats` | 6 hours | Pulls all openings from every known job board. It keeps AI/robotics roles and anything in the MENA region, and records `firstSeen`, which drives the "New" badges. |
| `linkedin` | 12 hours | Runs 20 saved LinkedIn searches (Egypt, UAE, KSA, remote) through the public guest endpoint via r.jina.ai. |
| `signal` | 12 hours, after linkedin | Companies not yet in the DB that post relevant jobs are enriched (website and description) and added as **Hiring signal**. Recruiters are skipped. |
| `links` | 7 days | Checks websites and careers pages. A link is flagged "may be dead" after two failures in a row. |

| `match` | after every scrape (and every 6 hours) | Scores every company and job against **your profile** and auto-saves new matches to `data/saved.json`. Sends a desktop notification. |
| `describe` | 1 hour | Saves the full text of saved jobs (from LinkedIn, Greenhouse, Ashby, Lever, SmartRecruiters), so they stay readable after the posting is taken down. |

## Never miss a posting

- **Job archive.** Every relevant posting the server sees goes into `data/jobs_archive.json` and is never deleted. A posting that disappears from its company board is marked *Closed* with a date. A LinkedIn post that hasn't been seen for 30 days is marked closed too. To see all of them in the Jobs tab, tick **Archive (all ever seen)**.
- **My profile.** Set it in Tracker → *Set up my profile*, or with the *My profile* button in Jobs. It holds your skills, focus areas, places, levels, preferred sectors, words to exclude and the auto-save thresholds. A live preview shows how many companies and jobs match before you save.
- **Auto-save.** Matching jobs (score ≥ 50% by default) and matching *new* companies (≥ 60%) are saved for good. Companies keep a full snapshot, even if their source drops them later. You can find them in Tracker → *🎯 Auto-saved for me* and under *Saved jobs*, with filters for auto, mine, still open and closed. Dismissing an item stops it from being saved again, and you can undo that.
- **Backups.** Every day the server writes a compressed copy of your tracker, saved matches and the archive to `data/backups/`, keeping 30 days. The archive is also committed to the local git repo daily.

When the server starts, it catches up on anything that is overdue. A failed task is retried after 1 hour.
You can run a task now from the status pill in the header, or with `node server.mjs --run <task>`. If the server is already running, `--run` queues the task on the server.

Auto-discovered companies are tagged with their source. You can filter them with **Where it comes from** and review or hide them in the **Discover** tab.

## Files

```
server.mjs        HTTP server + scheduler (API: /api/live, /api/status, POST /api/run/:task, GET|PUT /api/store)
scraper/          lib (http, jina, classifiers), jobs (+archive, posting text), discover, maintain, saved (auto-save)
site/             the app: index.html, app.js, match.js (profile scoring, shared with the server), data.js (496 curated companies built from the 4 original DBs)
data/live.json    scraped jobs + discovered companies + patches (committed to git once a day as a history snapshot)
data/state.json   scheduler state (not committed)
data/store.json   YOUR tracker + profile: stars, statuses, notes, edits (not committed)
data/saved.json   your auto-saved companies/jobs with posting text (not committed)
data/jobs_archive.json  every posting ever seen (committed daily)
data/backups/     daily .json.gz backups, last 30 days (not committed)
tools/            one-off: extract_sources.mjs, build_data.mjs (-> site/data.js), bundle.mjs (-> Find_Nemo.html offline file)
scripts/          install.sh / uninstall.sh / find-nemo.service
```

Your tracker is saved in `data/store.json` and mirrored in the browser. The newer copy wins.

## Options (environment variables)

- `PORT` (default 8787) and `HOST` (default 127.0.0.1). Use `HOST=0.0.0.0` to open the app from your phone on the same Wi-Fi. Writes (running tasks, saving the tracker) are still accepted only from the laptop, unless you also set `ALLOW_LAN_WRITES=1`.
- `JINA_API_KEY`: optional free key from jina.ai. It raises the reader rate limit, so LinkedIn and enrichment run about 8× faster.

To set them for the service, run `systemctl --user edit find-nemo` and add `Environment=JINA_API_KEY=...`.

## Service commands

```bash
systemctl --user status find-nemo
journalctl --user -u find-nemo -f      # live log (also data/server.log)
systemctl --user restart find-nemo     # after editing code
./scripts/uninstall.sh
```

The service runs while you're logged in. To keep it running after you log out as well, run `loginctl enable-linger $USER`.
