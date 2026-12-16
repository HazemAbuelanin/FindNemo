#!/usr/bin/env node
// find_nemo server — serves the app on this laptop and keeps the data fresh while it runs.
//   node server.mjs                 start the server + scheduler (http://localhost:8787)
//   node server.mjs --open          the same, and open the app in your browser (if it's already running, just open it)
//   node server.mjs --run <task>    run one task now and exit (yc, wikidata, probe, jobs_ats, linkedin, signal, links, match, describe)
// Env: PORT (8787), HOST (127.0.0.1; use 0.0.0.0 to open it to your home network), JINA_API_KEY (optional, faster scraping),
//      GIT_SNAPSHOT=1 (optional: commit the scraped data to your local git clone once a day)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readJson, writeJson, nameKey, hostOf, now, SOCIAL_OR_AGGREGATOR, FOCUS_RULES, mergeCrossSourceJobs } from './scraper/lib.mjs';
import { runAtsJobs, runLinkedIn, linkedInQueries, fetchDescription } from './scraper/jobs.mjs';
import { DATASETS, renderExport } from './scraper/export.mjs';
import { runHiringSignal, runYC, runWikidata } from './scraper/discover.mjs';
import { runAtsProbe, runLinkCheck } from './scraper/maintain.mjs';
import { runMatch, runDescribe, EMPTY_SAVED, profileKey } from './scraper/saved.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(ROOT, 'site');
const DATA = path.join(ROOT, 'data');
const F = { live: path.join(DATA, 'live.json'), state: path.join(DATA, 'state.json'), store: path.join(DATA, 'store.json'), log: path.join(DATA, 'server.log'),
  archive: path.join(DATA, 'jobs_archive.json'), saved: path.join(DATA, 'saved.json'), backups: path.join(DATA, 'backups'),
  desc: path.join(DATA, 'descriptions.json') };
const PORT = +process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';
const H = 3600e3;
const OPEN = process.argv.includes('--open');
const APP_URL = `http://localhost:${PORT}/`;

// open a URL in the default browser, on Windows, macOS, Linux and WSL
function openBrowser(url) {
  const wsl = process.platform === 'linux' && /microsoft/i.test(fs.existsSync('/proc/version') ? fs.readFileSync('/proc/version', 'utf8') : '');
  const [cmd, args, verbatim] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url], true]
    : process.platform === 'darwin' ? ['open', [url]]
    : wsl ? ['cmd.exe', ['/c', 'start', '""', url], true]
    : ['xdg-open', [url]];
  const fallback = () => console.log(`Open ${url} in your browser.`);
  try { const c = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsVerbatimArguments: !!verbatim }); c.on('error', fallback); c.unref(); } catch { fallback(); }
}

