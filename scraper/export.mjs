// Export everything the app knows as JSON, NDJSON or CSV: companies, jobs, the archive, saved matches, the tracker
// and the profile. Used by GET /api/export/<dataset> in server.mjs. Pure functions: they take the data, never read files.
import '../site/match.js';
const M = globalThis.NemoMatch;

export const DATASETS = {
  companies: 'Every company: seed database, discovered, added by you, plus your match score and tracker status',
  jobs: 'Open jobs the server knows right now, with your match score',
  archive: 'Every relevant posting ever seen, including closed ones',
  'saved-jobs': 'Jobs saved for you (auto-saved matches and the ones you starred), with the posting text',
  'saved-companies': 'Companies auto-saved for you, with the snapshot taken when they were saved',
  tracker: 'Your application tracker: companies and jobs with status, follow-up, contact and notes',
  profile: 'Your profile (JSON only)',
  all: 'Everything above in one JSON file (JSON only)',
};
const JSON_ONLY = new Set(['profile', 'all']);

const list = (v) => (Array.isArray(v) ? v.join('; ') : v ?? '');
const when = (...xs) => xs.find((x) => x) || '';

// src: { companies, jobs, archive, saved, store, focusRules }
export function buildExport(name, src, opts = {}) {
  if (!DATASETS[name]) throw Object.assign(new Error(`unknown dataset "${name}"; try one of: ${Object.keys(DATASETS).join(', ')}`), { status: 404 });
  const store = src.store || {};
  const p = M.normalizeProfile(store.profile); const scored = M.hasProfile(p);
  const tracker = store.tracker || {}; const mine = store.savedJobs || {};
  const byId = new Map(src.companies.map((c) => [c.id, c]));
  const coScore = (c) => (scored ? M.scoreCompany(c, p) : null);
  const jobScore = (j) => (scored ? M.scoreJob(j, p, byId.get(j.companyId), src.focusRules) : null);
  // ?matched=1 means "at or above the thresholds in your profile"; ?min=N sets your own
  const min = opts.min != null ? opts.min : opts.matched ? (/compan/.test(name) ? p.minCompany : p.minJob) : null;
  const keep = (score, at) => (min == null || (score ?? -1) >= min) && (!opts.since || (at && at >= opts.since));

  const companyRow = (c) => {
    const m = coScore(c); const t = tracker[c.id] || {}; const auto = src.saved?.companies?.[c.id];
    return { id: c.id, name: c.name, country: c.country || '', hq: c.hq || '', region: c.region || '', sector: c.sector || '', fields: list(c.fields), focus: list(c.focus),
      relevance: c.relevance || '', hiring: c.hiring || '', visa: c.visa || '', juniorFriendly: c.junior ? 'yes' : '', website: c.website || '', careersUrl: c.careersUrl || '', jobBoard: c.ats || '',
      source: c.custom ? 'Added by me' : c.discovered ? c.discovered.source : 'Curated database', discoveredAt: c.discovered?.at || '',
      match: m ? m.score : '', matchReasons: m ? list(m.reasons) : '', autoSaved: auto ? auto.savedAt : '',
      trackerStatus: t.status || '', starred: t.starred ? 'yes' : '', followUp: t.followUp || '', contact: t.contact || '', notes: t.notes || '', summary: c.summary || '' };
  };
  const jobRow = (j) => {
    const m = jobScore(j); const s = src.saved?.jobs?.[j.key];
    return { key: j.key, title: j.title, company: j.company, companyId: j.companyId || '', location: j.location || '', source: j.source, alsoOn: list(j.alsoOn),
      levels: list(j.levels), team: j.team || '', comp: j.comp || '', posted: when(j.postedAt, typeof j.posted === 'string' ? j.posted : ''), firstSeen: j.firstSeen || '', lastSeen: j.lastSeen || '',
      status: j.status || 'Open', closedAt: j.closedAt || '', url: j.url || '', match: m ? m.score : '', matchReasons: m ? list(m.reasons) : '',
      saved: s ? (s.auto ? 'auto' : 'me') : mine[j.key] ? 'me' : '', myStatus: mine[j.key]?.status || '' };
  };

  let rows;
  switch (name) {
    case 'companies': rows = src.companies.map(companyRow).filter((r) => keep(r.match === '' ? null : r.match, r.discoveredAt || null)); break;
    case 'jobs': rows = src.jobs.map(jobRow).filter((r) => keep(r.match === '' ? null : r.match, r.firstSeen)); break;
    case 'archive': rows = Object.values(src.archive?.jobs || {}).map(jobRow).filter((r) => keep(r.match === '' ? null : r.match, r.firstSeen)); break;
    case 'saved-jobs': {
      const keys = [...new Set([...Object.keys(src.saved?.jobs || {}), ...Object.keys(mine)])];
      rows = keys.map((k) => {
        const s = src.saved?.jobs?.[k]; const me = mine[k]; const j = { ...(s?.job || {}), ...(me || {}) };
        return { key: k, title: j.title || '', company: j.company || '', location: j.location || '', url: j.url || '', source: j.source || '', savedAt: when(s?.savedAt, me?.savedAt),
          savedBy: s?.auto && !me ? 'auto' : 'me', match: s?.score ?? '', matchReasons: list(s?.reasons), postingStatus: s?.status || '', closedAt: s?.closedAt || '',
          myStatus: me?.status || '', descriptionSavedAt: s?.descFetchedAt || '', description: s?.description || '' };
      }).filter((r) => keep(r.match === '' ? null : r.match, r.savedAt));
      break;
    }
    case 'saved-companies':
      rows = Object.values(src.saved?.companies || {}).map((x) => { const c = byId.get(x.id) || x.snapshot || {}; return { ...companyRow({ id: x.id, ...c }), match: x.score ?? '', matchReasons: list(x.reasons), autoSaved: x.savedAt }; })
        .filter((r) => keep(r.match === '' ? null : r.match, r.autoSaved));
      break;
    case 'tracker': {
      rows = Object.entries(tracker).map(([id, t]) => { const c = byId.get(id) || {}; return { type: 'company', id, name: c.name || id, company: c.name || id, location: c.hq || c.country || '', status: t.status || (t.starred ? 'Starred' : ''), starred: t.starred ? 'yes' : '', followUp: t.followUp || '', contact: t.contact || '', notes: t.notes || '', url: c.careersUrl || c.website || '', updatedAt: t.updatedAt || '' }; });
      for (const j of Object.values(mine)) rows.push({ type: 'job', id: j.key, name: j.title || '', company: j.company || '', location: j.location || '', status: j.status || 'To apply', starred: '', followUp: '', contact: '', notes: j.notes || '', url: j.url || '', updatedAt: j.savedAt || '' });
      rows = rows.filter((r) => keep(null, r.updatedAt));
      break;
    }
    case 'profile': return { json: { profile: store.profile || null } };
    case 'all': {
      const sub = (n) => buildExport(n, src, {}).rows;
      return { json: { app: 'find-nemo', exportedAt: new Date().toISOString(), profile: store.profile || null, tracker, savedJobsByMe: mine, customCompanies: store.custom || [], edits: store.edits || {}, hidden: store.hidden || {},
        companies: sub('companies'), jobs: sub('jobs'), archive: sub('archive'), savedJobs: sub('saved-jobs'), savedCompanies: sub('saved-companies') } };
    }
  }
  if (opts.limit) rows = rows.slice(0, opts.limit);
  return { rows };
}

