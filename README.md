<div align="center">

# 🐠 Find Nemo

**Drop in your CV. Find the companies and jobs that fit you, and keep finding them.**

Runs on your own computer: no account, no cloud, no `npm install`.

<img src="docs/demo.gif" alt="Find Nemo demo: a sample CV is uploaded, then the Inbox, a job's match breakdown, Companies, Jobs, Tracker and Insights" width="900">

</div>

## Features

- 📄 **CV is the only setup:** reads your roles, skills, level and country.
- 🎯 **Explained match score** on every company and job.
- 🔄 **Keeps searching:** LinkedIn, company job boards and new-company discovery.
- ⭐ **Auto-saves matches** with the posting text, so they outlive the listing.
- 📋 **Application tracker** with follow-up reminders.
- 📈 **Performance:** your strengths and skill gaps, ranked by what employers ask for.
- 🔒 **Private:** your CV never leaves your browser; your data stays in `data/`.

Seeded with about 500 AI/ML and robotics companies, in Egypt and worldwide.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/HazemAbuelanin/FindNemo.git
cd FindNemo
npm start        # opens http://localhost:8787
```

Or [download the ZIP](https://github.com/HazemAbuelanin/FindNemo/archive/refs/heads/main.zip) and run `start-windows.cmd`, `start-macos.command` or `./start-linux.sh`.

Then drop your CV into **My profile**, check what it found, and save.

On Linux, `./scripts/install.sh` keeps it running in the background.

## Development

```bash
npm test
```