// ------------------------------------------------------------------ data
const BASE = (() => { const t = fs.readFileSync(path.join(SITE, 'data.js'), 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); })();
const live = readJson(F.live, { updatedAt: null, jobs: [], discovered: [], patches: {}, stats: {} });
const state = readJson(F.state, { runs: {}, seen: {}, probe: {}, linkFails: {}, signal: {} });
// every posting ever seen (never deleted) + your auto-saved matches
const archive = readJson(F.archive, { updatedAt: null, jobs: {} });
const saved = { ...EMPTY_SAVED(), ...readJson(F.saved, {}) };
// posting text fetched on demand when you open a job that isn't saved (saved jobs keep theirs in saved.json)
const descCache = readJson(F.desc, {});
const DESC_MAX = 3000;
function rememberDesc(key, rec) {
  descCache[key] = rec;
  const keys = Object.keys(descCache);
  if (keys.length > DESC_MAX) keys.sort((a, b) => (descCache[a].at || '').localeCompare(descCache[b].at || '')).slice(0, keys.length - DESC_MAX).forEach((k) => delete descCache[k]);
  writeJson(F.desc, descCache);
}
// the same opening on a job board and on LinkedIn becomes one job (see mergeCrossSourceJobs)
function mergeDuplicates() {
  const r = mergeCrossSourceJobs(live.jobs); live.jobs = r.jobs;
  if (r.merged) log(`merged ${r.merged} LinkedIn duplicate(s) of job-board postings`);
  return r.merged;
}
function seedArchive() { // first start: put the jobs we already have into the archive
  if (Object.keys(archive.jobs).length) return;
  for (const j of live.jobs) archive.jobs[j.key] = { ...j, status: 'Open' };
}
seedArchive();
// Drop the places and organisations the app leaves out (site/match.js → EXCLUDED_PLACE / EXCLUDED_ORG) from everything the
// server keeps: discovered companies, live jobs, the archive and saved matches. Runs at start and after every task.
function purgeExcluded() {
  const M = globalThis.NemoMatch; const gone = new Set(state.excludedIds || []); let n = 0;
  live.discovered = live.discovered.filter((c) => { if (!M.isExcludedCompany(c)) return true; gone.add(c.id); n++; return false; })
    .map((c) => (c.locations && M.isExcludedPlace(c.locations) ? { ...c, locations: M.scrubPlaces(c.locations) } : c));
  const badJob = (j) => !j || M.isExcludedJob(j) || gone.has(j.companyId);
  const before = live.jobs.length; live.jobs = live.jobs.filter((j) => !badJob(j)); n += before - live.jobs.length;
  const fixName = (j) => { if (j && j.company) { const c = M.cleanOrgName(j.company); if (c !== j.company) j.company = c; } };
  live.jobs.forEach(fixName); Object.values(archive.jobs).forEach(fixName); Object.values(saved.jobs).forEach((x) => fixName(x.job));
  for (const id of Object.keys(live.patches)) if (gone.has(id) || M.isExcludedOrg(id.replace(/-/g, ' '))) delete live.patches[id];
  for (const [k, j] of Object.entries(archive.jobs)) if (badJob(j)) { delete archive.jobs[k]; n++; }
  for (const [k, x] of Object.entries(saved.jobs)) if (badJob(x.job)) { delete saved.jobs[k]; n++; }
  for (const [k, x] of Object.entries(saved.dismissed.jobs)) if (x.item && badJob(x.item.job)) delete saved.dismissed.jobs[k];
  for (const [k, x] of Object.entries(saved.companies)) if (gone.has(k) || (x.snapshot && M.isExcludedCompany(x.snapshot))) { gone.add(k); delete saved.companies[k]; n++; }
  state.excludedIds = [...gone];
  if (n) { LIVE_CACHE = ARCH_CACHE = null; log(`left out ${n} excluded companies / jobs`); }
  return n;
}
const LOG = [];
function log(msg) {
  const line = `${new Date().toISOString().replace('T', ' ').slice(0, 19)}  ${msg}`;
  LOG.push(line); if (LOG.length > 300) LOG.shift();
  console.log(line);
  try { if (fs.existsSync(F.log) && fs.statSync(F.log).size > 2e6) fs.renameSync(F.log, F.log + '.1'); fs.appendFileSync(F.log, line + '\n'); } catch { }
}
const personalStore = () => readJson(F.store, null);