export const csvCell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
export function toCsv(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
}

// -> { body, type, filename } for a dataset in a format (json | ndjson | csv)
export function renderExport(name, format, src, opts = {}) {
  format = format || 'json';
  if (!['json', 'ndjson', 'csv'].includes(format)) throw Object.assign(new Error('format must be json, ndjson or csv'), { status: 400 });
  if (format !== 'json' && JSON_ONLY.has(name)) throw Object.assign(new Error(`"${name}" is only available as JSON`), { status: 400 });
  const out = buildExport(name, src, opts);
  const day = new Date().toISOString().slice(0, 10); const filename = `find-nemo-${name}-${day}.${format === 'ndjson' ? 'ndjson' : format}`;
  if (out.json) return { body: JSON.stringify(out.json, null, opts.pretty ? 2 : 0), type: 'application/json', filename };
  if (format === 'csv') return { body: toCsv(out.rows), type: 'text/csv; charset=utf-8', filename };
  if (format === 'ndjson') return { body: out.rows.map((r) => JSON.stringify(r)).join('\n') + (out.rows.length ? '\n' : ''), type: 'application/x-ndjson', filename };
  return { body: JSON.stringify({ dataset: name, exportedAt: new Date().toISOString(), count: out.rows.length, items: out.rows }, null, opts.pretty ? 2 : 0), type: 'application/json', filename };
}
