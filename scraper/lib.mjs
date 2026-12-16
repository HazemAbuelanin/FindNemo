// Shared helpers for the find_nemo scrapers: polite fetching, rate limiting, names, classification.
import fs from 'node:fs';
import path from 'node:path';

export const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
export const BOT_UA = 'find_nemo/1.0 (personal job-research tool)';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const uniq = (a) => [...new Set(a.filter(Boolean))];
export const now = () => new Date().toISOString();

export async function http(url, { timeout = 20000, headers = {}, method = 'GET', body, as = 'json', retries = 1, ua = BOT_UA } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
    try {
      const r = await fetch(url, { method, body, signal: ac.signal, redirect: 'follow', headers: { 'user-agent': ua, ...headers } });
      if (r.status === 429 || r.status >= 500) { lastErr = Object.assign(new Error('HTTP ' + r.status), { status: r.status }); r.body?.cancel(); await sleep(1500 * (attempt + 1)); continue; }
      if (!r.ok) { r.body?.cancel(); throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); }
      if (as === 'json') return await r.json();
      if (as === 'text') return await r.text();
      r.body?.cancel(); return { status: r.status, url: r.url };
    } catch (e) {
      lastErr = e; if (e.status && e.status < 500 && e.status !== 429) throw e;
      if (attempt < retries) await sleep(1000 * (attempt + 1));
    } finally { clearTimeout(t); }
  }
  throw lastErr;
}

export async function pool(items, n, fn) {
  let i = 0; const out = new Array(items.length);
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: e }; } } }));
  return out;
}

// Jina reader (r.jina.ai) turns blocked pages (LinkedIn, DuckDuckGo, websites) into text. The free tier allows ~20 req/min,
// so calls are serialized with a gap. Set JINA_API_KEY in the environment to go faster.
let jinaChain = Promise.resolve();
const JINA_GAP = process.env.JINA_API_KEY ? 400 : 3500;
export function jina(url, { json = false, timeout = 45000 } = {}) {
  const run = async () => {
    const headers = {}; if (process.env.JINA_API_KEY) headers.Authorization = 'Bearer ' + process.env.JINA_API_KEY;
    if (json) headers.Accept = 'application/json';
    try { return await http('https://r.jina.ai/' + url, { as: json ? 'json' : 'text', headers, timeout, retries: 1 }); }
    finally { await sleep(JINA_GAP); }
  };
  const p = jinaChain.then(run, run); jinaChain = p.catch(() => {}); return p;
}

