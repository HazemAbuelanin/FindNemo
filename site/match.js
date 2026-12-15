/* find_nemo — profile matching, shared by the browser (window.NemoMatch) and the server (globalThis.NemoMatch).
 * A profile describes what you want; every company and job gets a 0–100 score plus human-readable reasons.
 * "Home" is the country in your profile: it drives the Home/Elsewhere toggles, local job searches and local discovery. */
(function (root) {
  const DEFAULT_PROFILE = {
    name: '', headline: '', roles: [], years: null,
    skills: [], focus: [], fields: [], places: [], levels: [], sectors: [], exclude: [],
    home: { country: '', cities: [] }, searches: [],
    minCompany: 60, minJob: 50, autoCompanies: true, autoJobs: true, notify: true,
  };
  // Countries the app recognises in CVs, job locations and company HQs. `re` adds cities and other names.
  // region: which of the broad PLACES the country belongs to.
  const COUNTRIES = [
    ['Egypt', '🇪🇬', 'mena', 'egypt|cairo|giza|alexandria|smart village|maadi|heliopolis|new cairo|mansoura|6th of october|sheikh zayed|مصر'],
    ['Saudi Arabia', '🇸🇦', 'mena', 'saudi|\\bksa\\b|riyadh|jeddah|dammam|khobar|neom'],
    ['UAE', '🇦🇪', 'mena', 'united arab emirates|\\buae\\b|dubai|abu dhabi|sharjah'],
    ['Qatar', '🇶🇦', 'mena', 'qatar|doha'], ['Kuwait', '🇰🇼', 'mena', 'kuwait'], ['Bahrain', '🇧🇭', 'mena', 'bahrain|manama'],
    ['Oman', '🇴🇲', 'mena', '\\boman\\b|muscat'], ['Jordan', '🇯🇴', 'mena', 'jordan|amman'], ['Lebanon', '🇱🇧', 'mena', 'lebanon|beirut'],
    ['Morocco', '🇲🇦', 'mena', 'morocco|casablanca|rabat'], ['Tunisia', '🇹🇳', 'mena', 'tunisia|tunis\\b'], ['Algeria', '🇩🇿', 'mena', 'algeria|algiers'],
    ['Turkey', '🇹🇷', 'mena', 'turkey|türkiye|turkiye|istanbul|ankara|izmir'],
    ['Pakistan', '🇵🇰', 'asia', 'pakistan|karachi|lahore|islamabad'],
    ['Nigeria', '🇳🇬', 'africa', 'nigeria|lagos|abuja'], ['Kenya', '🇰🇪', 'africa', 'kenya|nairobi'], ['South Africa', '🇿🇦', 'africa', 'south africa|johannesburg|cape town|pretoria'],
    ['Ghana', '🇬🇭', 'africa', 'ghana|accra'], ['Rwanda', '🇷🇼', 'africa', 'rwanda|kigali'], ['Ethiopia', '🇪🇹', 'africa', 'ethiopia|addis ababa'],
    ['United Kingdom', '🇬🇧', 'europe', 'united kingdom|\\buk\\b|england|scotland|wales|london|cambridge, uk|oxford|edinburgh|manchester|bristol'],
    ['Germany', '🇩🇪', 'europe', 'germany|deutschland|munich|münchen|berlin|hamburg|stuttgart|frankfurt|cologne|köln|karlsruhe|aachen'],
    ['France', '🇫🇷', 'europe', 'france|paris|lyon|toulouse|grenoble|sophia antipolis'], ['Netherlands', '🇳🇱', 'europe', 'netherlands|amsterdam|eindhoven|delft|rotterdam|utrecht'],
    ['Switzerland', '🇨🇭', 'europe', 'switzerland|zurich|zürich|lausanne|geneva|basel'], ['Sweden', '🇸🇪', 'europe', 'sweden|stockholm|gothenburg|lund'],
    ['Spain', '🇪🇸', 'europe', 'spain|madrid|barcelona|valencia'], ['Italy', '🇮🇹', 'europe', 'italy|milan|rome|turin|genoa'],
    ['Poland', '🇵🇱', 'europe', 'poland|warsaw|krakow|kraków|wroclaw'], ['Ireland', '🇮🇪', 'europe', 'ireland|dublin|cork'],
    ['Denmark', '🇩🇰', 'europe', 'denmark|copenhagen|aarhus|odense'], ['Norway', '🇳🇴', 'europe', 'norway|oslo|trondheim'], ['Finland', '🇫🇮', 'europe', 'finland|helsinki|espoo|tampere'],
    ['Austria', '🇦🇹', 'europe', 'austria|vienna|graz|linz'], ['Belgium', '🇧🇪', 'europe', 'belgium|brussels|leuven|ghent'], ['Portugal', '🇵🇹', 'europe', 'portugal|lisbon|porto'],
    ['Czechia', '🇨🇿', 'europe', 'czech|prague|brno'], ['Estonia', '🇪🇪', 'europe', 'estonia|tallinn'], ['Romania', '🇷🇴', 'europe', 'romania|bucharest|cluj'],
    ['Greece', '🇬🇷', 'europe', 'greece|athens'], ['Hungary', '🇭🇺', 'europe', 'hungary|budapest'], ['Ukraine', '🇺🇦', 'europe', 'ukraine|kyiv|kiev|lviv'],
    ['United States', '🇺🇸', 'northamerica', 'united states|\\busa?\\b|\\bu\\.s\\.|san francisco|bay area|mountain view|palo alto|menlo park|sunnyvale|san jose|los angeles|san diego|seattle|new york|boston|cambridge, ma|austin|pittsburgh|chicago|denver|atlanta|\\b(ca|wa|ny|ma|tx|pa)\\b'],
    ['Canada', '🇨🇦', 'northamerica', 'canada|toronto|montreal|montréal|vancouver|waterloo|ottawa|calgary|edmonton'],
    ['Mexico', '🇲🇽', 'latam', 'mexico|ciudad de méxico|guadalajara|monterrey'], ['Brazil', '🇧🇷', 'latam', 'brazil|brasil|são paulo|sao paulo|rio de janeiro'],
    ['Argentina', '🇦🇷', 'latam', 'argentina|buenos aires'], ['Chile', '🇨🇱', 'latam', 'chile|santiago'], ['Colombia', '🇨🇴', 'latam', 'colombia|bogotá|bogota|medellín|medellin'],
    ['India', '🇮🇳', 'asia', 'india|bangalore|bengaluru|hyderabad|pune|chennai|mumbai|delhi|gurgaon|gurugram|noida'],
    ['China', '🇨🇳', 'asia', 'china|beijing|shanghai|shenzhen|hangzhou|guangzhou'], ['Japan', '🇯🇵', 'asia', 'japan|tokyo|osaka|kyoto'],
    ['South Korea', '🇰🇷', 'asia', 'korea|seoul|daejeon'], ['Taiwan', '🇹🇼', 'asia', 'taiwan|taipei|hsinchu'], ['Singapore', '🇸🇬', 'asia', 'singapore'],
    ['Hong Kong', '🇭🇰', 'asia', 'hong kong'], ['Vietnam', '🇻🇳', 'asia', 'vietnam|hanoi|ho chi minh'], ['Malaysia', '🇲🇾', 'asia', 'malaysia|kuala lumpur'],
    ['Indonesia', '🇮🇩', 'asia', 'indonesia|jakarta'], ['Philippines', '🇵🇭', 'asia', 'philippines|manila'], ['Thailand', '🇹🇭', 'asia', 'thailand|bangkok'],
    ['Australia', '🇦🇺', 'asia', 'australia|sydney|melbourne|brisbane|perth|canberra'], ['New Zealand', '🇳🇿', 'asia', 'new zealand|auckland|wellington'],
  ].map(([name, flag, region, re]) => ({ name, flag, region, re: new RegExp(re, 'i') }));
  const countryByName = (n) => COUNTRIES.find((c) => c.name.toLowerCase() === String(n || '').toLowerCase().trim()) || null;
  // Broad regions you can pick in "Where I'd work". `home` is filled in from your profile.
  const PLACES = {
    home: { label: '🏠 My country', re: null },
    remote: { label: 'Remote', re: /remote|anywhere|worldwide|work from home|distributed/i },
    mena: { label: 'Middle East & North Africa', re: null },
    europe: { label: 'Europe', re: null },
    northamerica: { label: 'US & Canada', re: null },
    asia: { label: 'Asia-Pacific', re: /\bapac\b/i },
    africa: { label: 'Sub-Saharan Africa', re: null },
    latam: { label: 'Latin America', re: /latam|latin america/i },
    anywhere: { label: 'Anywhere', re: /./ },
  };
  for (const [k, pl] of Object.entries(PLACES)) {
    if (k === 'home' || k === 'remote' || k === 'anywhere') continue;
    const parts = COUNTRIES.filter((c) => c.region === k).map((c) => c.re.source);
    if (k === 'europe') parts.push('europe', 'emea');
    if (k === 'mena') parts.push('middle east', '\\bmena\\b', 'gulf');
    pl.re = new RegExp([...(pl.re ? [pl.re.source] : []), ...parts].join('|'), 'i');
  }
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The regex for "my country": the country's own table entry (with its cities) plus any cities you added.
  const homeCache = new Map();
  function homeRe(p) {
    const h = p?.home || {}; const key = JSON.stringify(h);
    if (homeCache.has(key)) return homeCache.get(key);
    const known = countryByName(h.country);
    const parts = [known ? known.re.source : h.country ? esc(h.country) : '', ...(h.cities || []).filter(Boolean).map(esc)].filter(Boolean);
    const re = parts.length ? new RegExp(parts.join('|'), 'i') : null;
    homeCache.set(key, re); return re;
  }
  const homeLabel = (p) => { const h = p?.home?.country; if (!h) return ''; const k = countryByName(h); return `${k ? k.flag : '📍'} ${h}`; };
  // Earlier versions had a fixed "egypt" place: it becomes "home" with Egypt as the country.
  function normalizeProfile(p) {
    const out = { ...DEFAULT_PROFILE, ...(p || {}) };
    out.home = { country: '', cities: [], ...(out.home || {}) };
    for (const k of ['roles', 'skills', 'focus', 'fields', 'places', 'levels', 'sectors', 'exclude', 'searches']) if (!Array.isArray(out[k])) out[k] = [];
    if (out.places.includes('egypt')) { out.places = [...new Set(out.places.map((x) => (x === 'egypt' ? 'home' : x)))]; if (!out.home.country) out.home.country = 'Egypt'; }
    out.places = out.places.filter((x) => PLACES[x]);
    return out;
  }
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
  const has = (p) => !!p && ((p.skills || []).length + (p.focus || []).length + (p.roles || []).length) > 0;
  const cache = new Map();
  // "ROS 2" also matches "ROS2"; "C++" works; word boundaries where the skill starts/ends with a letter or digit
  function termRe(term) {
    const k = term.toLowerCase().trim(); if (cache.has(k)) return cache.get(k);
    const body = esc(k).replace(/\\?\s+/g, '[\\s\\-_/]*');
    const re = new RegExp((/^[a-z0-9]/.test(k) ? '(^|[^a-z0-9])' : '') + body + (/[a-z0-9]$/.test(k) ? '(?![a-z0-9])' : ''), 'i');
    cache.set(k, re); return re;
  }
  const hitsOf = (terms, text) => (terms || []).filter((t) => t && termRe(t).test(text));
  // A target role matches a title when all of its meaningful words appear ("Computer Vision Engineer" ~ "Senior Engineer, Computer Vision").
  const ROLE_STOP = new Set(['senior', 'junior', 'lead', 'staff', 'principal', 'sr', 'jr', 'i', 'ii', 'iii', 'iv', 'the', 'and', 'of', 'for', '&', '-', '/']);
  const roleWords = (r) => String(r).toLowerCase().split(/[\s,/()-]+/).filter((w) => w && !ROLE_STOP.has(w));
  const roleHits = (roles, title) => (roles || []).filter((r) => { const w = roleWords(r); return w.length && w.every((x) => termRe(x).test(title)); });
  function placesOf(text, p) {
    const out = Object.keys(PLACES).filter((k) => k !== 'anywhere' && k !== 'home' && PLACES[k].re.test(text || ''));
    const hr = homeRe(p); if (hr && hr.test(text || '')) out.unshift('home');
    return out;
  }
  const placeLabel = (k, p) => (k === 'home' ? homeLabel(p) || PLACES.home.label : PLACES[k]?.label || k);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

  function companyText(c) {
    return [c.name, c.summary, c.products, c.industry, (c.skills || []).join(' '), (c.focus || []).join(' '), (c.jobTitles || []).join(' '), c.activeRoles, (c.teams || []).join(' '), c.sector].join(' \n ');
  }
  const companyPlaceText = (c) => [c.hq, c.locations, c.country, c.region].join(' ');
  function isHomeCompany(c, p) {
    const hr = homeRe(p); if (!hr || !c) return false;
    if (c.scope === 'egypt' && /^egypt$/i.test(p.home.country)) return true;
    return hr.test([c.country, c.hq, c.locations].join(' '));
  }
  function companyPlaces(c, p) {
    const out = new Set(placesOf(companyPlaceText(c), p));
    if (isHomeCompany(c, p)) out.add('home');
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
    const roles = roleHits(p.roles, [(c.jobTitles || []).join(' · '), c.activeRoles].join(' · '));
    if (roles.length) { s += 10; reasons.push(roles[0]); }
    if (!focus.length && !skills.length) return { score: Math.min(15, s), reasons: [] };
    let mult = 1;
    if ((p.fields || []).length) { if ((c.fields || []).some((f) => p.fields.includes(f))) s += 8; else mult *= 0.6; }
    if ((p.places || []).length && !p.places.includes('anywhere')) {
      const pl = companyPlaces(c, p).filter((x) => p.places.includes(x));
      if (pl.length) { s += 14; reasons.push(placeLabel(pl[0], p)); } else mult *= 0.6;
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
    const roles = roleHits(p.roles, j.title);
    if (roles.length) { s += 34; reasons.push(roles[0]); }
    const skills = hitsOf(p.skills, title + ' ' + (j.stack || ''));
    if (skills.length) { s += Math.min(44, 22 * skills.length); reasons.push(...skills); }
    const jf = (focusRules || []).filter(([, re]) => re.test(title)).map(([n]) => n).filter((f) => (p.focus || []).includes(f));
    if (jf.length) { s += Math.min(36, 18 * jf.length); reasons.push(...jf); }
    // in your field at all (e.g. "Machine Learning Engineer" for an AI profile), even without a named skill
    const fields = (p.fields || []).length ? p.fields : ['ai', 'robotics'];
    const fieldHit = fields.find((f) => FIELD_RE[f] && FIELD_RE[f].test(title));
    if (fieldHit) { s += 18; if (!skills.length && !jf.length && !roles.length) reasons.push(fieldHit === 'ai' ? 'AI/ML role' : 'robotics role'); }
    if (j.relevant) s += 8;
    if (!skills.length && !jf.length && !roles.length) s = Math.min(s, 30);
    let mult = 1;
    if (NONTECH.test(j.title) && !roles.length) mult *= 0.45; // "Embedded … Sales Account Manager", "AI Policy Manager"

    if ((p.levels || []).length) {
      const jl = titleLevel(j.title) || j.levels || []; // "Senior …" in the title wins over a source's label
      const lv = jl.filter((l) => p.levels.includes(l));
      if (lv.length) { s += 14; reasons.push(lv[0]); } else if (jl.length) mult *= 0.35;
    }
    if ((p.places || []).length && !p.places.includes('anywhere')) {
      const pl = placesOf(j.location, p).filter((x) => p.places.includes(x));
      if (pl.length) { s += 14; reasons.push(placeLabel(pl[0], p)); } else mult *= 0.3;
    }
    const cs = company ? scoreCompany(company, p) : null;
    if (cs && cs.score) s += cs.score * 0.15;
    return { score: clamp(s * mult), reasons: dedupe(reasons) };
  }

  // Does this title look like something this person would want? Used by the scrapers to decide which postings to keep.
  function titleWanted(title, p) {
    if (!p) return false;
    if (roleHits(p.roles, title).length) return true;
    return hitsOf((p.skills || []).filter((s) => s.length >= 3), title).length > 0;
  }

  // The LinkedIn searches the server runs (and the Jobs tab suggests): your own list if you made one, otherwise built from
  // your target roles and skills, in your country and as remote roles worldwide.
  const DEFAULT_SEARCHES = [
    { keywords: 'machine learning engineer', location: 'Worldwide', remote: true },
    { keywords: 'robotics software engineer', location: 'Worldwide', remote: true },
    { keywords: 'computer vision engineer', location: 'Worldwide', remote: true },
    { keywords: 'AI engineer', location: 'Worldwide', remote: true },
  ];
  function deriveSearches(p) {
    p = normalizeProfile(p);
    const own = (p.searches || []).filter((s) => s && s.keywords);
    if (own.length) return own.slice(0, 30);
    if (!has(p)) return DEFAULT_SEARCHES;
    // job titles make the best searches; skills only stand in when no title is known
    const kws = [...new Set((p.roles.length ? p.roles : p.skills.filter((s) => s.length >= 3).slice(0, 4)).map((x) => x.trim()).filter(Boolean))];
    const home = p.home.country; const out = [];
    const want = (pl) => !p.places.length || p.places.includes(pl) || p.places.includes('anywhere');
    if (home && want('home')) for (const k of kws.slice(0, 6)) out.push({ keywords: k, location: home });
    if (want('remote') || !home) for (const k of kws.slice(0, 3)) out.push({ keywords: k, location: 'Worldwide', remote: true });
    const junior = p.levels.length && p.levels.every((l) => /Intern|Entry/.test(l));
    if (junior && p.roles[0]) out.push({ keywords: p.roles[0].replace(/\b(engineer|developer|scientist)\b/i, '').trim() + ' intern', location: home || 'Worldwide' });
    return out.slice(0, 16);
  }

  // Places and organisations the app leaves out entirely: never listed, scored, saved or searched.
  const EXCLUDED_PLACE = /\bisrael\b|tel[\s-]*aviv|\bhaifa\b|jerusalem|herzliya|petah[\s-]*tikva|ra.?anana|netanya|rehovot|yokneam|ramat[\s-]*gan|hod[\s-]*hasharon|kfar[\s-]*saba|rosh[\s-]*ha.?ayin|modi.?in|be.?er[\s-]*sheva|beersheba|caesarea|\bmatam\b/i;
  const EXCLUDED_ORG = /^(mobileye|ai21( labs)?|aidoc|arbe( robotics)?|decart|hailo|innoviz( technologies)?|israel aerospace industries.*|iai|elta|percepto|robotican|d-id|mdalgorithms.*|apply design|conntour)$/i;
  const orgKey = (n) => String(n || '').replace(/\(.*?\)/g, '').replace(/\b(inc|ltd|llc|corp|corporation|co)\b\.?/gi, '').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const isExcludedOrg = (name) => EXCLUDED_ORG.test(orgKey(name));
  const isExcludedPlace = (t) => EXCLUDED_PLACE.test(String(t || ''));
  // a company is left out when it is based there (its country or first HQ), or is a listed organisation
  const isExcludedCompany = (c) => !!c && (c.country === 'Israel' || isExcludedOrg(c.name) || (c.aliases || []).some(isExcludedOrg)
    || (!c.country && isExcludedPlace(String(c.hq || '').split(/\s\/\s|;|\(/)[0])));
  // a job is left out when any of its locations is there, or its employer is left out
  const isExcludedJob = (j) => !!j && (isExcludedPlace(j.location) || isExcludedOrg(j.company));
  // drop a bracketed mention of a left-out organisation from a name, e.g. "Microchip Technology (incl. Hailo)" → "Microchip Technology"
  const cleanOrgName = (n) => String(n || '').replace(/\s*\((?:incl\.?\s*)?([^)]*)\)/gi, (m, inner) => (isExcludedOrg(inner) ? '' : m));
  // strip those places from a company's office list, e.g. "US, Israel, India" → "US, India"
  const scrubPlaces = (t) => String(t || '').split(/\s*[,;·]\s*(?![^()]*\))/).filter((x) => !isExcludedPlace(x)).join(', ');

  root.NemoMatch = { DEFAULT_PROFILE, PLACES, LEVELS, COUNTRIES, FIELD_RE, countryByName, homeRe, homeLabel, normalizeProfile, placesOf, placeLabel, isHomeCompany,
    hasProfile: has, scoreCompany, scoreJob, termRe, roleHits, titleWanted, deriveSearches, DEFAULT_SEARCHES,
    isExcludedPlace, isExcludedOrg, isExcludedCompany, isExcludedJob, scrubPlaces, cleanOrgName };
})(typeof window !== 'undefined' ? window : globalThis);
