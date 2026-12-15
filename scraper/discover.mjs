// Grows the database with new companies from three sources:
//  1. Hiring signal — companies posting relevant jobs on LinkedIn (from your profile's searches) that aren't in the DB yet
//  2. Y Combinator — active YC companies in robotics, hardware, vision, drones, chips, aerospace, autonomy + larger AI companies
//  3. Wikidata — notable robotics/AI/ML/vision companies worldwide and tech companies in your country (from your profile)
import { http, webSearch, readSite, nameKey, slugify, hostOf, uniq, now, classifySector, detectFocus, countryFrom, REGION_OF, RELEVANT_TITLE, RECRUITER, SOCIAL_OR_AGGREGATOR, BROWSER_UA } from './lib.mjs';
import '../site/match.js';
const M = globalThis.NemoMatch;
// Your country (profile → home). The seed data marks Egyptian companies with scope "egypt"; others are "global".
function homeOf(ctx) {
  const p = M.normalizeProfile(ctx.store()?.profile); const re = M.homeRe(p); const country = p.home.country || '';
  return { country, re, test: (t) => !!re && re.test(t || ''), scope: (isHome) => (isHome && /^egypt$/i.test(country) ? 'egypt' : 'global') };
}

const EG_AREAS = [
  ['West Cairo & Giza', /smart village|giza|october|zayed|dokki|mohandess|abou rawash/i], ['East Cairo', /new cairo|maadi|heliopolis|nasr city|settlement|new capital|qesm el maadi/i],
  ['Alexandria & Borg El Arab', /alex|borg/i], ['Eastern Industrial Belt', /10th|ramadan|badr|obour|suez|ismailia|port said/i],
  ['Delta & Upper Egypt', /mansoura|tanta|assiut|aswan|damietta|zagazig|minya|sohag|luxor|kafr|benha/i], ['Remote / Nationwide', /remote/i], ['Cairo (central / unspecified)', /cairo/i],
];
const egArea = (t) => (EG_AREAS.find(([, re]) => re.test(t || '')) || ['Egypt (other)'])[0];

function company(base) {
  const scope = base.scope; const country = base.country || (scope === 'egypt' ? 'Egypt' : '');
  return {
    aliases: [], sourceIds: [], workTypes: [], teams: [], skills: [], jobTitles: [], notes: [], products: '', parentCountry: '', origin: '', area: '', activeRoles: '', ats: '', visa: '', junior: null, locations: '', industry: '',
    ...base, country, region: scope === 'egypt' ? 'Africa' : REGION_OF(country),
    area: scope === 'egypt' ? egArea(base.hq || base.locations) : '',
  };
}

