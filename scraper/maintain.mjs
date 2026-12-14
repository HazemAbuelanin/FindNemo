// Maintenance: find job boards for companies that lack one, and check that websites / careers links still work.
import { http, pool, nameKey, uniq, now, BROWSER_UA } from './lib.mjs';
import { ATS_API } from './jobs.mjs';

function slugsFor(c) {
  const clean = c.name.toLowerCase().replace(/\(.*?\)/g, '').replace(/&/g, 'and').replace(/[^a-z0-9\s-]/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const core = words.filter((w) => !['inc', 'ltd', 'llc', 'gmbh', 'egypt', 'technologies', 'technology', 'the', 'group', 'and', 'sae', 'co'].includes(w));
  return uniq([c.slugHint, core.join(''), core.join('-'), words.join('')]).filter((s) => s && s.length >= 3).slice(0, 3);
}
// A board is accepted only when the slug is the company's own name, and when the provider reports a company name, it must match.
async function probeCompany(c) {
  for (const slug of slugsFor(c)) {
    for (const p of Object.keys(ATS_API)) {
      try {
        const r = await ATS_API[p](slug);
        if (!r.jobs.length) continue;
        if (r.company && !nameKey(r.company).includes(nameKey(c.name).slice(0, 5)) && !nameKey(c.name).includes(nameKey(r.company).slice(0, 5))) continue;
        return { ats: `${p}:${slug}`, jobs: r.jobs.length };
      } catch { /* 404 = no board under that slug */ }
    }
  }
  return null;
}
export async function runAtsProbe(ctx, { batch = 40, retryDays = 30 } = {}) {
  const tried = (ctx.state.probe ||= {});
  const cutoff = Date.now() - retryDays * 864e5;
  const todo = ctx.allCompanies().filter((c) => !c.ats && !c.custom && (!tried[c.id] || Date.parse(tried[c.id]) < cutoff))
    .sort((a, b) => (b.hiring === 'Actively hiring') - (a.hiring === 'Actively hiring') || (a.relevance === 'Core' ? -1 : 1)).slice(0, batch);
  const found = [];
  await pool(todo, 4, async (c) => {
    tried[c.id] = now();
    const r = await probeCompany(c);
    if (r) { ctx.patch(c.id, { ats: r.ats }); found.push(`${c.name} → ${r.ats} (${r.jobs})`); }
  });
  const remaining = ctx.allCompanies().filter((c) => !c.ats && !c.custom && (!tried[c.id] || Date.parse(tried[c.id]) < cutoff)).length;
  return { checked: todo.length, found: found.length, foundList: found, remaining };
}

// Link health. A link is marked dead only after two failed checks in a row (DNS failure, 404, 410).
export async function runLinkCheck(ctx) {
  const fails = (ctx.state.linkFails ||= {});
  const targets = [];
  for (const c of ctx.allCompanies()) for (const f of ['website', 'careersUrl']) if (c[f] && /^https?:/.test(c[f])) targets.push([c, f, c[f]]);
  let ok = 0, dead = 0, blocked = 0;
  await pool(targets, 16, async ([c, f, url]) => {
    let status;
    try { const r = await http(url, { as: 'head', ua: BROWSER_UA, timeout: 15000, retries: 0, headers: { accept: 'text/html,*/*' } }); status = r.status; }
    catch (e) { status = e.status || (e.cause?.code === 'ENOTFOUND' || e.cause?.code === 'EAI_AGAIN' ? 'dns' : 'error'); }
    const isDead = status === 404 || status === 410 || status === 'dns';
    if (isDead) fails[url] = (fails[url] || 0) + 1; else delete fails[url];
    const health = isDead && fails[url] >= 2 ? 'dead' : typeof status === 'number' && status < 400 ? 'ok' : 'unverified';
    if (health === 'dead') dead++; else if (health === 'ok') ok++; else blocked++;
    ctx.patch(c.id, { linkHealth: { ...(ctx.getPatch(c.id).linkHealth || {}), [f]: health, checkedAt: now() } });
  });
  return { links: targets.length, ok, dead, unverified: blocked };
}
