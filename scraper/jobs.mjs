// Job scrapers: public ATS boards (Greenhouse / Ashby / Lever / SmartRecruiters) and LinkedIn's public job search.
import { http, pool, jina, levelFromTitle, RELEVANT_TITLE, nameKey, now } from './lib.mjs';
import '../site/match.js';
const M = globalThis.NemoMatch;

// What the person running this server wants, from their profile (data/store.json): their country and the titles/skills to look for.
const ENGINEERING = /\b(engineer\w*|developer|scientist|research\w*|programmer|architect|analyst|devops|sre|software|hardware|firmware|data)\b/i;
export function wants(ctx) {
  const p = M.normalizeProfile(ctx.store()?.profile);
  const home = M.homeRe(p);
  const isHome = (loc) => !!home && home.test(loc || '');
  return {
    p, isHome,
    scope: (loc) => (isHome(loc) ? 'home' : 'global'),
    // in the domain (AI/robotics), or a title the profile asks for
    relevant: (title) => RELEVANT_TITLE.test(title) || M.titleWanted(title, p),
    // keep a posting if it's relevant, or an engineering role in your own country
    keep: (title, loc) => RELEVANT_TITLE.test(title) || M.titleWanted(title, p) || (isHome(loc) && ENGINEERING.test(title)),
  };
}

export const ATS_API = {
  greenhouse: async (slug) => {
    const d = await http(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`);
    return { company: d.jobs?.[0]?.company_name || '', jobs: d.jobs.map((j) => ({ title: j.title, location: j.location?.name || '', team: '', url: j.absolute_url, posted: j.first_published || j.updated_at, comp: '' })) };
  },
  ashby: async (slug) => {
    const d = await http(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
    return { company: '', jobs: d.jobs.filter((j) => j.isListed !== false).map((j) => ({ title: j.title, location: j.location || (j.isRemote ? 'Remote' : ''), team: [j.department, j.team].filter(Boolean).join(' / '), url: j.jobUrl || j.applyUrl, posted: j.publishedAt, comp: j.compensation?.compensationTierSummary || '' })) };
  },
  lever: async (slug, host = 'api.lever.co') => {
    const d = await http(`https://${host}/v0/postings/${encodeURIComponent(slug)}?mode=json`);
    return { company: '', jobs: d.map((j) => ({ title: j.text, location: j.categories?.location || '', team: j.categories?.team || '', url: j.hostedUrl, posted: j.createdAt ? new Date(j.createdAt).toISOString() : '', comp: '' })) };
  },
  'lever-eu': (slug) => ATS_API.lever(slug, 'api.eu.lever.co'),
  smartrecruiters: async (slug) => {
    const d = await http(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=100`);
    return { company: d.content?.[0]?.company?.name || '', jobs: d.content.map((j) => ({ title: j.name, location: [j.location?.city, j.location?.country?.toUpperCase()].filter(Boolean).join(', ') + (j.location?.remote ? ' (Remote)' : ''), team: j.department?.label || '', url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`, posted: j.releasedDate, comp: '' })) };
  },
};
export async function fetchBoard(ats) {
  const [p, slug] = String(ats).split(':');
  if (!ATS_API[p] || !slug) throw new Error('unknown board ' + ats);
  return ATS_API[p](slug);
}

const stamp = (state, key) => { const t = now(); state.seen[key] ||= t; return { firstSeen: state.seen[key], lastSeen: t }; };

// Openings from every company that has a known job board. Keeps AI/robotics roles, roles your profile asks for,
// and engineering roles in your country.
export async function runAtsJobs(ctx) {
  const W = wants(ctx);
  const companies = ctx.allCompanies().filter((c) => c.ats);
  const jobs = []; const failed = []; const fetched = new Set();
  await pool(companies, 6, async (c) => {
    try {
      const { jobs: list } = await fetchBoard(c.ats); fetched.add(c.id);
      for (const j of list) {
        if (!W.keep(j.title + ' ' + j.team, j.location)) continue;
        const relevant = W.relevant(j.title + ' ' + j.team);
        const key = 'ats:' + j.url;
        jobs.push({ ...j, key, source: 'ats', ats: c.ats, company: c.name, companyId: c.id, levels: levelFromTitle(j.title), scope: W.scope(j.location), status: 'Open', relevant, ...stamp(ctx.state, key) });
      }
    } catch (e) { failed.push(`${c.name} (${e.message})`); }
  });
  ctx.live.jobs = [...ctx.live.jobs.filter((j) => j.source !== 'ats'), ...jobs];
  const arch = archiveJobs(ctx.archive, jobs, (a) => a.source === 'ats' && fetched.has(a.companyId));
  return { ...arch, boards: companies.length, failed: failed.length, failedList: failed.slice(0, 20), jobs: jobs.length, relevant: jobs.filter((j) => j.relevant).length, inMyCountry: jobs.filter((j) => j.scope === 'home').length };
}

