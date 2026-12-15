/* find_nemo — profile matching, shared by the browser (window.NemoMatch) and the server (globalThis.NemoMatch).
 * A profile describes what you want; every company and job gets a 0–100 score plus human-readable reasons. */
(function (root) {
  const DEFAULT_PROFILE = {
    skills: [], focus: [], fields: [], places: [], levels: [], sectors: [], exclude: [],
    minCompany: 60, minJob: 50, autoCompanies: true, autoJobs: true, notify: true,
  };
  const PLACES = {
    egypt: { label: '🇪🇬 Egypt', re: /egypt|cairo|giza|alexandria|smart village|maadi|heliopolis|new cairo|mansoura|october|مصر/i },
    mena: { label: 'Gulf & MENA', re: /united arab emirates|\buae\b|dubai|abu dhabi|saudi|riyadh|jeddah|dammam|neom|qatar|doha|bahrain|kuwait|oman|muscat|jordan|amman|morocco|casablanca|tunisia|lebanon|beirut/i },
    remote: { label: 'Remote', re: /remote|anywhere|worldwide|work from home|distributed/i },
    europe: { label: 'Europe', re: /germany|munich|berlin|hamburg|stuttgart|united kingdom|\buk\b|england|london|cambridge|oxford|edinburgh|france|paris|netherlands|amsterdam|eindhoven|switzerland|zurich|lausanne|sweden|stockholm|spain|madrid|barcelona|italy|milan|poland|warsaw|ireland|dublin|denmark|copenhagen|norway|oslo|finland|helsinki|austria|vienna|belgium|portugal|lisbon|czech|prague|estonia|europe|emea/i },
    northamerica: { label: 'US & Canada', re: /united states|\busa?\b|canada|toronto|montreal|vancouver|san francisco|bay area|mountain view|palo alto|menlo park|sunnyvale|san jose|los angeles|san diego|seattle|new york|boston|cambridge, ma|austin|pittsburgh|chicago|denver|atlanta|\b(ca|wa|ny|ma|tx|pa)\b/i },
    asia: { label: 'Asia-Pacific', re: /japan|tokyo|china|beijing|shanghai|shenzhen|hong kong|singapore|korea|seoul|taiwan|taipei|india|bangalore|bengaluru|hyderabad|australia|sydney|melbourne|apac/i },
    anywhere: { label: 'Anywhere', re: /./ },
  };
  const FIELD_RE = {
    ai: /\b(ai|a\.i\.|ml|mle|machine learning|deep learning|data scien\w*|llms?|nlp|genai|generative|computer vision|vision|perception|speech|neural|applied scientist|research scientist|mlops|inference)\b/i,
    robotics: /\b(robot\w*|ros2?|autonom\w*|embedded|firmware|mechatronic\w*|slam|motion planning|controls?|drone|uav|adas|autosar|lidar|humanoid|manipulation|fpga|plc|automation)\b/i,
  };
  const NONTECH = /\b(sales|account (manager|executive)|business development|marketing|recruit\w*|talent acquisition|\bhr\b|human resources|policy|legal|counsel|finance|accountant|customer success|support specialist|designer|copywriter|annotation|labell?ing|data entry|office|administrative|procurement|partnerships?|technician|ecosystem development)\b/i;
  const titleLevel = (t) => { t = String(t || '').toLowerCase();
    if (/\bintern|internship|co-op|apprentice/.test(t)) return ['Intern'];
    if (/new grad|graduate|junior|\bjr\b|entry|early career|trainee/.test(t)) return ['Entry / new grad'];
    if (/\bstaff\b|principal|distinguished|director|head of|\bvp\b/.test(t)) return ['Staff / principal'];
    if (/senior|\bsr\.?\b|\blead\b/.test(t)) return ['Senior'];
    return null; };
  const dedupe = (a) => { const seen = new Set(); return a.filter((x) => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6); };
  const LEVELS = ['Intern', 'Entry / new grad', 'Mid', 'Senior', 'Staff / principal'];
  const has = (p) => !!p && ((p.skills || []).length + (p.focus || []).length) > 0;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cache = new Map();
  // "ROS 2" also matches "ROS2"; "C++" works; word boundaries where the skill starts/ends with a letter or digit
  function termRe(term) {
    const k = term.toLowerCase().trim(); if (cache.has(k)) return cache.get(k);
    const body = esc(k).replace(/\\?\s+/g, '[\\s\\-_/]*');
    const re = new RegExp((/^[a-z0-9]/.test(k) ? '(^|[^a-z0-9])' : '') + body + (/[a-z0-9]$/.test(k) ? '(?![a-z0-9])' : ''), 'i');
    cache.set(k, re); return re;
  }
  const hitsOf = (terms, text) => (terms || []).filter((t) => t && termRe(t).test(text));
  const placesOf = (text) => Object.keys(PLACES).filter((k) => k !== 'anywhere' && PLACES[k].re.test(text || ''));
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

  function companyText(c) {
    return [c.name, c.summary, c.products, c.industry, (c.skills || []).join(' '), (c.focus || []).join(' '), (c.jobTitles || []).join(' '), c.activeRoles, (c.teams || []).join(' '), c.sector].join(' \n ');
  }
  function companyPlaces(c) {
    const out = new Set(placesOf([c.hq, c.locations, c.country, c.region].join(' ')));
    if (c.scope === 'egypt') out.add('egypt');
    if ((c.workTypes || []).some((w) => /remote/i.test(w))) out.add('remote');
    return [...out];
  }

  function scoreCompany(c, p) {
    if (!has(p) || !c) return null;
    const text = companyText(c);
    if (hitsOf(p.exclude, [c.name, c.summary, c.sector].join(' ')).length) return { score: 0, reasons: ['excluded word'] };
    const reasons = []; let s = 0;
    const focus = (c.focus || []).filter((f) => (p.focus || []).includes(f));
    if (focus.length) { s += Math.min(40, 16 * focus.length); reasons.push(...focus); }
    const skills = hitsOf(p.skills, text);
    if (skills.length) { s += Math.min(36, 12 * skills.length); reasons.push(...skills); }
    if (!focus.length && !skills.length) return { score: Math.min(15, s), reasons: [] };
    let mult = 1;
    if ((p.fields || []).length) { if ((c.fields || []).some((f) => p.fields.includes(f))) s += 8; else mult *= 0.6; }
    if ((p.places || []).length && !p.places.includes('anywhere')) {
      const pl = companyPlaces(c).filter((x) => p.places.includes(x));
      if (pl.length) { s += 14; reasons.push(PLACES[pl[0]].label); } else mult *= 0.6;
    }
    if ((p.sectors || []).length) { if (p.sectors.includes(c.sector)) { s += 8; reasons.push(c.sector); } else mult *= 0.85; }
    s += { Core: 8, Strong: 4 }[c.relevance] || 0;
    if (c.hiring === 'Actively hiring' || c.ats) s += 4;
    if (c.junior && (p.levels || []).some((l) => /Intern|Entry/.test(l))) { s += 6; reasons.push('junior-friendly'); }
    return { score: clamp(s * mult), reasons: dedupe(reasons) };
  }

  function scoreJob(j, p, company, focusRules) {
    if (!has(p) || !j) return null;
    const title = [j.title, j.team].join(' ');
    if (hitsOf(p.exclude, title).length) return { score: 0, reasons: ['excluded word'] };
    const reasons = []; let s = 0;
    const skills = hitsOf(p.skills, title + ' ' + (j.stack || ''));
    if (skills.length) { s += Math.min(44, 22 * skills.length); reasons.push(...skills); }
    const jf = (focusRules || []).filter(([, re]) => re.test(title)).map(([n]) => n).filter((f) => (p.focus || []).includes(f));
    if (jf.length) { s += Math.min(36, 18 * jf.length); reasons.push(...jf); }
    // in your field at all (e.g. "Machine Learning Engineer" for an AI profile), even without a named skill
    const fields = (p.fields || []).length ? p.fields : ['ai', 'robotics'];
    const fieldHit = fields.find((f) => FIELD_RE[f] && FIELD_RE[f].test(title));
    if (fieldHit) { s += 18; if (!skills.length && !jf.length) reasons.push(fieldHit === 'ai' ? 'AI/ML role' : 'robotics role'); }
    if (j.relevant) s += 8;
    if (!skills.length && !jf.length) s = Math.min(s, 30);
    let mult = 1;
    if (NONTECH.test(j.title)) mult *= 0.45; // "Embedded … Sales Account Manager", "AI Policy Manager"

    if ((p.levels || []).length) {
      const jl = titleLevel(j.title) || j.levels || []; // "Senior …" in the title wins over a source's label
      const lv = jl.filter((l) => p.levels.includes(l));
      if (lv.length) { s += 14; reasons.push(lv[0]); } else if (jl.length) mult *= 0.35;
    }
    if ((p.places || []).length && !p.places.includes('anywhere')) {
      const pl = placesOf(j.location).filter((x) => p.places.includes(x));
      if (!pl.length && j.scope === 'egypt' && p.places.includes('egypt')) pl.push('egypt');
      if (pl.length) { s += 14; reasons.push(PLACES[pl[0]].label); } else mult *= 0.3;
    }
    const cs = company ? scoreCompany(company, p) : null;
    if (cs && cs.score) s += cs.score * 0.15;
    return { score: clamp(s * mult), reasons: dedupe(reasons) };
  }

  root.NemoMatch = { DEFAULT_PROFILE, PLACES, LEVELS, hasProfile: has, scoreCompany, scoreJob, termRe };
})(typeof window !== 'undefined' ? window : globalThis);