export async function webSearch(q) {
  const md = await jina('https://lite.duckduckgo.com/lite/?q=' + encodeURIComponent(q));
  const out = []; const seen = new Set(); const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g; let m;
  while ((m = re.exec(md))) {
    let url = m[2]; const ud = url.match(/[?&]uddg=([^&]+)/); if (ud) url = decodeURIComponent(ud[1]);
    if (/duckduckgo\.com|jina\.ai/.test(url) || seen.has(url)) continue; seen.add(url);
    const after = md.slice(m.index + m[0].length, m.index + m[0].length + 400).split(/\n\s*\n\s*\d+\./)[0];
    out.push({ title: m[1].replace(/\*\*/g, ''), url, snippet: after.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*#>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300) });
    if (out.length >= 10) break;
  }
  return out;
}
export async function readSite(url) {
  const j = await jina(url, { json: true });
  const d = j.data || {}; const content = d.content || '';
  let careers = ''; const re = /\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g; let m;
  while ((m = re.exec(content))) if (/career|jobs|join[- ]?us|hiring|vacanc|work[- ]with[- ]us/i.test(m[1] + ' ' + m[2]) && !/linkedin\.com\/(feed|posts)/.test(m[2])) { careers = m[2]; break; }
  const para = content.split('\n').map((s) => s.trim()).find((s) => s.length > 80 && !/^[[!#|*-]/.test(s)) || '';
  return { title: d.title || '', description: (d.description || para).slice(0, 400), url: d.url || url, careers, text: content.slice(0, 5000) };
}

// ---------- names / urls ----------
export const nameKey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '')
  .replace(/\b(inc|ltd|llc|gmbh|ag|sa|s\.a\.e|sae|egypt|group|technologies|technology|the|corp|corporation|co|limited|holding|holdings)\b/g, '').replace(/[^a-z0-9]/g, '');
export const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
export const SOCIAL_OR_AGGREGATOR = /linkedin\.|facebook\.|twitter\.|x\.com|instagram\.|youtube\.|wikipedia\.|crunchbase\.|glassdoor\.|indeed\.|bayt\.|wuzzuf\.|tiktok\.|github\.com|bloomberg\.|zoominfo\.|apollo\.io|rocketreach|f6s\.|clutch\.co|ensun\.|tracxn\.|pitchbook\.|dnb\.com|yelp\.|gov\.|medium\.com|reddit\.|quora\./i;

// ---------- classification (same rules as the app) ----------
export const SECTOR_RULES = [
  ['Research & Academia', /universit|academ|institute\b|research (center|centre|institute)/i],
  ['Automotive & Mobility', /automotive|driving|adas|vehicle|trucking|mobility|transport|rail|autosar/i],
  ['Robotics & Autonomy', /robot|humanoid|physical ai|embodied|autonom|drone|uav|manipulat|cobot|\bamr\b|exoskeleton/i],
  ['Aerospace & Defense', /defen[cs]e|aerospace|space|military|satellite|avionic|airplane/i],
  ['Semiconductors & Hardware', /semiconductor|silicon|chip|asic|fpga|\beda\b|photonics|mems|processor|hardware|electronics|sensor/i],
  ['Health & Bio', /health|medic|bio|pharma|drug|surgical|clinical|life science|genom/i],
  ['FinTech, Banking & Quant', /fintech|bank|payment|financ|quant|trading|insur|regtech|lending|credit|hedge/i],
  ['Telecom', /telecom|5g|telco/i],
  ['Cloud, Infra & MLOps', /cloud|inference|mlops|data platform|infrastructure|devtool|developer tool|observab|compute/i],
  ['Consulting & IT Services', /consult|it services|outsourc|tech hub/i],
  ['Industrial & Energy', /industrial|manufactur|automation|plc|factory|logistic|warehouse|energy|oil|mining|construction|agri|utilit|supply chain/i],
];
export const FOCUS_RULES = [
  ['LLMs & Generative AI', /\bllms?\b|large language|gen ?ai|generative|\bgpt|\brag\b|foundation model|transformer|agentic|ai agents?|multi-agent|diffusion/i],
  ['Computer Vision', /computer vision|\bcv\b|image|video|vision(?!-language-action)|object detection|\bocr\b|3d|nerf|gaussian|perception/i],
  ['NLP & Speech', /\bnlp\b|nlu|natural language|speech|\basr\b|\btts\b|voice|translation|conversational|chatbot/i],
  ['Arabic AI', /arabic/i],
  ['Reinforcement Learning', /reinforcement|\brl\b|rlhf|imitation/i],
  ['Robot Learning & VLA', /\bvlas?\b|embodied|robot learning|world model|physical ai|robot foundation/i],
  ['Robotics Software & ROS', /\bros\s?2?\b|robotics software|middleware|behavior tree/i],
  ['Perception, SLAM & Sensor Fusion', /perception|slam|locali[sz]ation|lidar|sensor fusion|state estimation|radar/i],
  ['Motion Planning & Controls', /motion planning|controls engineer|control systems|kinematic|\bmpc\b|whole-body|manipulation|locomotion/i],
  ['Autonomous Driving & ADAS', /adas|autonomous driving|self-driving|autonomous vehicle|driver monitoring|autonomous truck/i],
  ['Embedded & Firmware', /embedded|firmware|rtos|microcontroller|\bmcu|autosar|device driver|linux kernel/i],
  ['Edge AI & On-Device', /\bedge ai|on-device|tinyml|\bnpu|jetson|edge computing/i],
  ['GPU, CUDA & HPC', /cuda|\bgpus?\b|\bhpc\b|triton|tensorrt|high-performance computing|distributed training/i],
  ['ML Infrastructure & MLOps', /mlops|ml infra|ml systems|inference|model serving|vllm|kubernetes|ml platform|data engineering/i],
  ['Chip Design (ASIC/FPGA)', /asic|fpga|verilog|vhdl|\brtl\b|\bsoc\b|\beda\b|semiconductor|chip design|photonics|analog|mixed-signal/i],
  ['Simulation & Digital Twins', /simulat|digital twin|isaac|mujoco|omniverse|gazebo|synthetic data/i],
  ['Industrial Automation & PLC', /\bplc\b|scada|industrial automation|process control|factory automation|industrial ai/i],
  ['Mechatronics & Hardware', /mechatronic|mechanical engineer|actuat|hardware design|pcb|motor control|electronics design/i],
  ['Data Science & Analytics', /data scien|analytics|statistic|forecast|fraud|credit (risk|scoring)|quantitative/i],
  ['Search & Recommender Systems', /recommend|recsys|ranking|personali[sz]|retrieval/i],
  ['Healthcare & Bio AI', /medical|health|clinical|radiolog|biolog|drug|protein|genom|patholog|surgical/i],
  ['Drones & Aerial Systems', /drone|\buav|aerial|unmanned/i],
];
// Score every rule by how often it matches (earlier text counts double), so one stray word can't decide the sector.
// Pass the most reliable text first (tags / site description), noisy page text last.
const SECTOR_G = SECTOR_RULES.map(([k, re]) => [k, new RegExp(re.source, 'gi')]);
export const classifySector = (t, { min = 1 } = {}) => {
  const text = String(t || ''); const head = text.slice(0, 300);
  let best = ['AI Software & Products', 0];
  for (const [k, re] of SECTOR_G) {
    const n = (text.match(re) || []).length + (head.match(re) || []).length;
    if (n > best[1]) best = [k, n];
  }
  return best[1] >= min ? best[0] : 'AI Software & Products';
};
export const detectFocus = (t) => FOCUS_RULES.filter(([, re]) => re.test(t || '')).map(([n]) => n);
export const isEgyptText = (t) => /egypt|cairo|giza|alexandria|مصر|smart village|maadi|new cairo|6th of october|mansoura|heliopolis/i.test(t || '');
export const isMenaText = (t) => /egypt|cairo|saudi|riyadh|jeddah|uae|dubai|abu dhabi|emirates|qatar|doha|kuwait|bahrain|oman|jordan|amman|morocco|tunisia/i.test(t || '');
// Titles that are clearly AI / ML / robotics / embedded engineering (stricter than the in-app filter).
export const RELEVANT_TITLE = /\b(ai|a\.i\.|ml|machine learning|deep learning|data scien\w*|llms?|nlp|computer vision|vision engineer|perception|robot\w*|autonom\w*|embedded|firmware|cuda|gpu|inference|mlops|slam|controls engineer|speech|genai|generative|applied scientist|research scientist|research engineer|autopilot|motion planning|simulation engineer|fpga|asic|rtl|silicon|lidar|mechatronic\w*|reinforcement|adas|autosar|drone|uav|humanoid|manipulation|neural|edge ai|ml engineer|mle)\b/i;
export const RECRUITER = /recruit|staffing|talent|headhunt|manpower|hiring|jobs\b|careers\b|confidential|placement|hr solutions|employment|workforce|outsourcing/i;

export function levelFromTitle(t) {
  t = String(t).toLowerCase();
  if (/\bintern|internship|co-op|student|apprentice/.test(t)) return ['Intern'];
  if (/new grad|graduate|junior|\bjr\b|entry|associate\b|early career|fresh/.test(t)) return ['Entry / new grad'];
  if (/staff|principal|distinguished|director|head of|\bvp\b|architect/.test(t)) return ['Staff / principal'];
  if (/senior|\bsr\b|lead\b/.test(t)) return ['Senior'];
  return ['Mid'];
}

// ---------- json files ----------
export function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, file);
}

// Country / region from free text like "San Francisco, CA, USA" or "London, England, United Kingdom"
const COUNTRY_WORDS = { usa: 'United States', 'united states': 'United States', us: 'United States', uk: 'United Kingdom', 'united kingdom': 'United Kingdom', england: 'United Kingdom', uae: 'UAE', 'united arab emirates': 'UAE', ksa: 'Saudi Arabia', 'saudi arabia': 'Saudi Arabia', korea: 'South Korea', 'south korea': 'South Korea', 'czech republic': 'Czechia', türkiye: 'Turkey', turkiye: 'Turkey' };
const US_STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' '));
export const REGION_OF = (c) => {
  if (['United States', 'Canada'].includes(c)) return 'North America';
  if (['Brazil', 'Mexico', 'Argentina', 'Chile', 'Colombia', 'Uruguay', 'Peru'].includes(c)) return 'Latin America';
  if (['UAE', 'Saudi Arabia', 'Qatar', 'Israel', 'Jordan', 'Oman', 'Bahrain', 'Kuwait', 'Turkey', 'Lebanon'].includes(c)) return 'Middle East';
  if (['Egypt', 'Nigeria', 'Kenya', 'South Africa', 'Morocco', 'Tunisia', 'Rwanda', 'Ghana', 'Ethiopia', 'Algeria'].includes(c)) return 'Africa';
  if (['China', 'Japan', 'South Korea', 'India', 'Singapore', 'Taiwan', 'Hong Kong', 'Australia', 'New Zealand', 'Vietnam', 'Thailand', 'Malaysia', 'Indonesia', 'Philippines', 'Pakistan', 'Bangladesh'].includes(c)) return 'Asia-Pacific';
  return c ? 'Europe' : '';
};
export function countryFrom(text) {
  const first = String(text || '').split(/;|\s\/\s/)[0];
  const parts = first.split(',').map((s) => s.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; const low = p.toLowerCase();
    if (COUNTRY_WORDS[low]) return COUNTRY_WORDS[low];
    if (US_STATES.has(p)) return 'United States';
    if (/^[A-Z][a-z]+( [A-Z][a-z]+)*$/.test(p) && i === parts.length - 1 && parts.length > 1) return p;
  }
  return '';
}

