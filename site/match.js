/* find_nemo — profile matching, shared by the browser (window.NemoMatch) and the server (globalThis.NemoMatch).
 * A profile describes what you want; every company and job gets a 0–100 score plus human-readable reasons.
 * "Home" is the country in your profile: it drives the Home/Elsewhere toggles, local job searches and local discovery. */
(function (root) {
  const DEFAULT_PROFILE = {
    name: '', headline: '', roles: [], years: null,
    skills: [], focus: [], fields: [], places: [], levels: [], sectors: [], exclude: [], quals: [],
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
    for (const k of ['roles', 'skills', 'focus', 'fields', 'places', 'levels', 'sectors', 'exclude', 'searches', 'quals']) if (!Array.isArray(out[k])) out[k] = [];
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
  // Raw points can run past 100. Up to 50 they count as-is (so the 50/60 auto-save thresholds keep their meaning); above
  // that the curve flattens, so strong matches still rank against each other instead of piling up at 100%.
  const curve = (raw) => clamp(raw <= 50 ? raw : 50 + 50 * (1 - Math.exp(-(raw - 50) / 60)));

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
    return { score: curve(s * mult), raw: s * mult, reasons: dedupe(reasons) };
  }

  // Scores a job and explains itself: `parts` are the points each factor added, `penalties` the multipliers that cut the
  // score, `gaps` what the job asks for that the profile lacks. With j.description (the posting text) it also reads the
  // requirements: skills mentioned in the text, years of experience, visa and work mode.
  function scoreJob(j, p, company, focusRules) {
    if (!has(p) || !j) return null;
    const title = [j.title, j.team].join(' ');
    if (hitsOf(p.exclude, title).length) return { score: 0, raw: 0, reasons: ['excluded word'], parts: [], penalties: [], gaps: [] };
    const reasons = [], parts = [], penalties = [], gaps = []; let s = 0, mult = 1;
    const add = (k, pts, label) => { if (pts > 0) { s += pts; parts.push({ k, pts: Math.round(pts), label }); } };
    const cut = (k, f, label) => { mult *= f; penalties.push({ k, factor: f, label }); };
    const roles = roleHits(p.roles, j.title);
    if (roles.length) { add('role', 34, roles[0]); reasons.push(roles[0]); }
    const skills = hitsOf(p.skills, title + ' ' + (j.stack || ''));
    if (skills.length) { add('skills', Math.min(44, 22 * skills.length), skills.join(', ')); reasons.push(...skills); }
    const jf = (focusRules || []).filter(([, re]) => re.test(title)).map(([n]) => n).filter((f) => (p.focus || []).includes(f));
    if (jf.length) { add('focus', Math.min(36, 18 * jf.length), jf.join(', ')); reasons.push(...jf); }
    // in your field at all (e.g. "Machine Learning Engineer" for an AI profile), even without a named skill
    const fields = (p.fields || []).length ? p.fields : ['ai', 'robotics'];
    const fieldHit = fields.find((f) => FIELD_RE[f] && FIELD_RE[f].test(title));
    if (fieldHit) { add('field', 18, fieldHit === 'ai' ? 'AI/ML role' : 'Robotics role'); if (!skills.length && !jf.length && !roles.length) reasons.push(fieldHit === 'ai' ? 'AI/ML role' : 'robotics role'); }
    if (j.relevant) add('domain', 8, 'AI / robotics domain');
    // the posting text, when we have it
    const post = j.description ? analyzePosting(j.description, p) : null;
    if (post) {
      const extra = post.matched.filter((x) => !skills.some((k) => k.toLowerCase() === x.toLowerCase()));
      if (extra.length) { add('posting', Math.min(24, 6 * extra.length), extra.slice(0, 5).join(', ')); reasons.push(...extra.slice(0, 2)); }
      gaps.push(...post.missing.slice(0, 6).map((m) => ({ k: 'skill', label: m })));
    }
    const capped = !skills.length && !jf.length && !roles.length && !(post && post.matched.length) && s > 30;
    if (capped) s = 30;
    if (NONTECH.test(j.title) && !roles.length) cut('nontech', 0.45, 'Not an engineering title'); // "Embedded … Sales Account Manager"
    if ((p.levels || []).length) {
      const jl = titleLevel(j.title) || j.levels || []; // "Senior …" in the title wins over a source's label
      const lv = jl.filter((l) => p.levels.includes(l));
      if (lv.length) { add('level', 14, lv[0]); reasons.push(lv[0]); }
      else if (jl.length) { cut('level', 0.35, `Level: ${jl[0]}`); gaps.push({ k: 'level', label: `${jl[0]} role (you want ${p.levels.join(' / ')})` }); }
    }
    if ((p.places || []).length && !p.places.includes('anywhere')) {
      const pl = placesOf(j.location, p).filter((x) => p.places.includes(x));
      if (pl.length) { add('place', 14, placeLabel(pl[0], p)); reasons.push(placeLabel(pl[0], p)); }
      else { cut('place', 0.3, `Location: ${j.location || 'unknown'}`); gaps.push({ k: 'place', label: `Outside your places (${j.location || 'location unknown'})` }); }
    }
    if (post && post.years && p.years != null && post.years > +p.years + 1) {
      cut('years', 0.75, `Asks for ${post.years}+ years`); gaps.push({ k: 'years', label: `Asks for ${post.years}+ yrs (you have ${p.years})` });
    }
    if (post && post.visa === 'no' && p.home?.country && !placesOf(j.location, p).includes('home')) gaps.push({ k: 'visa', label: 'No visa sponsorship' });
    const cs = company ? scoreCompany(company, p) : null;
    if (cs && cs.score) add('company', cs.score * 0.15, `${company.name} fits you (${cs.score}%)`);
    const raw = s * mult;
    return { score: curve(raw), raw, reasons: dedupe(reasons), parts, penalties, gaps, capped, posting: post };
  }

  // ---- the posting text: what it asks for ----
  // Technologies worth calling out when a posting asks for them and the profile doesn't list them.
  const TECH_TERMS = ['Python', 'C++', 'Rust', 'Java', 'Scala', 'TypeScript', 'JavaScript', 'MATLAB', 'Simulink', 'CUDA', 'PyTorch', 'TensorFlow', 'JAX',
    'Keras', 'scikit-learn', 'ONNX', 'TensorRT', 'OpenVINO', 'Triton', 'ROS 2', 'ROS', 'Gazebo', 'Isaac Sim', 'MuJoCo', 'MoveIt', 'Nav2', 'OpenCV', 'PCL',
    'SLAM', 'Kalman filter', 'MPC', 'sensor fusion', 'motion planning', 'LiDAR', 'Kubernetes', 'Docker', 'Terraform', 'AWS', 'GCP', 'Azure', 'Spark',
    'Kafka', 'Airflow', 'SQL', 'MLflow', 'Ray', 'LangChain', 'Hugging Face', 'LLM', 'RAG', 'reinforcement learning', 'computer vision', 'NLP', 'RTOS',
    'embedded C', 'FPGA', 'Verilog', 'VHDL', 'Linux', 'CI/CD', 'distributed training', 'React', 'Node.js', 'Bazel', 'CMake', 'Yocto', 'AUTOSAR', 'CAN bus'];
  const YEARS_RE = /(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?(?:years?|yrs?)\b[^.\n]{0,40}?\b(?:experience|exp\b|industry|professional|working)/gi;
  const SALARY_RE = /(?:[$€£]|usd|eur|gbp)\s?\d{2,3}(?:[,.]\d{3}|k)(?:\s*(?:-|–|to)\s*(?:[$€£]|usd|eur|gbp)?\s?\d{2,3}(?:[,.]\d{3}|k))?/i;
  function analyzePosting(text, p) {
    const t = String(text || ''); if (!t.trim()) return null;
    const years = [...t.matchAll(YEARS_RE)].map((m) => +m[1]).filter((n) => n >= 1 && n <= 15);
    const degree = /\b(ph\.?\s?d|doctorate)\b/i.test(t) ? 'PhD' : /\bmaster'?s\b|\bm\.?\s?sc?\b|\bms degree\b/i.test(t) ? "Master's" : /\bbachelor'?s?\b|\bb\.?\s?sc?\b|\bbs degree\b|\bundergraduate degree\b/i.test(t) ? "Bachelor's" : '';
    const noVisa = /(unable|not able|cannot|can't|do not|does not|don't|won't|will not|are not able)\s+(to\s+)?(provide\s+|offer\s+)?(visa\s+)?sponsor|no (visa )?sponsorship|without (the need for )?(visa )?sponsorship|must (already )?(be|have) (legally )?(authori[sz]ed|the right) to work/i.test(t);
    const yesVisa = !noVisa && /visa sponsorship (is )?(available|provided|offered)|(we|will) sponsor|relocation (support|assistance|package)/i.test(t);
    const mode = /\bhybrid\b/i.test(t) ? 'Hybrid' : /\b(fully remote|remote[- ]first|100% remote|work from anywhere)\b/i.test(t) ? 'Remote' : /\b(on-?site|in[- ]office|in person)\b/i.test(t) ? 'On-site' : /\bremote\b/i.test(t) ? 'Remote' : '';
    const salary = (t.match(SALARY_RE) || [''])[0];
    const mine = [...(p?.skills || []), ...(p?.roles || []), ...(p?.focus || [])];
    const matched = hitsOf(p?.skills || [], t);
    const covered = (term) => mine.some((s) => s && (termRe(s).test(term) || termRe(term).test(s)));
    const missing = TECH_TERMS.map((term) => [term, (t.match(new RegExp(termRe(term).source, 'gi')) || []).length])
      .filter(([term, n]) => n > 0 && !covered(term)).sort((a, b) => b[1] - a[1]).map(([term]) => term)
      .filter((term, i, a) => !a.some((o) => o !== term && o.length > term.length && termRe(term).test(o))); // "ROS 2" covers "ROS"
    return { years: years.length ? Math.min(...years) : null, degree, visa: noVisa ? 'no' : yesVisa ? 'yes' : '', mode, salary, matched, missing };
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

  // ---- Performance: which skills and qualifications employers ask for, which you have, and which to build next ----
  // Each entry is "Name|other way postings write it|…". Matching ignores case and spacing, like profile skills.
  const SKILL_GROUPS = {
    'Languages': ['Python', 'C++|cpp|modern c++', 'C#', 'Java', 'JavaScript', 'TypeScript', 'Rust', 'Kotlin', 'Scala', 'MATLAB', 'SQL', 'Bash|shell scripting',
      'Verilog|SystemVerilog', 'VHDL', 'CUDA|gpu programming', 'OpenCL', 'Embedded C', 'Lua', 'C', 'Go', 'Swift'],
    'ML & AI': ['Machine Learning|ML', 'Deep Learning', 'Computer Vision', 'NLP|natural language processing', 'LLM|LLMs|large language models|large language model',
      'Generative AI|GenAI', 'RAG|retrieval augmented generation|retrieval-augmented generation', 'Prompt Engineering', 'Fine-tuning|finetuning', 'Transformers',
      'Diffusion Models', 'Reinforcement Learning|RL', 'Imitation Learning|behavior cloning|behaviour cloning|learning from demonstration',
      'Vision-Language Models|VLM|VLMs|VLA|vision language action|vision-language-action', 'Foundation Models', 'Speech Recognition|ASR', 'Recommender Systems',
      'Time Series', 'Object Detection', 'Segmentation', 'Pose Estimation', 'OCR', 'Multimodal', 'AI Agents|agentic', 'MLOps',
      'Model Optimization|quantization|pruning|distillation', 'Distributed Training', 'Data Science', 'Statistics|statistical'],
    'ML tools': ['PyTorch', 'TensorFlow', 'Keras', 'JAX', 'scikit-learn|sklearn', 'XGBoost|LightGBM', 'Hugging Face', 'LangChain', 'LlamaIndex', 'OpenCV', 'ONNX',
      'TensorRT', 'OpenVINO', 'TFLite|TensorFlow Lite', 'vLLM', 'Triton', 'MLflow', 'Weights & Biases|wandb', 'Kubeflow', 'Pandas', 'NumPy', 'SciPy', 'YOLO',
      'Detectron2', 'MediaPipe', 'Open3D', 'PCL|point cloud library', 'Vector Databases|vector database|vector db', 'FAISS'],
    'Robotics': ['Robotics', 'ROS 2|ROS2', 'ROS', 'MoveIt', 'Nav2', 'Gazebo', 'Isaac Sim|Isaac Lab|Omniverse', 'MuJoCo', 'Webots', 'CARLA', 'PyBullet', 'Autoware',
      'SLAM|VSLAM|visual slam', 'Localization', 'Sensor Fusion', 'State Estimation', 'Kalman Filter|EKF|UKF|extended kalman', 'Particle Filter',
      'Motion Planning', 'Path Planning', 'Trajectory Optimization', 'MPC|model predictive control', 'Control Systems|control theory|controls engineering|feedback control',
      'PID', 'Kinematics & dynamics', 'Manipulation', 'Grasping', 'Locomotion', 'Humanoid', 'Legged Robots|quadruped', 'Mobile Robots|mobile robotics|AMR',
      'Drones|UAV|UAS', 'Autonomous Driving|self-driving|autonomous vehicles|autonomous vehicle', 'ADAS', 'Perception', 'LiDAR', 'Radar', 'Point Cloud|point clouds',
      'Stereo Vision|stereo', 'Camera Calibration|sensor calibration|extrinsic calibration', '3D Vision|3D reconstruction|multi-view geometry|NeRF|gaussian splatting',
      'Simulation', 'Digital Twin', 'Teleoperation', 'Behavior Trees|behaviour trees', 'Sim-to-real|sim2real'],
    'Embedded & hardware': ['Embedded Systems|embedded software|embedded', 'Embedded Linux', 'Firmware', 'RTOS|FreeRTOS|Zephyr', 'Microcontrollers|MCU|MCUs|STM32|ESP32',
      'ARM Cortex|ARM', 'Arduino', 'Raspberry Pi', 'Jetson', 'FPGA', 'ASIC', 'RTL', 'SoC', 'PCB Design|PCB|Altium|KiCad', 'Power Electronics', 'Motor Control',
      'CAN bus', 'AUTOSAR', 'Communication protocols|I2C|SPI|UART|Modbus|EtherCAT', 'PLC|SCADA', 'Industrial Automation', 'Mechatronics',
      'CAD|SolidWorks|CATIA|Fusion 360|AutoCAD', 'ANSYS', 'Simulink', 'LabVIEW', 'Device Drivers', 'Linux Kernel', 'Yocto',
      'Functional Safety|ISO 26262|IEC 61508|safety-critical', 'Signal Processing|DSP'],
    'Software engineering': ['Linux', 'Git', 'CMake', 'Bazel', 'Unit Testing|unit tests|gtest|googletest|pytest', 'Test Automation', 'Microservices',
      'REST APIs|REST API|RESTful', 'gRPC', 'GraphQL', 'System Design', 'Distributed Systems', 'Multithreading|concurrency|multi-threaded',
      'Design Patterns', 'Object-Oriented Programming|OOP|object oriented', 'Data Structures', 'Real-time systems|real-time|low-latency|low latency',
      'Performance optimization|profiling|performance tuning', 'Qt', 'React', 'Node.js', 'Django|Flask|FastAPI', 'Spring Boot', 'Android', 'iOS', 'Unity',
      'Unreal Engine', 'Agile / Scrum'],
    'Cloud, data & DevOps': ['AWS|amazon web services', 'Azure', 'GCP|google cloud', 'Docker', 'Kubernetes|k8s', 'Terraform', 'CI/CD|continuous integration',
      'GitHub Actions', 'Jenkins', 'Spark', 'Kafka', 'Airflow', 'PostgreSQL|Postgres', 'MongoDB', 'Redis', 'BigQuery', 'Snowflake', 'Databricks', 'Data Engineering|ETL',
      'HPC|high performance computing|MPI', 'Observability|Prometheus|Grafana', 'Cybersecurity|security engineering'],
    'Math': ['Linear Algebra', 'Probability', 'Optimization|convex optimization|numerical optimization|nonlinear optimization', 'Geometry|lie groups|3D geometry'],
  };
  // Words that are also ordinary English: matched only as the technology (case-sensitive or in context).
  const SKILL_RE = {
    'C': /(^|[^A-Za-z0-9+#])C(?=\s*\/\s*C\+\+|,\s*C\+\+|\s+(and|or)\s+C\+\+|\s+(programming|language)\b)/,
    'Go': /\bGolang\b|(^|[^A-Za-z0-9])Go(?=\s*[,/)]|\s+(programming|language)\b)/,
    'Swift': /\bSwift\b/, 'Unity': /\bUnity(3D)?\b(?! of)/, 'Triton': /\bTriton\b/, 'Spark': /\b(Apache Spark|PySpark|Spark)\b/, 'Transformers': /\b[Tt]ransformers?\b(?! (oil|station))/,
    'ARM Cortex': /\bARM\b|\bCortex-?[AMR]\d*/, 'Qt': /\bQt\b/, 'RTL': /\bRTL\b/, 'SoC': /\bSoCs?\b/, 'PID': /\bPID\b/, 'ROS': /\bROS\b(?!\s*2)/,
    'CAN bus': /\bCAN(\s?bus|-?FD|open)\b|\bCAN(?=\s*[,/]\s*(LIN|UART|SPI|I2C|Ethernet|FlexRay))|\b(UART|SPI|I2C|LIN|Ethernet|RS-?485|Modbus|EtherCAT)\s*[,/]\s*(and\s+|or\s+)?CAN\b/,
    'Machine Learning': /\bmachine[\s-]learning\b|\bML\b/i, 'Reinforcement Learning': /\breinforcement[\s-]learning\b|\bRL\b/, 'OCR': /\bOCR\b/,
    'Kinematics & dynamics': /\bkinematics\b|\b(rigid[- ]body|multi-?body|robot|vehicle|system) dynamics\b/i,
    'Agile / Scrum': /\bscrum\b|\bagile (development|methodolog\w*|environment|practices|teams?)\b/i, 'Segmentation': /\b(semantic|instance|image|panoptic)?\s?segmentation\b/i,
    'Localization': /\blocali[sz]ation\b(?! (team|specialist|manager|of (content|text)))/i, 'Perception': /\bperception\b/i, 'Simulation': /\bsimulat(ion|ors?|ed environments?)\b/i,
    'Geometry': /\b(3D|computational|projective|differential) geometry\b|\blie (groups?|algebra)\b/i, 'Probability': /\bprobabilit(y|ies|istic)\b/i,
    'Real-time systems': /\breal[\s-]time (systems?|control|software|os|constraints|performance)\b|\blow[\s-]latency\b/i,
  };
  // Qualifications that are not a technology. The profile keeps the ones you have in `quals`.
  const langRe = (x) => new RegExp(`\\b(fluent|fluency|proficien\\w*|native|business|working|excellent|good)\\b[^.\\n]{0,25}\\b(${x})\\b|\\b(${x})\\b[^.\\n]{0,25}\\b(fluen\\w*|proficien\\w*|speak\\w*|language|skills|c1|b2|required|is a plus|native)\\b`, 'i');
  const QUALS = [
    ['PhD', /\bph\.?\s?d\b|\bdoctora(te|l)\b/i],
    ["Master's degree", [/\bmaster'?s\b|\bmaster (degree|of science|in)\b|\bm\.?\s?sc\b|\bms degree\b|\bm\.s\.(?=[\s,])|\bgraduate degree\b/i, /\bMS(?=\s*(\/|or\b|in\b|,))|(\/|\bor\s)MS\b/]],
    ["Bachelor's degree", /\bbachelor'?s?\b|\bb\.?\s?sc\b|\bbs degree\b|\bb\.s\.(?=[\s,])|\bundergraduate degree\b|\bb\.?\s?eng\b|\bdegree in\b/i],
    ['Research publications', /\bpublications?\b|\bpublished\b|first[- ]author|peer[- ]reviewed|\b(neurips|icml|iclr|cvpr|iccv|eccv|icra|iros|corl|aaai|emnlp)\b/i],
    ['Open-source contributions', /open[- ]source (contribution|project|librar|communit|software)|contribut\w+ to open[- ]source|github (profile|portfolio)/i],
    ['Shipped production systems', /\b(in|to|into) production\b|production[- ](grade|quality|ready|systems?|code|environments?|experience)|shipp(ed|ing) (products?|software|features|code)|deployed (at scale|in the real world|on (real )?(robots|vehicles|hardware))/i],
    ['Hands-on hardware & field testing', /hardware[- ]in[- ]the[- ]loop|\bHIL\b|bring[- ]up|(on|with) real (robots?|hardware|vehicles)|field (test\w*|trials?|deployment)|physical (robots?|hardware)/i],
    ['Leadership & mentoring', /\bmentor(ing|ship)?\b|\bleadership\b|tech(nical)? lead|lead(ing)? (a |small )?(team|engineers)|people management/i],
    ['Communication skills', /communication skills|communicat\w* (clearly|effectively|complex)|(written|verbal) (and|&) (written|verbal)|(excellent|strong) communicat/i],
    ['Cross-functional collaboration', /cross[- ]functional|multi[- ]?disciplinary|collaborat\w+ (closely )?with (hardware|software|product|research|other|engineers)|work closely with/i],
    ['Problem solving & ownership', /problem[- ]solv|\bownership\b|self[- ](starter|motivated|driven)|work independently/i],
    ['Startup / fast-paced experience', /start[- ]?up (experience|environment|setting)|early[- ]stage (startup|company)|fast[- ]paced/i],
    ['Fluent English', langRe('english')], ['German', langRe('german|deutsch')], ['French', langRe('french')], ['Arabic', langRe('arabic')],
    ['Spanish', langRe('spanish')], ['Japanese', langRe('japanese')], ['Mandarin / Chinese', langRe('mandarin|chinese')],
    ['Security clearance / citizenship', /security clearance|\bclearance\b|\bITAR\b|u\.?s\.? (citizen|person)/i],
    ['Willing to travel', /willing(ness)? to travel|\btravel\b[^.\n]{0,25}(up to \d+|\d+\s?%|required|frequent|occasional|domestic|international)/i],
    ["Driving licence", /driv(ing|er'?s) licen[cs]e/i],
  ];
  const DEGREES = ['PhD', "Master's degree", "Bachelor's degree"];
  const normK = (s) => String(s || '').toLowerCase().replace(/[\s\-_/]+/g, ' ').trim();
  function makeItem(name, cat, aliases, re) {
    const res = re ? [].concat(re) : aliases.map((a) => (/^[A-Z0-9]{2,5}$/.test(a) && a !== name ? new RegExp(termRe(a).source) : termRe(a))); // short acronyms: case-sensitive
    const needles = re ? null : aliases.map((a) => (a.toLowerCase().match(/[a-z0-9+#]+/) || [''])[0]);
    return { name, cat, aliases, res, needles };
  }
  const CATALOG = [
    ...Object.entries(SKILL_GROUPS).flatMap(([cat, list]) => list.map((e) => { const [name, ...al] = e.split('|'); return makeItem(name, cat, [name, ...al], SKILL_RE[name]); })),
    ...QUALS.map(([name, re]) => makeItem(name, 'Qualifications', [name], re)),
  ];
  const SKILL_CATS = [...Object.keys(SKILL_GROUPS), 'Your skills', 'Qualifications'];
  // Is a catalog item one of your skills? Yes when a profile skill names it, or names something more specific ("ROS 2" covers "ROS").
  function itemCovered(it, p) {
    if (it.cat === 'Qualifications') {
      const q = (p.quals || []).map(normK); if (q.includes(normK(it.name))) return true;
      const d = DEGREES.indexOf(it.name); return d > 0 && DEGREES.slice(0, d).some((x) => q.includes(normK(x)));
    }
    return (p.skills || []).some((s) => it.aliases.some((a) => normK(a) === normK(s)) || it.res.some((r) => r.test(s)));
  }
  // Your own skills that the catalog doesn't know become items too, so they get ranked.
  const extraItems = (p) => (p.skills || []).filter((s) => s && !CATALOG.some((it) => it.cat !== 'Qualifications' && itemCovered(it, { skills: [s] })))
    .map((s) => makeItem(s, 'Your skills', [s]));

  // How strongly a posting asks for something, from the section it sits in.
  const SEC_PREF = /nice|good to have|great to have|bonus|preferred|plus|desir|ideal|extra|stand out|even better|optional/i;
  const SEC_OFF = /benefit|perk|we offer|offer you|about (us|the company|[A-Z][a-z]+$)|why (join|us|work)|compensation|salary|equal (opportunity|employment)|\beeo\b|diversity|privacy|our (culture|values|mission|story)|life at|how to apply|hiring process|interview process/i;
  const SEC_REQ = /requir|qualif|must|need|bring|you have|you are|who you are|about you|looking for|minimum|basic|essential|skills|experience|profile|competenc|expect|what (it|you)/i;
  const SEC_DUTY = /responsib|you('ll| will)|the role|your (role|impact|mission)|day[- ]to[- ]day|duties|overview|about the (role|job|position)|what we('re| are) building|the opportunity/i;
  const LINE_PREF = /\b(a plus|is a plus|are a plus|bonus|nice[- ]to[- ]have|preferred|ideally|desirable|advantage(ous)?|not required)\b/i;
  const LINE_REQ = /\b(required|must|strong|proficien\w*|expert\w*|solid|deep|extensive|proven|hands-on|\d+\+?\s*(years|yrs))\b/i;
  const secStrength = (h) => (SEC_PREF.test(h) ? 0.5 : SEC_OFF.test(h) ? 0.35 : SEC_REQ.test(h) ? 1 : SEC_DUTY.test(h) ? 0.85 : null);
  function postingLines(text) {
    const lines = String(text || '').replace(/\*\*([^*\n]{2,80})\*\*(?=\S)/g, '**$1**\n').split(/\n+/);
    const out = []; let sec = 0.75;
    for (const raw of lines) {
      const l = raw.trim(); if (!l) continue;
      const strong = (l.match(/^#{1,6}\s*(.{2,80})$/) || l.match(/^\*\*([^*]{2,80})\*\*:?$/) || l.match(/^__([^_]{2,80})__$/) || (l.length <= 70 && /:$/.test(l) && [0, l]) || [])[1];
      const weak = !strong && l.length <= 50 && !/[.,;]$/.test(l) && !/^[*\-•·]/.test(l) && /^[A-Z]/.test(l) && l.split(/\s+/).length <= 7 ? l : null;
      if (strong) { sec = secStrength(strong) ?? 0.75; continue; }
      if (weak && secStrength(weak) != null) { sec = secStrength(weak); continue; }
      out.push([l, LINE_PREF.test(l) ? Math.min(sec, 0.5) : LINE_REQ.test(l) && sec >= 0.75 ? 1 : sec]);
    }
    return out;
  }
  /** What a posting asks for: Map of item name → strength (2 = in the title, 1 = required, 0.85 = in the duties, 0.75 = unclear, 0.5 = nice to have, 0.35 = only in the company blurb). */
  function skillMentions(title, text, extra = []) {
    const lines = postingLines(text); const low = String(text || '').toLowerCase(); const out = new Map();
    for (const it of [...CATALOG, ...extra]) {
      if (it.needles && !it.needles.some((n) => n && low.includes(n)) && !it.res.some((r) => r.test(title || ''))) continue;
      if (it.res.some((r) => r.test(title || ''))) { out.set(it.name, 2); continue; }
      let best = 0; for (const [l, s] of lines) if (s > best && it.res.some((r) => r.test(l))) best = s;
      if (best) out.set(it.name, best);
    }
    // degrees: the lowest one a posting names is its requirement, higher ones are a plus ("BS required, MS/PhD preferred")
    const ds = DEGREES.filter((d) => out.has(d)); for (const d of ds.slice(0, -1)) out.set(d, Math.min(out.get(d), 0.5));
    return out;
  }
  // How many points this job would gain if the skill were on your profile (the same rules as scoreJob).
  function skillGain(m, inTitle) {
    if (!m || m.capped || !m.parts) return 0;
    const pts = (k) => (m.parts.find((x) => x.k === k) || {}).pts || 0;
    const add = inTitle ? Math.max(0, Math.min(22, 44 - pts('skills'))) : Math.max(0, Math.min(6, 24 - pts('posting')));
    const mult = (m.penalties || []).reduce((a, x) => a * x.factor, 1);
    return curve(m.raw + add * mult) - m.score;
  }
  /** Rank every skill and qualification by how much the postings want it.
   * rows: [{ key, title, company, m (scoreJob result), mentions (from skillMentions), at (ms when it arrived) }].
   * mode: 'fit' weights each posting by how well it fits you (nothing is left out), 'equal' counts all the same, 'matches' keeps your matches only. */
  function skillReport(rows, p, { mode = 'fit', minJob = 50, extra = [] } = {}) {
    p = normalizeProfile(p);
    const w = (r) => (mode === 'equal' ? 1 : mode === 'matches' ? ((r.m?.score || 0) >= minJob ? 1 : 0) : 0.25 + 0.75 * ((r.m?.score || 0) / 100));
    rows = rows.filter((r) => w(r) > 0); const W = rows.reduce((a, r) => a + w(r), 0) || 1;
    const byTime = rows.map((r) => r.at || 0).sort((a, b) => a - b); const mid = byTime[Math.floor(byTime.length / 2)] || 0;
    const halves = rows.length >= 40 && byTime[0] !== byTime[byTime.length - 1];
    const nNew = rows.filter((r) => (r.at || 0) > mid).length, nOld = rows.length - nNew;
    const items = [];
    for (const it of [...CATALOG, ...extra]) {
      let mass = 0, n = 0, req = 0, unlock = 0, lift = 0, liftN = 0, recent = 0; const jobs = [], cos = new Map();
      for (const r of rows) {
        const s = r.mentions.get(it.name); if (!s) continue;
        const ww = w(r); mass += ww * Math.min(1, s); n++; if (s >= 1) req++; if ((r.at || 0) > mid) recent++;
        jobs.push({ key: r.key, title: r.title, company: r.company, score: r.m?.score ?? null, s });
        if (r.company) cos.set(r.company, (cos.get(r.company) || 0) + 1);
        if (it.cat !== 'Qualifications' && r.m) { const g = skillGain(r.m, s === 2); if (g > 0) { lift += g; liftN++; if (r.m.score < minJob && r.m.score + g >= minJob) unlock++; } }
      }
      if (!n) continue;
      const shareNew = nNew ? recent / nNew : 0, shareOld = nOld ? (n - recent) / nOld : 0;
      items.push({ name: it.name, cat: it.cat, have: itemCovered(it, p), importance: (100 * mass) / W, n, share: n / rows.length, mustShare: req / n,
        rising: halves && recent >= 4 && shareNew >= 1.5 * shareOld + 0.01, shareNew, shareOld, unlock, avgLift: liftN ? lift / liftN : 0,
        jobs: jobs.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 8), companies: [...cos].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c) });
    }
    items.sort((a, b) => b.importance - a.importance || b.n - a.n);
    items.forEach((x, i) => { x.rank = i + 1; });
    // profile skills that no posting asks for
    const unused = (p.skills || []).filter((s) => !items.some((x) => x.have && x.cat !== 'Qualifications' && (normK(x.name) === normK(s) || [...CATALOG, ...extra].find((it) => it.name === x.name)?.aliases.some((a) => normK(a) === normK(s) || termRe(a).test(s)))));
    // years of experience asked for, against yours
    const yrs = rows.map((r) => r.m?.posting?.years).filter((y) => y != null);
    const buckets = [['0–1 yrs', 0, 1], ['2–3 yrs', 2, 3], ['4–5 yrs', 4, 5], ['6–8 yrs', 6, 8], ['9+ yrs', 9, 99]].map(([l, a, b]) => [l, yrs.filter((y) => y >= a && y <= b).length]);
    const meet = p.years != null && yrs.length ? yrs.filter((y) => y <= +p.years + 1).length / yrs.length : null;
    const skillItems = items.filter((x) => x.cat !== 'Qualifications'); const tot = skillItems.reduce((a, x) => a + x.importance, 0);
    return { n: rows.length, items, have: items.filter((x) => x.have), missing: items.filter((x) => !x.have), unused,
      coverage: tot ? skillItems.filter((x) => x.have).reduce((a, x) => a + x.importance, 0) / tot : 0,
      years: { asked: yrs.length, buckets, meet, mine: p.years } };
  }

  root.NemoMatch = { DEFAULT_PROFILE, PLACES, LEVELS, COUNTRIES, FIELD_RE, countryByName, homeRe, homeLabel, normalizeProfile, placesOf, placeLabel, isHomeCompany,
    hasProfile: has, scoreCompany, scoreJob, analyzePosting, curve, TECH_TERMS, titleLevel, termRe, roleHits, titleWanted, deriveSearches, DEFAULT_SEARCHES,
    isExcludedPlace, isExcludedOrg, isExcludedCompany, isExcludedJob, scrubPlaces, cleanOrgName,
    SKILL_CATS, skillMentions, skillReport, skillGain, extraSkillItems: extraItems, postingLines };
})(typeof window !== 'undefined' ? window : globalThis);
