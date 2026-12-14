// Job scrapers: public ATS boards (Greenhouse / Ashby / Lever / SmartRecruiters) and LinkedIn's public job search.
import { http, pool, jina, levelFromTitle, isEgyptText, isMenaText, RELEVANT_TITLE, nameKey, now } from './lib.mjs';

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

// Openings from every company that has a known job board. Keeps AI/robotics roles plus anything located in Egypt / MENA.
export async function runAtsJobs(ctx) {
  const companies = ctx.allCompanies().filter((c) => c.ats);
  const jobs = []; const failed = [];
  await pool(companies, 6, async (c) => {
    try {
      const { jobs: list } = await fetchBoard(c.ats);
      for (const j of list) {
        const relevant = RELEVANT_TITLE.test(j.title + ' ' + j.team);
        const mena = isMenaText(j.location);
        if (!relevant && !mena) continue;
        const key = 'ats:' + j.url;
        jobs.push({ ...j, key, source: 'ats', company: c.name, companyId: c.id, levels: levelFromTitle(j.title), scope: isEgyptText(j.location) ? 'egypt' : 'global', status: 'Open', relevant, ...stamp(ctx.state, key) });
      }
    } catch (e) { failed.push(`${c.name} (${e.message})`); }
  });
  ctx.live.jobs = [...ctx.live.jobs.filter((j) => j.source !== 'ats'), ...jobs];
  return { boards: companies.length, failed: failed.length, failedList: failed.slice(0, 20), jobs: jobs.length, relevant: jobs.filter((j) => j.relevant).length, egypt: jobs.filter((j) => j.scope === 'egypt').length };
}

// ---------- LinkedIn public job search (via Jina reader; LinkedIn rate-limits direct requests) ----------
export const LINKEDIN_QUERIES = [
  ['machine learning', 'Egypt'], ['computer vision', 'Egypt'], ['deep learning', 'Egypt'], ['artificial intelligence engineer', 'Egypt'],
  ['robotics', 'Egypt'], ['embedded software', 'Egypt'], ['data scientist', 'Egypt'], ['NLP', 'Egypt'], ['LLM', 'Egypt'],
  ['autonomous driving', 'Egypt'], ['ROS', 'Egypt'], ['FPGA', 'Egypt'], ['MLOps', 'Egypt'], ['AI intern', 'Egypt'],
  ['machine learning engineer', 'United Arab Emirates'], ['machine learning engineer', 'Saudi Arabia'], ['robotics engineer', 'United Arab Emirates'],
  ['robotics engineer', 'Saudi Arabia'], ['machine learning engineer', 'Worldwide', 'remote'], ['robotics software engineer', 'Worldwide', 'remote'],
];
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
  const byName = ctx.companyNameIndex();
  const found = new Map(); let requests = 0, errors = 0;
  for (const [kw, loc, remote] of LINKEDIN_QUERIES) {
    for (const start of [0, 10]) {
      const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(kw)}&location=${encodeURIComponent(loc)}&f_TPR=r2592000${remote ? '&f_WT=2' : ''}&start=${start}`;
      let rows = [];
      try { requests++; rows = parseLinkedIn(await jina(url)); } catch (e) { errors++; ctx.log(`linkedin "${kw}" ${loc}: ${e.message}`); break; }
      for (const r of rows) {
        const key = 'li:' + r.url; if (found.has(key)) continue;
        const c = byName.get(nameKey(r.company));
        found.set(key, { ...r, key, source: 'linkedin', companyId: c?.id || '', scope: isEgyptText(r.location) ? 'egypt' : 'global', levels: levelFromTitle(r.title), status: 'Open', team: r.flags, relevant: RELEVANT_TITLE.test(r.title), postedAt: agoToDate(r.posted), query: `${kw} · ${loc}`, ...stamp(ctx.state, key) });
      }
      if (rows.length < 10) break;
    }
  }
  // keep LinkedIn posts seen in the last 30 days (a query may not return a still-open post every time)
  const cutoff = Date.now() - 30 * 864e5;
  const old = ctx.live.jobs.filter((j) => j.source === 'linkedin' && !found.has(j.key) && Date.parse(j.lastSeen) > cutoff);
  ctx.live.jobs = [...ctx.live.jobs.filter((j) => j.source !== 'linkedin'), ...found.values(), ...old];
  return { queries: LINKEDIN_QUERIES.length, requests, errors, newPosts: found.size, kept: old.length };
}