const SOURCE_RANK = { signal: 3, yc: 2, wikidata: 1 };
const ctx = {
  live, state, log, archive, saved,
  store: () => personalStore(),
  getPatch: (id) => live.patches[id] || {},
  patch(id, p) { live.patches[id] = { ...(live.patches[id] || {}), ...p }; },
  allCompanies() {
    const custom = (personalStore()?.custom || []).map((c) => ({ ...c, custom: true }));
    return [...BASE.companies, ...live.discovered, ...custom].map((c) => (live.patches[c.id] ? { ...c, ...live.patches[c.id] } : c));
  },
  companyNameIndex() { const m = new Map(); for (const c of ctx.allCompanies()) for (const n of [c.name, ...(c.aliases || [])]) { const k = nameKey(n); if (k && !m.has(k)) m.set(k, c); } return m; },
  knownIndex(exclude = () => false) {
    const names = new Set(), hosts = new Set();
    for (const c of ctx.allCompanies()) {
      if (exclude(c)) continue;
      // "Boston Consulting Group (BCG X)" is also known as "BCG X"
      const paren = [...String(c.name || '').matchAll(/\(([^)]{2,40})\)/g)].map((m) => m[1]);
      for (const n of [c.name, ...paren, ...(c.aliases || [])]) { const k = nameKey(n); if (k) names.add(k); }
      const h = hostOf(c.website); if (h && !SOCIAL_OR_AGGREGATOR.test(h)) hosts.add(h);
    }
    return { names, hosts };
  },
  isKnown(c, idx) { return idx.names.has(nameKey(c.name)) || (hostOf(c.website) && idx.hosts.has(hostOf(c.website))); },
  upsertDiscovered(c) {
    const i = live.discovered.findIndex((d) => d.id === c.id);
    if (i >= 0) { live.discovered[i] = { ...c, discovered: { ...c.discovered, at: live.discovered[i].discovered.at } }; return; }
    if (ctx.isKnown(c, ctx.knownIndex())) return;
    live.discovered.push(c);
  },
  // Replace all companies from one source, skipping anything already known from the base DB, the user, or a higher-priority source.
  replaceDiscoveredSource(src, list) {
    const prevAt = new Map(live.discovered.filter((d) => d.sources[0] === src).map((d) => [d.id, d.discovered.at]));
    live.discovered = live.discovered.filter((d) => d.sources[0] !== src);
    const idx = ctx.knownIndex((c) => c.sources?.[0] && SOURCE_RANK[c.sources[0]] < SOURCE_RANK[src]);
    const kept = []; let skipped = 0;
    for (const c of list) {
      if (ctx.isKnown(c, idx)) { skipped++; continue; }
      idx.names.add(nameKey(c.name)); const h = hostOf(c.website); if (h) idx.hosts.add(h);
      if (prevAt.has(c.id)) c.discovered.at = prevAt.get(c.id);
      kept.push(c);
    }
    // lower-priority sources lose companies that this source now covers
    const mine = { names: new Set(kept.map((c) => nameKey(c.name))), hosts: new Set(kept.map((c) => hostOf(c.website)).filter(Boolean)) };
    live.discovered = live.discovered.filter((d) => !(SOURCE_RANK[d.sources[0]] < SOURCE_RANK[src] && ctx.isKnown(d, mine)));
    live.discovered.push(...kept);
    return { kept: kept.length, new: kept.filter((c) => !prevAt.has(c.id)).length, skippedKnown: skipped };
  },
};

