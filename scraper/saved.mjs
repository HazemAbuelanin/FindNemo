// Personal auto-save: scores companies and jobs against your profile (data/store.json → profile) and keeps every match
// in data/saved.json for good — with a full snapshot of the company and the posting text, so nothing disappears
// when a source drops it or an employer takes a posting down.
import { execFile } from 'node:child_process';
import { FOCUS_RULES, now } from './lib.mjs';
import { fetchDescription, clearBoardMemo } from './jobs.mjs';
import '../site/match.js';
const M = globalThis.NemoMatch;

export const EMPTY_SAVED = () => ({ companies: {}, jobs: {}, dismissed: { companies: {}, jobs: {} }, lastMatchAt: null, profileKey: '' });
export const profileKey = (p) => JSON.stringify(p || {});

const JOB_KEEP = ['key', 'title', 'company', 'companyId', 'location', 'url', 'source', 'ats', 'team', 'comp', 'levels', 'scope', 'relevant', 'posted', 'postedAt', 'firstSeen'];
const pickJob = (j) => Object.fromEntries(JOB_KEEP.filter((k) => j[k] !== undefined && j[k] !== '').map((k) => [k, j[k]]));
const SNAP_DROP = new Set(['profiles', 'sourceIds', '_doc']);
const snapshot = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => !SNAP_DROP.has(k)));

export async function runMatch(ctx) {
  const store = ctx.store() || {};
  const p = M.normalizeProfile(store.profile);
  const saved = ctx.saved; const t = now();
  const manual = store.savedJobs || {};
  let newCompanies = [], newJobs = [];
  const all = ctx.allCompanies(); const byId = new Map(all.map((c) => [c.id, c]));

  if (M.hasProfile(p)) {
    // companies: any company found automatically (they can drop out of their source later, so they're the ones worth snapshotting)
    if (p.autoCompanies) for (const c of all) {
      if (!c.discovered) continue;
      const prev = saved.companies[c.id];
      if (prev) { prev.snapshot = snapshot(c); continue; } // keep the latest details
      if (saved.dismissed.companies[c.id] || store.tracker?.[c.id]?.status) continue;
      const m = M.scoreCompany(c, p);
      if (m && m.score >= p.minCompany) { saved.companies[c.id] = { id: c.id, savedAt: t, score: m.score, reasons: m.reasons, auto: true, snapshot: snapshot(c) }; newCompanies.push(c.name); }
    }
    // jobs: every open job the server knows
    if (p.autoJobs) for (const j of ctx.live.jobs) {
      if (saved.jobs[j.key] || saved.dismissed.jobs[j.key]) continue;
      const m = M.scoreJob(j, p, byId.get(j.companyId), FOCUS_RULES);
      if (m && m.score >= p.minJob) { saved.jobs[j.key] = { key: j.key, savedAt: t, score: m.score, reasons: m.reasons, auto: true, job: pickJob(j) }; newJobs.push(`${j.title} — ${j.company}`); }
    }
  }
  // jobs you starred in the app get the same treatment (posting text + open/closed tracking)
  for (const [k, mj] of Object.entries(manual)) {
    const a = ctx.archive.jobs[k];
    if (!saved.jobs[k]) saved.jobs[k] = { key: k, savedAt: t, auto: false, job: pickJob({ ...mj, ...(a || {}) }) };
    else saved.jobs[k].manual = true;
  }
  for (const s of Object.values(saved.jobs)) {
    if (!s.auto && !manual[s.key]) { if (!s.description) delete saved.jobs[s.key]; else s.manual = false; continue; } // un-starred: keep the text only if we already have it
    if (manual[s.key]) s.manual = true;
    const a = ctx.archive.jobs[s.key];
    if (a) { s.status = a.status; s.closedAt = a.closedAt; s.lastSeen = a.lastSeen; }
    else if (s.job?.source === 'curated') s.status = 'Curated';
  }
  saved.lastMatchAt = t; saved.profileKey = profileKey(store.profile);
  if (p.notify && (newCompanies.length || newJobs.length)) notify(newCompanies, newJobs);
  if (newCompanies.length || newJobs.length) ctx.log(`★ auto-saved ${newJobs.length} job(s), ${newCompanies.length} company(ies)` + (newJobs.length ? ': ' + newJobs.slice(0, 3).join('; ') : ''));
  return { profile: M.hasProfile(p), newCompanies: newCompanies.length, newJobs: newJobs.length, savedCompanies: Object.keys(saved.companies).length, savedJobs: Object.keys(saved.jobs).length };
}

// Fetch and keep the full text of saved jobs (LinkedIn goes through the rate-limited reader, so fewer per run).
export async function runDescribe(ctx, { max = 30, maxLinkedIn = 10 } = {}) {
  clearBoardMemo();
  const todo = Object.values(ctx.saved.jobs).filter((s) => !s.description && s.job && s.job.source !== 'curated' && (s.descTries || 0) < 3 && s.status !== 'Closed')
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  let ok = 0, failed = 0, li = 0, n = 0;
  const atsOf = new Map(ctx.allCompanies().filter((c) => c.ats).map((c) => [c.id, c.ats]));
  for (const s of todo) {
    if (n >= max) break;
    if (s.job.source === 'linkedin' && li >= maxLinkedIn) continue;
    n++; if (s.job.source === 'linkedin') li++;
    if (s.job.source === 'ats' && !s.job.ats) s.job.ats = atsOf.get(s.job.companyId) || '';
    try { s.description = await fetchDescription(s.job); s.descFetchedAt = now(); delete s.descError; ok++; }
    catch (e) { s.descTries = (s.descTries || 0) + 1; s.descError = e.message; failed++; }
  }
  return { fetched: ok, failed, waiting: todo.length - n };
}

function notify(companies, jobs) {
  const title = `Find Nemo: ${[jobs.length && `${jobs.length} new matching job${jobs.length > 1 ? 's' : ''}`, companies.length && `${companies.length} new compan${companies.length > 1 ? 'ies' : 'y'}`].filter(Boolean).join(', ')}`;
  const body = [...jobs.slice(0, 4), ...companies.slice(0, 2)].join('\n');
  // Linux (notify-send) and macOS (osascript); elsewhere the log and the app show new matches
  if (process.platform === 'darwin') execFile('osascript', ['-e', `display notification ${JSON.stringify(body.replace(/\n/g, ' · '))} with title ${JSON.stringify(title)}`], () => {});
  else if (process.platform === 'linux') execFile('notify-send', ['-a', 'Find Nemo', '-i', 'applications-science', title, body], () => {});
}