// ---------------------------------------------------------------- 1. hiring signal
const DIRECTORY = /contactout|signalhire|lusha|forbes\.|searchapi|alion\.|theorg\.|owler\.|cbinsights|craft\.co|comparably|builtin|wellfound|angel\.co|ambitionbox|naukri|levels\.fyi|teal\.|jobs?\.|career|talent\.|hiring\.|zippia|simplyhired|ziprecruiter|monster\.|news|times|journal|press|wiki/i;
const LEGAL = /\b(group|holding|holdings|inc|llc|ltd|limited|co|corp|corporation|company|sae|s\.a\.e|gmbh|ag|plc|technologies|technology|tech|solutions|systems|software|labs?|ai|by|the|and|of|for|middle east|mena|egypt|international|global)\b/g;
export function domainMatches(name, url) {
  const host = hostOf(url).replace(/^www\./, '');
  const label = host.split('.').slice(0, -1).filter((p) => !/^(com|co|org|net|gov|edu)$/.test(p)).pop() || '';
  const L = label.replace(/[^a-z0-9]/g, '');
  if (L.length < 2) return false;
  const words = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9.]+/g, ' ').trim();
  const full = words.replace(/[^a-z0-9]/g, '');
  const core = words.replace(LEGAL, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const coreJoined = core.join('');
  const initials = words.split(/\s+/).map((w) => w[0]).join('');
  return L === full || L === coreJoined || (coreJoined.length >= 4 && (L.startsWith(coreJoined) || (coreJoined.length >= 6 && L.includes(coreJoined)))) || (L.length >= 4 && full.startsWith(L)) ||
    (core[0] && core[0].length >= 4 && L.startsWith(core[0])) || (initials.length >= 2 && L === initials);
}
export async function runHiringSignal(ctx, { maxEnrich = 12 } = {}) {
  const sig = (ctx.state.signal ||= {}); const home = homeOf(ctx);
  const known = ctx.knownIndex();
  for (const j of ctx.live.jobs.filter((x) => x.source === 'linkedin' && x.relevant && x.company)) {
    const k = nameKey(j.company); if (!k || k.length < 2) continue;
    if (known.names.has(k) && !sig[k]?.addedId) continue;
    const s = (sig[k] ||= { name: j.company, linkedin: j.companyLinkedIn || '', titles: [], locations: [], firstSeen: now() });
    s.titles = uniq([...s.titles, j.title]).slice(-15); s.locations = uniq([...s.locations, j.location]).slice(-8); s.lastSeen = now();
    if (j.companyLinkedIn) s.linkedin ||= j.companyLinkedIn;
  }
  const queue = Object.entries(sig).filter(([, s]) => !s.triedAt && !RECRUITER.test(s.name))
    .sort((a, b) => (home.test(b[1].locations.join()) - home.test(a[1].locations.join())) || b[1].titles.length - a[1].titles.length).slice(0, maxEnrich);
  let added = 0, skipped = 0;
  for (const [k, s] of queue) {
    s.triedAt = now();
    try {
      const local = home.test(s.locations.join(' '));
      const results = await webSearch(`"${s.name}" ${local ? home.country + ' ' : ''}company`);
      // The website must be the company's own domain: its registrable label has to match the name
      // (e.g. "Thndr" -> thndr.app, "Hitachi Rail" -> hitachirail.com, "SDG Group" -> sdggroup.com, but not contactout.com).
      const site = results.find((r) => !SOCIAL_OR_AGGREGATOR.test(r.url) && !DIRECTORY.test(hostOf(r.url)) && domainMatches(s.name, r.url));
      let info = null; if (site) { try { info = await readSite(new URL(site.url).origin); } catch { info = { description: site.snippet, careers: '', text: '' }; } }
      const text = [info?.description, info?.text?.slice(0, 1500), site?.snippet].join(' ');
      if (/recruit(ment|ing) (agency|firm|company)|staffing (agency|firm|company)|executive search|talent acquisition (agency|partner)/i.test(text)) { s.result = 'recruiter'; skipped++; continue; }
      const titles = s.titles.join('; ');
      const robotics = /robot|embedded|firmware|autonom|drone|uav|mechatron|ros\b|fpga|adas|autosar|perception/i.test(titles + text);
      const c = company({
        id: 'sig-' + slugify(s.name), name: s.name, scope: home.scope(local), hq: s.locations[0] || '', locations: s.locations.join(' · '),
        country: local ? home.country : countryFrom(s.locations[0]), fields: uniq([robotics ? 'robotics' : '', /\bai\b|machine learning|ml|deep learning|data scien|vision|nlp|llm|genai|neural/i.test(titles) ? 'ai' : '']),
        sector: classifySector([info?.description, site?.snippet, titles, titles, info?.text?.slice(0, 1500)].join(' '), { min: 2 }), focus: detectFocus(titles + ' ' + text), relevance: s.titles.length >= 2 ? 'Core' : 'Strong',
        hiring: 'Actively hiring', activeRoles: s.titles.slice(0, 6).join('; '), jobTitles: s.titles.slice(0, 8), junior: s.titles.some((t) => /intern|junior|graduate|entry/i.test(t)) || null,
        summary: (info?.description || '').trim() || `Hiring for: ${s.titles.slice(0, 4).join('; ')}`,
        website: site ? new URL(site.url).origin : s.linkedin, careersUrl: info?.careers || (s.linkedin ? s.linkedin.replace(/\/$/, '') + '/jobs' : ''),
        sources: ['signal'], profiles: [{ source: 'Hiring signal', tier: `Auto-discovered ${now().slice(0, 10)} from ${s.titles.length} relevant job post(s) on LinkedIn`, summary: info?.description || '' }],
        notes: [{ label: 'Why it was added', text: `Posted: ${s.titles.slice(0, 8).join('; ')} (${s.locations.slice(0, 3).join(' · ')})` }],
        discovered: { source: 'Hiring signal', at: now(), evidence: s.titles.length, linkedin: s.linkedin },
      });
      ctx.upsertDiscovered(c); s.addedId = c.id; s.result = 'added'; added++;
    } catch (e) { s.result = 'error: ' + e.message; ctx.log(`signal ${s.name}: ${e.message}`); }
  }
  // refresh evidence on already-added signal companies
  for (const s of Object.values(sig)) if (s.addedId) { const c = ctx.live.discovered.find((d) => d.id === s.addedId); if (c) { c.activeRoles = s.titles.slice(-6).join('; '); c.discovered.evidence = s.titles.length; c.relevance = s.titles.length >= 2 ? 'Core' : 'Strong'; } }
  return { candidates: Object.keys(sig).length, enriched: queue.length, added, skippedRecruiters: skipped, pending: Object.values(sig).filter((s) => !s.triedAt && !RECRUITER.test(s.name)).length };
}