// ------------------------------------------------------------------ tasks & scheduler
const TASKS = [
  { name: 'yc', label: 'Y Combinator companies', every: 24 * H, run: runYC },
  { name: 'wikidata', label: 'Wikidata companies', every: 7 * 24 * H, run: runWikidata },
  { name: 'probe', label: 'Find job boards for companies', every: 1 * H, run: runAtsProbe },
  { name: 'jobs_ats', label: 'Live openings from job boards', every: 6 * H, run: runAtsJobs },
  { name: 'linkedin', label: 'LinkedIn searches from my profile', every: 12 * H, run: runLinkedIn, then: 'signal' },
  { name: 'signal', label: 'New companies from hiring signals', every: 12 * H, run: runHiringSignal },
  { name: 'links', label: 'Website & careers link check', every: 7 * 24 * H, run: runLinkCheck },
  { name: 'match', label: 'Auto-save matches for my profile', every: 6 * H, run: runMatch },
  { name: 'describe', label: 'Keep full text of saved jobs', every: 1 * H, run: runDescribe },
];
// after anything that can bring new companies or jobs, re-run the matcher right away
const MATCH_AFTER = new Set(['yc', 'wikidata', 'jobs_ats', 'linkedin', 'signal']);
const queue = []; let running = null;
function enqueue(name) { if (!queue.includes(name) && running !== name) queue.push(name); pump(); }
function stats() {
  const all = ctx.allCompanies(); const bySrc = {};
  for (const d of live.discovered) bySrc[d.sources[0]] = (bySrc[d.sources[0]] || 0) + 1;
  const week = Date.now() - 7 * 864e5;
  return { companies: all.length, base: BASE.companies.length, discovered: live.discovered.length, discoveredBySource: bySrc, newCompaniesThisWeek: live.discovered.filter((d) => Date.parse(d.discovered.at) > week).length,
    withJobBoard: all.filter((c) => c.ats).length, jobs: live.jobs.length, archivedJobs: Object.keys(archive.jobs).length,
    savedJobs: Object.keys(saved.jobs).length, savedCompanies: Object.keys(saved.companies).length, newJobsThisWeek: live.jobs.filter((j) => Date.parse(j.firstSeen) > week).length, deadLinks: Object.values(live.patches).filter((p) => p.linkHealth && Object.values(p.linkHealth).includes('dead')).length };
}
function save() {
  live.updatedAt = now(); live.stats = stats();
  writeJson(F.live, live); writeJson(F.state, state); writeJson(F.archive, archive); writeJson(F.saved, saved);
  LIVE_CACHE = ARCH_CACHE = null; backup();
}
// Daily compressed backup of everything personal and the archive (keeps the last 30 days)
function backup() {
  const day = now().slice(0, 10); const file = path.join(F.backups, `find_nemo-${day}.json.gz`);
  if (fs.existsSync(file)) return;
  try {
    fs.mkdirSync(F.backups, { recursive: true });
    fs.writeFileSync(file, zlib.gzipSync(JSON.stringify({ at: now(), store: personalStore(), saved, archive })));
    const old = fs.readdirSync(F.backups).filter((f) => f.startsWith('find_nemo-')).sort().slice(0, -30);
    for (const f of old) fs.unlinkSync(path.join(F.backups, f));
    log(`backup written: data/backups/find_nemo-${day}.json.gz`);
  } catch (e) { log('backup failed: ' + e.message); }
}
async function pump() {
  if (running || !queue.length) return;
  const name = queue.shift(); const t = TASKS.find((x) => x.name === name);
  running = name; const startedAt = now(); log(`▶ ${t.label}`);
  try {
    const result = await t.run(ctx);
    purgeExcluded(); mergeDuplicates();
    state.runs[name] = { startedAt, finishedAt: now(), ok: true, result };
    log(`✓ ${t.label}: ${JSON.stringify(result).slice(0, 400)}`);
    if (t.then) enqueue(t.then);
    if (MATCH_AFTER.has(name)) {
      try { const m = await runMatch(ctx); state.runs.match = { startedAt, finishedAt: now(), ok: true, result: m }; if (m.newJobs) enqueue('describe'); }
      catch (e) { log('✕ match: ' + e.message); }
    } else if (name === 'match' && result.newJobs) enqueue('describe');
  } catch (e) {
    state.runs[name] = { ...(state.runs[name] || {}), startedAt, finishedAt: now(), ok: false, error: e.message, lastOkAt: state.runs[name]?.ok ? state.runs[name].finishedAt : state.runs[name]?.lastOkAt };
    log(`✕ ${t.label}: ${e.stack || e.message}`);
  }
  save(); running = null; snapshotToGit();
  setTimeout(pump, 2000);
}
function due() {
  for (const t of TASKS) {
    const r = state.runs[t.name];
    // failed runs retry after an hour instead of waiting a full interval
    const wait = r && !r.ok ? Math.min(t.every, H) : t.every;
    if (!r || Date.now() - Date.parse(r.finishedAt) > wait) enqueue(t.name);
  }
}
// Opt-in (GIT_SNAPSHOT=1): once a day, commit the scraped data to your local git clone (a history of how the database grows).
// Personal data is never committed. Don't push these commits to a public fork: the data reflects your own searches.
let lastSnapshot = state.lastSnapshot || '';
function snapshotToGit() {
  const day = now().slice(0, 10);
  if (process.env.GIT_SNAPSHOT !== '1' || lastSnapshot === day || !fs.existsSync(path.join(ROOT, '.git'))) return;
  lastSnapshot = state.lastSnapshot = day;
  const s = live.stats;
  execFile('git', ['add', '-f', 'data/live.json', 'data/jobs_archive.json'], { cwd: ROOT }, (e) => {
    if (e) return log('git add failed: ' + e.message);
    execFile('git', ['commit', '-q', '-m', `data: ${day} — ${s.companies} companies (${s.discovered} discovered), ${s.jobs} live jobs`], { cwd: ROOT }, (e2, out, err) => log(e2 ? 'git snapshot skipped: ' + (err || e2.message).trim().split('\n')[0] : `git snapshot committed for ${day}`));
  });
}