// ---------- one posting, many sources ----------
// The same opening often shows up on the company's job board and on LinkedIn. Keep the job-board copy (it has the
// posting text and a reliable open/closed signal) and note where else it was seen. Only LinkedIn copies are merged away:
// two job-board postings with the same title (different cities, say) are real, separate openings.
export const normTitle = (t) => String(t || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').replace(/\s+/g, ' ').trim();
export function mergeCrossSourceJobs(jobs) {
  const keyOf = (j) => (j.companyId ? 'id:' + j.companyId : 'n:' + nameKey(j.company)) + '|' + normTitle(j.title);
  const boards = new Map();
  for (const j of jobs) if (j.source === 'ats') { const k = keyOf(j); if (!boards.has(k)) boards.set(k, j); }
  const out = []; let merged = 0;
  for (const j of jobs) {
    const twin = j.source === 'linkedin' && (j.companyId || nameKey(j.company)) ? boards.get(keyOf(j)) : null;
    if (!twin) { out.push(j); continue; }
    twin.alsoOn = uniq([...(twin.alsoOn || []), 'linkedin']);
    twin.altUrls = uniq([...(twin.altUrls || []), j.url]);
    if (!twin.companyLinkedIn && j.companyLinkedIn) twin.companyLinkedIn = j.companyLinkedIn;
    if (j.firstSeen && (!twin.firstSeen || j.firstSeen < twin.firstSeen)) twin.firstSeen = j.firstSeen;
    merged++;
  }
  return { jobs: out, merged };
}