// ---------------------------------------------------------------- 2. Y Combinator
const YC_STRONG = new Set(['Robotics', 'Computer Vision', 'Drones', 'Semiconductors', 'Edge Computing Semiconductors', 'Autonomous Delivery', 'Autonomous Trucking', 'Medical Robotics', 'Robotic Surgery', 'Swarm Robotics', 'Food Service Robots & Machines', 'Deep Learning', 'Machine Learning', 'Speech Recognition', 'NLP', 'Hard Tech', 'Hardware', 'Aerospace', 'Defense', 'Space Exploration', 'Commercial Space Launch', 'Airplanes', 'Generative AI', 'Conversational AI', 'AI-powered Drug Discovery', 'Manufacturing']);
const YC_CORE = /robot|computer vision|drone|autonom|deep learning|machine learning|speech|nlp|semiconductor|swarm/i;
export async function runYC(ctx) {
  const home = homeOf(ctx);
  const all = await http('https://yc-oss.github.io/api/companies/all.json', { timeout: 90000 });
  const picked = all.filter((c) => {
    if (c.status !== 'Active' || !c.website) return false;
    const tags = c.tags || []; const sub = c.subindustry || '';
    const strong = tags.filter((t) => YC_STRONG.has(t));
    if (tags.includes('Robotic Process Automation') && !tags.includes('Robotics')) return false;
    const text = [c.one_liner, c.long_description].join(' ');
    const engSignal = /robot|autonom|\bai\b|machine learning|computer vision|vision|embedded|sensor|drone|uav|satellite|chip|semiconductor|firmware|electronic|lidar|perception|neural|spacecraft|rocket|avionics|actuat/i.test(text);
    const team = c.team_size || 0;
    const CORE_TAGS = ['Robotics', 'Computer Vision', 'Drones', 'Semiconductors', 'Edge Computing Semiconductors', 'Autonomous Delivery', 'Autonomous Trucking', 'Medical Robotics', 'Robotic Surgery', 'Swarm Robotics', 'Food Service Robots & Machines', 'Deep Learning', 'Speech Recognition'];
    const ML_TAGS = ['Machine Learning', 'NLP', 'Generative AI', 'Conversational AI', 'AI-powered Drug Discovery', 'AI'];
    const HW_TAGS = ['Hard Tech', 'Hardware', 'Aerospace', 'Defense', 'Airplanes', 'Space Exploration', 'Commercial Space Launch', 'Manufacturing'];
    // builds models itself (not just "AI-powered" software)
    const modelSignal = /\b(models?|llms?|machine learning|deep learning|computer vision|speech|voice models?|foundation|inference|training|neural|research|robot\w*|perception)\b/i.test(text);
    if (tags.some((t) => CORE_TAGS.includes(t))) return team >= 3;
    if (tags.some((t) => HW_TAGS.includes(t)) || /Manufacturing and Robotics|Aviation and Space/.test(sub)) return engSignal && team >= 3;
    if (tags.some((t) => ML_TAGS.includes(t))) return team >= 20 && c.isHiring && modelSignal;
    return false;
  });
  const fresh = [];
  for (const y of picked) {
    const tags = (y.tags || []).join(', ');
    const text = [y.one_liner, y.long_description, tags, y.subindustry].join(' ');
    const loc = y.all_locations || '';
    const local = home.test(loc);
    const robotics = /robot|drone|hardware|autonom|aerospace|space|semiconductor|manufactur|defen|airplane|embedded/i.test(tags + ' ' + y.subindustry);
    fresh.push(company({
      id: 'yc-' + y.slug, name: y.name, aliases: y.former_names || [], scope: home.scope(local), hq: loc.split(';')[0].trim(), locations: loc, country: local ? home.country : countryFrom(loc),
      fields: uniq([robotics ? 'robotics' : '', /\bai\b|machine learning|deep learning|vision|nlp|speech|generative|neural|llm/i.test(text) ? 'ai' : '']),
      sector: classifySector(tags + ' ' + y.subindustry + ' ' + y.one_liner), focus: detectFocus(text), relevance: YC_CORE.test(tags) ? 'Core' : 'Strong',
      industry: y.subindustry || y.industry || '', summary: [y.one_liner, (y.long_description || '').slice(0, 320)].filter(Boolean).join(' — '),
      skills: y.tags || [], website: y.website, careersUrl: `https://www.ycombinator.com/companies/${y.slug}/jobs`, hiring: y.isHiring ? 'Actively hiring' : 'Unknown',
      slugHint: y.slug, sources: ['yc'], profiles: [{ source: 'Y Combinator', tier: `YC ${y.batch} · team ${y.team_size || '?'} · ${y.stage || ''}`, summary: y.one_liner }],
      discovered: { source: 'Y Combinator', at: now(), batch: y.batch, teamSize: y.team_size, ycUrl: y.url },
    }));
  }
  const n = ctx.replaceDiscoveredSource('yc', fresh);
  return { ycActive: all.filter((c) => c.status === 'Active').length, matched: picked.length, ...n };
}