// ---------- LinkedIn public job search (via Jina reader; LinkedIn rate-limits direct requests) ----------
// The searches come from your profile: your own list if you set one, otherwise your target roles in your country + remote.
export const linkedInQueries = (ctx) => M.deriveSearches(ctx.store()?.profile);
export function parseLinkedIn(md) {
  return md.split(/\n\*\s+\[/).slice(1).map((chunk) => {
    const tm = chunk.match(/^([^\]]+)\]\((https?:\/\/[^)\s]+)\)/); if (!tm) return null;
    const cm = chunk.match(/####\s*\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/) || chunk.match(/####\s*([^\n]+)/);
    const after = chunk.split(/####[^\n]*\n/)[1] || '';
    const line = after.split('\n').map((s) => s.trim()).find(Boolean) || '';
    const parts = line.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    const posted = parts.find((p) => /ago$/i.test(p)) || '';
    return { title: tm[1].trim(), url: tm[2].split('?')[0], company: cm ? cm[1].trim() : '', companyLinkedIn: cm && cm[2] ? cm[2].split('?')[0].replace(/^https:\/\/\w+\.linkedin/, 'https://www.linkedin') : '', location: parts[0] || '', posted, flags: parts.filter((p) => p !== parts[0] && p !== posted).join(' · ') };
  }).filter(Boolean);
}
// "3 weeks ago" -> approximate ISO date
export function agoToDate(s) {
  const m = String(s).match(/(\d+)\s+(minute|hour|day|week|month|year)/i); if (!m) return '';
  const mult = { minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 }[m[2].toLowerCase()];
  return new Date(Date.now() - +m[1] * mult).toISOString();
}
export async function runLinkedIn(ctx) {
  const byName = ctx.companyNameIndex(); const W = wants(ctx); const queries = linkedInQueries(ctx);
  const found = new Map(); let requests = 0, errors = 0;
  for (const { keywords: kw, location: loc = '', remote } of queries) {
    for (const start of [0, 10]) {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(kw)}&location=${encodeURIComponent(loc)}&f_TPR=r2592000${remote ? '&f_WT=2' : ''}&start=${start}`;
      let rows = [];
      try { requests++; rows = parseLinkedIn(await jina(url)); } catch (e) { errors++; ctx.log(`linkedin "${kw}" ${loc}: ${e.message}`); break; }
      for (const r of rows) {
        const key = 'li:' + r.url; if (found.has(key)) continue;
        const c = byName.get(nameKey(r.company));
        found.set(key, { ...r, key, source: 'linkedin', companyId: c?.id || '', scope: W.scope(r.location), levels: levelFromTitle(r.title), status: 'Open', team: r.flags, relevant: W.relevant(r.title), postedAt: agoToDate(r.posted), query: `${kw} · ${loc}`, ...stamp(ctx.state, key) });
      }
      if (rows.length < 10) break;
    }
  }
  // keep LinkedIn posts seen in the last 30 days (a query may not return a still-open post every time)
  const cutoff = Date.now() - 30 * 864e5;
  const old = ctx.live.jobs.filter((j) => j.source === 'linkedin' && !found.has(j.key) && Date.parse(j.lastSeen) > cutoff);
  ctx.live.jobs = [...ctx.live.jobs.filter((j) => j.source !== 'linkedin'), ...found.values(), ...old];
  // LinkedIn has no "closed" signal: a post not seen for 30 days is marked closed in the archive (it is never deleted)
  const arch = archiveJobs(ctx.archive, [...found.values()], (a) => a.source === 'linkedin' && Date.parse(a.lastSeen) < cutoff);
  return { ...arch, queries: queries.length, requests, errors, newPosts: found.size, kept: old.length };
}

// ---------- permanent archive: every posting ever seen, never deleted ----------
const ARCHIVE_FIELDS = ['key', 'title', 'company', 'companyId', 'companyLinkedIn', 'location', 'url', 'source', 'ats', 'team', 'comp', 'levels', 'scope', 'relevant', 'posted', 'postedAt', 'query', 'firstSeen'];
// `closable(archived)` says which archived open jobs this run was able to check; those not seen now are marked Closed.
export function archiveJobs(archive, jobs, closable = () => false) {
  const t = now(); const seen = new Set(); let added = 0, reopened = 0, closed = 0;
  for (const j of jobs) {
    seen.add(j.key);
    const prev = archive.jobs[j.key];
    const rec = Object.fromEntries(ARCHIVE_FIELDS.filter((k) => j[k] !== undefined && j[k] !== '').map((k) => [k, j[k]]));
    if (!prev) added++; else if (prev.status === 'Closed') reopened++;
    archive.jobs[j.key] = { ...prev, ...rec, firstSeen: prev?.firstSeen || j.firstSeen || t, lastSeen: t, status: 'Open', closedAt: undefined };
  }
  for (const a of Object.values(archive.jobs)) if (a.status === 'Open' && !seen.has(a.key) && closable(a)) { a.status = 'Closed'; a.closedAt = t; closed++; }
  archive.updatedAt = t;
  return { archived: Object.keys(archive.jobs).length, archiveAdded: added, archiveClosed: closed, archiveReopened: reopened };
}

// ---------- full posting text, kept for saved jobs so they stay readable after the posting is removed ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', bull: '•' };
export function htmlToText(html) {
  let s = String(html || '');
  if (/&lt;\w/.test(s)) s = s.replace(/&(lt|gt|amp|quot|#39);/g, (m, e) => ENT[e]); // Greenhouse double-escapes
  return s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>/gi, '\n• ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|ul|ol|li|tr|section)>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&(#?\w+);/g, (m, e) => ENT[e] ?? (e[0] === '#' ? String.fromCharCode(+e.slice(1).replace(/^x/, '0x')) : m))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
}
const boardMemo = new Map(); // one fetch per board per run
const rawBoard = (url) => { if (!boardMemo.has(url)) boardMemo.set(url, http(url, { timeout: 30000 }).catch((e) => { boardMemo.delete(url); throw e; })); return boardMemo.get(url); };
export function clearBoardMemo() { boardMemo.clear(); }
export async function fetchDescription(j) {
  const cap = (t) => String(t || '').trim().slice(0, 20000);
  const [prov, slug] = String(j.ats || '').split(':');
  if (j.source === 'linkedin') {
    const id = (String(j.url).match(/(\d{6,})\/?$/) || [])[1]; if (!id) throw new Error('no LinkedIn job id');
    const md = await jina(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`);
    const body = md.split('Markdown Content:').pop().replace(/\[(Apply|Sign in|Join now|Show more|Show less|Report this job)[^\]]*\]\([^)]*\)/gi, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '');
    const cut = body.search(/\n(Seniority level|Similar jobs|People also viewed|Referrals increase)/i);
    const text = cap(cut > 200 ? body.slice(0, cut) : body);
    if (text.length < 80) throw new Error('posting text not available (maybe removed)');
    return text;
  }
  if (prov === 'greenhouse') {
    const id = (String(j.url).match(/jobs\/(\d+)|gh_jid=(\d+)/) || []).slice(1).find(Boolean); if (!id) throw new Error('no Greenhouse job id');
    const d = await http(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs/${id}`);
    return cap(htmlToText(d.content));
  }
  if (prov === 'ashby') {
    const d = await rawBoard(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
    const x = d.jobs.find((y) => y.jobUrl === j.url || y.applyUrl === j.url); if (!x) throw new Error('posting no longer on the board');
    return cap(x.descriptionPlain || htmlToText(x.descriptionHtml));
  }
  if (prov === 'lever' || prov === 'lever-eu') {
    const d = await rawBoard(`https://${prov === 'lever' ? 'api.lever.co' : 'api.eu.lever.co'}/v0/postings/${encodeURIComponent(slug)}?mode=json`);
    const x = d.find((y) => y.hostedUrl === j.url); if (!x) throw new Error('posting no longer on the board');
    return cap([x.descriptionPlain, ...(x.lists || []).map((l) => `${l.text}\n${htmlToText(l.content)}`), x.additionalPlain].filter(Boolean).join('\n\n'));
  }
  if (prov === 'smartrecruiters') {
    const id = String(j.url).split('/').pop();
    const d = await http(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings/${encodeURIComponent(id)}`);
    const sec = d.jobAd?.sections || {};
    return cap(['jobDescription', 'qualifications', 'additionalInformation', 'companyDescription'].map((k) => sec[k] && `${sec[k].title || ''}\n${htmlToText(sec[k].text)}`).filter(Boolean).join('\n\n'));
  }
  throw new Error('no text source for this posting');
}