// ------------------------------------------------------------------ http
const TYPES = { '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };
let LIVE_CACHE = null, ARCH_CACHE = null;
const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const isLocal = (req) => isLoopback(req) || process.env.ALLOW_LAN_WRITES === '1';
function send(req, res, code, body, type = 'application/json', extra = {}) {
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const headers = { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...extra };
  if (buf.length > 1024 && /gzip/.test(req.headers['accept-encoding'] || '') && /json|javascript|html|text/.test(type)) { buf = zlib.gzipSync(buf); headers['content-encoding'] = 'gzip'; }
  res.writeHead(code, headers); res.end(buf);
}
function readBody(req, limit = 8e6) {
  return new Promise((resolve, reject) => { let n = 0; const chunks = []; req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject); });
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (p === '/api/live') {
      if (!LIVE_CACHE) LIVE_CACHE = JSON.stringify({ server: true, ...live });
      return send(req, res, 200, LIVE_CACHE);
    }
    if (p === '/api/status') {
      return send(req, res, 200, { server: true, startedAt: STARTED, now: now(), running, queue, stats: live.stats, updatedAt: live.updatedAt,
        tasks: TASKS.map((t) => { const r = state.runs[t.name]; return { name: t.name, label: t.label, everyHours: t.every / H, last: r || null, nextAt: r ? new Date(Date.parse(r.finishedAt) + (r.ok ? t.every : Math.min(t.every, H))).toISOString() : null, running: running === t.name, queued: queue.includes(t.name) }; }),
        log: LOG.slice(-80) });
    }
    if (p === '/api/archive') {
      if (!ARCH_CACHE) ARCH_CACHE = JSON.stringify(archive);
      return send(req, res, 200, ARCH_CACHE);
    }
    if (p === '/api/saved' && req.method === 'GET') return send(req, res, 200, saved);
    // ---- export: GET /api/export lists the datasets; GET /api/export/<dataset>?format=json|ndjson|csv&matched=1&min=&since=&limit=&download=1
    if (p === '/api/export' || p === '/api/export/') {
      const base = `http://${req.headers.host || 'localhost:' + PORT}/api/export/`;
      return send(req, res, 200, { formats: ['json', 'ndjson', 'csv'], filters: { matched: '1 = at or above your profile thresholds', min: 'minimum match score (0-100)', since: 'ISO date: first seen / saved / discovered on or after', limit: 'maximum rows', download: '1 = save as a file', pretty: '1 = indented JSON' },
        datasets: Object.entries(DATASETS).map(([name, description]) => ({ name, description, json: base + name, csv: /profile|all/.test(name) ? null : base + name + '?format=csv' })) }, 'application/json', { 'access-control-allow-origin': '*' });
    }
    if (p.startsWith('/api/export/') && req.method === 'GET') {
      const name = decodeURIComponent(p.slice('/api/export/'.length)).replace(/\.(json|csv|ndjson)$/, (m, ext) => { url.searchParams.set('format', url.searchParams.get('format') || ext); return ''; });
      const q = url.searchParams; const num = (k) => (q.has(k) && q.get(k) !== '' && !Number.isNaN(+q.get(k)) ? +q.get(k) : null);
      try {
        const out = renderExport(name, q.get('format'), exportSource(req), { matched: q.get('matched') === '1', min: num('min'), since: q.get('since') || '', limit: num('limit'), pretty: q.get('pretty') === '1' });
        return send(req, res, 200, out.body, out.type, { 'access-control-allow-origin': '*', ...(q.get('download') === '1' ? { 'content-disposition': `attachment; filename="${out.filename}"` } : {}) });
      } catch (e) { return send(req, res, e.status || 500, { error: e.message }); }
    }
    // ---- one job, with its posting text (fetched once and cached; only this computer can trigger a fetch)
    if (p === '/api/job' && req.method === 'GET') {
      const key = url.searchParams.get('key') || '';
      const s = saved.jobs[key]; const j = live.jobs.find((x) => x.key === key) || archive.jobs[key] || s?.job;
      if (!j) return send(req, res, 404, { error: 'unknown job' });
      if (s?.description) return send(req, res, 200, { job: j, description: s.description, descFetchedAt: s.descFetchedAt, from: 'saved' });
      const c = descCache[key];
      if (c?.text) return send(req, res, 200, { job: j, description: c.text, descFetchedAt: c.at, from: 'cache' });
      if (!isLocal(req) || j.source === 'curated') return send(req, res, 200, { job: j, description: null, error: j.source === 'curated' ? 'no posting text for curated jobs' : 'not fetched yet' });
      if (c?.error && Date.now() - Date.parse(c.at) < 6 * H) return send(req, res, 200, { job: j, description: null, error: c.error });
      const atsOf = j.ats || ctx.allCompanies().find((x) => x.id === j.companyId)?.ats || '';
      try { const text = await fetchDescription({ ...j, ats: atsOf }); rememberDesc(key, { text, at: now() }); return send(req, res, 200, { job: j, description: text, descFetchedAt: now(), from: 'fetched' }); }
      catch (e) { rememberDesc(key, { error: e.message, at: now() }); return send(req, res, 200, { job: j, description: null, error: e.message }); }
    }
    if (p === '/api/saved/dismiss' && req.method === 'POST') {
      if (!isLocal(req)) return send(req, res, 403, { error: 'Only allowed from this computer' });
      const { type, id, undo } = JSON.parse(await readBody(req, 1e4));
      const bucket = type === 'company' ? 'companies' : type === 'job' ? 'jobs' : null; if (!bucket || !id) throw new Error('bad request');
      if (undo) { const d = saved.dismissed[bucket][id]; delete saved.dismissed[bucket][id]; if (d?.item) saved[bucket][id] = d.item; }
      else { saved.dismissed[bucket][id] = { at: now(), item: saved[bucket][id] }; delete saved[bucket][id]; }
      writeJson(F.saved, saved); return send(req, res, 200, { ok: true });
    }
    if (p.startsWith('/api/run/') && req.method === 'POST') {
      if (!isLocal(req)) return send(req, res, 403, { error: 'Only allowed from this computer' });
      const name = p.split('/').pop(); if (!TASKS.find((t) => t.name === name)) return send(req, res, 404, { error: 'unknown task' });
      enqueue(name); return send(req, res, 202, { queued: name });
    }
    if (p === '/api/store') {
      if (req.method === 'GET') {
        const st = personalStore() || {};
        // API keys never leave this computer, even in LAN mode
        if (!isLoopback(req) && st.settings) st.settings = { ...st.settings, jinaKey: '', geminiKey: '', githubToken: '' };
        return send(req, res, 200, st);
      }
      if (req.method === 'PUT') {
        if (!isLocal(req)) return send(req, res, 403, { error: 'Only allowed from this computer' });
        const body = JSON.parse(await readBody(req)); if (typeof body !== 'object' || !body) throw new Error('bad body');
        const prev = personalStore() || {};
        // a tab opened before the profile was set doesn't know it: never let it wipe the profile
        if (body.profile === undefined && prev.profile) body.profile = prev.profile;
        writeJson(F.store, body);
        // a new profile or newly starred jobs → match / fetch posting text now
        const starredNew = Object.keys(body.savedJobs || {}).some((k) => !saved.jobs[k]);
        if (profileKey(body.profile) !== profileKey(prev.profile) || starredNew || Object.keys(body.savedJobs || {}).length !== Object.keys(prev.savedJobs || {}).length) enqueue('match');
        if (starredNew) enqueue('describe');
        // a new CV / profile changes what gets scraped: new LinkedIn searches, which postings are kept, local companies
        const pick = (st, f) => JSON.stringify(f(st || {}));
        if (pick(body, (s) => linkedInQueries({ store: () => s })) !== pick(prev, (s) => linkedInQueries({ store: () => s }))) enqueue('linkedin');
        if (pick(body.profile, (p) => [p.roles, p.skills, p.home]) !== pick(prev.profile, (p) => [p.roles, p.skills, p.home])) enqueue('jobs_ats');
        if (pick(body.profile, (p) => p.home?.country || '') !== pick(prev.profile, (p) => p.home?.country || '')) enqueue('wikidata');
        return send(req, res, 200, { ok: true, rev: body.rev });
      }
    }
    if (p.startsWith('/api/')) return send(req, res, 404, { error: 'not found' });
    // static files
    const file = path.normalize(path.join(SITE, decodeURIComponent(p === '/' ? '/index.html' : p)));
    if (!file.startsWith(SITE + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(req, res, 404, 'Not found', 'text/plain');
    return send(req, res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
  } catch (e) { log('http error ' + e.message); send(req, res, 500, { error: e.message }); }
});

// everything the export API reads; API keys are never part of it
function exportSource(req) {
  const st = personalStore() || {};
  const companies = ctx.allCompanies(); const have = new Set(companies.map((c) => c.id));
  for (const x of Object.values(saved.companies)) if (x.snapshot && !have.has(x.id)) companies.push({ ...x.snapshot, archived: true });
  const hidden = st.hidden || {};
  return { companies: companies.filter((c) => !hidden[c.id] && !globalThis.NemoMatch.isExcludedCompany(c)), jobs: live.jobs, archive, saved, focusRules: FOCUS_RULES,
    store: { profile: st.profile, tracker: st.tracker, savedJobs: st.savedJobs, custom: st.custom, edits: st.edits, hidden } };
}

// ------------------------------------------------------------------ main
const STARTED = now();
// One writer at a time: a `--run` process holds data/run.lock; the server waits for it, and `--run` hands the task to a running server.
const LOCK = path.join(DATA, 'run.lock');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const lockHolder = () => { try { const pid = +fs.readFileSync(LOCK, 'utf8'); return pid && pid !== process.pid && alive(pid) ? pid : 0; } catch { return 0; } };
const reload = () => { Object.assign(live, readJson(F.live, live)); Object.assign(state, readJson(F.state, state)); Object.assign(archive, readJson(F.archive, archive)); Object.assign(saved, readJson(F.saved, saved)); seedArchive(); LIVE_CACHE = ARCH_CACHE = null; purgeExcluded(); mergeDuplicates(); };
const runOnce = process.argv.indexOf('--run');
if (runOnce > -1) {
  const name = process.argv[runOnce + 1]; const t = TASKS.find((x) => x.name === name);
  if (!t) { console.error('tasks: ' + TASKS.map((x) => x.name).join(', ')); process.exit(1); }
  const viaServer = await fetch(`http://127.0.0.1:${PORT}/api/run/${name}`, { method: 'POST' }).then((r) => r.ok, () => false);
  if (viaServer) { console.log(`The find_nemo server is running, so "${name}" was queued there. Watch it in the app (status pill) or the log.`); process.exit(0); }
  if (lockHolder()) { console.error(`another --run (pid ${lockHolder()}) is using the data files; try again when it finishes`); process.exit(1); }
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(LOCK, String(process.pid));
  const unlock = () => { try { if (+fs.readFileSync(LOCK, 'utf8') === process.pid) fs.unlinkSync(LOCK); } catch { } };
  const t0 = Date.now();
  t.run(ctx).then((r) => { state.runs[name] = { startedAt: new Date(t0).toISOString(), finishedAt: now(), ok: true, result: r }; save(); unlock(); console.log(JSON.stringify(r, null, 1)); process.exit(0); })
    .catch((e) => { unlock(); console.error(e); process.exit(1); });
} else {
  // started twice (a launcher while the background service runs): open the running one instead of failing on the port
  const already = await fetch(`http://127.0.0.1:${PORT}/api/status`, { signal: AbortSignal.timeout(2000) }).then((r) => (r.ok ? r.json() : null)).then((j) => !!j?.server, () => false);
  if (already) { console.log(`Find Nemo is already running → ${APP_URL}`); if (OPEN) openBrowser(APP_URL); process.exit(0); }
  fs.mkdirSync(DATA, { recursive: true });
  while (lockHolder()) { console.log(`waiting for --run (pid ${lockHolder()}) to finish…`); await new Promise((r) => setTimeout(r, 5000)); }
  reload();
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error(`Port ${PORT} is already used by another program. Start Find Nemo on a free port by setting the PORT environment variable, e.g. PORT=8788.`);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    log(`find_nemo is running → http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (${BASE.companies.length} base + ${live.discovered.length} discovered companies, ${live.jobs.length} live jobs)`);
    if (OPEN) { openBrowser(APP_URL); console.log(`\nFind Nemo is open in your browser at ${APP_URL}\nKeep this window open while you use it. Close it, or press Ctrl+C, to stop.\n`); }
  });
  setTimeout(due, 15000); setInterval(due, 60000);
  const bye = () => { log('shutting down'); try { writeJson(F.live, live); writeJson(F.state, state); writeJson(F.archive, archive); writeJson(F.saved, saved); } catch { } process.exit(0); };
  process.on('SIGTERM', bye); process.on('SIGINT', bye);
}