// ---------------------------------------------------------------- 3. Wikidata
async function sparql(q) {
  const d = await http('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { timeout: 120000, retries: 2 });
  return d.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}
// Wikidata item of your country (e.g. Egypt → Q79), looked up once and remembered
const COUNTRY_SEARCH = { UAE: 'United Arab Emirates' };
async function countryQid(ctx, country) {
  const memo = (ctx.state.countryQid ||= {}); if (memo[country]) return memo[country];
  const d = await http(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(COUNTRY_SEARCH[country] || country)}&language=en&type=item&limit=6&format=json`);
  const hit = (d.search || []).find((x) => /country|sovereign state|special administrative region/i.test(x.description || ''));
  if (hit) memo[country] = hit.id; return hit?.id || '';
}
export async function runWikidata(ctx) {
  const home = homeOf(ctx); const qid = home.country ? await countryQid(ctx, home.country) : '';
  const globalRows = await sparql(`SELECT ?c ?cLabel ?w ?countryLabel ?desc ?sl (GROUP_CONCAT(DISTINCT ?indL; separator=", ") AS ?inds) WHERE {
    VALUES ?ind { wd:Q170978 wd:Q11660 wd:Q2539 wd:Q844240 wd:Q1136687 wd:Q484000 }
    ?c wdt:P452 ?ind; wdt:P856 ?w; wikibase:sitelinks ?sl. FILTER(?sl >= 4)
    FILTER NOT EXISTS { ?c wdt:P576 ?x. }
    ?ind rdfs:label ?indL. FILTER(LANG(?indL) = "en")
    OPTIONAL { ?c wdt:P17 ?country. } OPTIONAL { ?c schema:description ?desc. FILTER(LANG(?desc) = "en") }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } GROUP BY ?c ?cLabel ?w ?countryLabel ?desc ?sl`);
  // tech companies in your country (skipped until your profile names a country)
  const egRows = !qid ? [] : await sparql(`SELECT ?c ?cLabel ?w ?desc ?sl (GROUP_CONCAT(DISTINCT ?indL; separator=", ") AS ?inds) WHERE {
    ?c wdt:P17 wd:${qid}; wdt:P856 ?w; wdt:P31 ?t; wikibase:sitelinks ?sl.
    VALUES ?t { wd:Q4830453 wd:Q6881511 wd:Q783794 wd:Q891723 wd:Q1058914 wd:Q18388277 wd:Q2085381 }
    FILTER NOT EXISTS { ?c wdt:P576 ?x. }
    OPTIONAL { ?c wdt:P452 ?ind. ?ind rdfs:label ?indL. FILTER(LANG(?indL) = "en") }
    OPTIONAL { ?c schema:description ?desc. FILTER(LANG(?desc) = "en") }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } GROUP BY ?c ?cLabel ?w ?desc ?sl ORDER BY DESC(?sl) LIMIT 2000`);
  const EG_TECH = /software|information technology|telecom|electronic|semiconductor|artificial intelligence|machine learning|computer|robot|aerospace|automotive|digital transformation|business intelligence|cybersecurity|data/i;
  const EG_NOT = /printing|news|media|publishing|online shop|shopping|e-commerce|drop shipping|real estate|property|recruit|retail|wholesale|consultancy|educational/i;
  const seen = new Set(); const fresh = [];
  const add = (r, scope, countryLabel) => {
    if (countryLabel) r = { ...r, countryLabel };
    const qid = r.c.split('/').pop(); if (seen.has(qid) || /^Q\d+$/.test(r.cLabel)) return; seen.add(qid);
    const text = [r.inds, r.desc].join(' ');
    fresh.push(company({
      id: 'wd-' + qid, name: r.cLabel, scope, country: r.countryLabel || (scope === 'egypt' ? 'Egypt' : ''), hq: r.countryLabel || (scope === 'egypt' ? 'Egypt' : ''),
      fields: uniq([/robot|drone|uav|autonom|self-driving/i.test(text) ? 'robotics' : '', /artificial intelligence|machine learning|vision|software|data/i.test(text) ? 'ai' : '']),
      sector: classifySector(text), focus: detectFocus(text), relevance: /robot|artificial intelligence|machine learning|computer vision|self-driving|uav|drone/i.test(r.inds || '') ? 'Core' : 'Adjacent',
      industry: r.inds || '', summary: r.desc ? r.desc.charAt(0).toUpperCase() + r.desc.slice(1) : (r.inds || ''), website: r.w, hiring: 'Unknown',
      sources: ['wikidata'], profiles: [{ source: 'Wikidata', tier: `Wikidata ${qid} · ${r.sl} Wikipedia languages`, summary: r.desc || '' }],
      discovered: { source: 'Wikidata', at: now(), wikidata: r.c, sitelinks: +r.sl },
    }));
  };
  globalRows.forEach((r) => add(r, r.countryLabel === 'Egypt' ? 'egypt' : 'global'));
  egRows.filter((r) => { const t = [r.inds, r.desc].join(' '); return (EG_TECH.test(t) || (!r.inds && /\bai\b|bot\b|robot/i.test(r.cLabel))) && !EG_NOT.test(t + ' ' + r.cLabel); }).forEach((r) => add(r, home.scope(true), home.country));
  const n = ctx.replaceDiscoveredSource('wikidata', fresh);
  return { globalRows: globalRows.length, homeCountry: home.country || 'not set', homeRows: egRows.length, ...n };
}

// Recognize the official site of a company from a Google-free search, used by the app's "enrich" action too.
export async function guessWebsite(name, hint = '') {
  const results = await webSearch(`"${name}" ${hint} company`.trim());
  const stem = nameKey(name).slice(0, 6);
  return results.find((r) => !SOCIAL_OR_AGGREGATOR.test(r.url) && (nameKey(hostOf(r.url)).includes(stem) || nameKey(r.title).includes(stem))) || null;
}
export { BROWSER_UA, RELEVANT_TITLE };
