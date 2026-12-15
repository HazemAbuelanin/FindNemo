// Merges the 4 original datasets into one normalized dataset for the combined app.
// Usage: node build_data.mjs <raw.json from extract_sources.mjs> <out data.js> [fixlog.md]
import fs from 'node:fs';
import { excludeFromDataset } from './exclude.mjs';

const [rawPath, outPath, logPath] = process.argv.slice(2);
const R = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
const log = [];
const note = (s) => log.push(s);

// ---------------------------------------------------------------- helpers
const uniq = (a) => [...new Set(a.filter(Boolean).map((s) => String(s).trim()).filter(Boolean))];
const splitList = (s) => (Array.isArray(s) ? s : String(s || '').split(/[,;]+/)).map((x) => String(x).trim()).filter(Boolean);
const norm = (s) => String(s || '').toLowerCase()
  .replace(/\(.*?\)/g, '')
  .replace(/\b(inc|ltd|llc|gmbh|ag|sa|s\.a\.e|egypt|group|technologies|technology|the|corp|corporation|co)\b/g, '')
  .replace(/[^a-z0-9]/g, '');
const slug = (s) => String(s).toLowerCase().replace(/\(.*?\)/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------------------------------------------------------------- verified fixes (checked live on 2026-12-13)
const URL_FIXES = {
  'http://x2robot.com/en/join': 'https://x2robot.com/en/join',
  'http://enovarobotics.com/': 'https://enovarobotics.com/',
  'https://areeb.technology': 'https://www.areebtechnology.com',
  'https://bbiconsultancy.com': 'https://bbi-consultancy.com',
  'https://www.microsoft.com/en-us/research/lab/advanced-technology-lab-cairo/': 'https://www.microsoft.com/en-us/research/',
  'https://vois.vodafone.com': 'https://careers.vodafone.com',
  'https://goodix.com': 'https://www.goodix.com/en',
  'https://bosch.com.eg': 'https://www.bosch-middleeast.com',
  'https://leoni.com/en/career/': 'https://www.leoni.com',
  'https://apptronik.com/careers': 'https://apptronik.com/',
  'https://www.bell-labs.com/about/careers/': 'https://www.nokia.com/careers/',
  'https://www.appier.com/en/careers': 'https://www.appier.com',
  'https://www.amii.ca/careers/': 'https://www.amii.ca/',
  'https://aurora.tech/careers/dff3de6a-d620-46ce-88b6-347f433f370e': 'https://aurora.tech/careers',
  'https://www.saab.com/career/job-opportunities/senior-c-robotics-software-engineer-onboard-systems': 'https://www.saab.com/career',
  'https://careers.mediatek.com': 'https://www.mediatek.com',
  'https://careers.mediatek.com/': 'https://www.mediatek.com',
  // domains that no longer resolve -> removed (the app offers web-search links instead)
  'https://www.future-group.com': '',
  'https://globaltronics.com.eg': '',
  'https://seitechsolutions.com': '',
};
const ATS_FIXES = {
  'greenhouse:xai': '', 'lever:mistral': '',
  'greenhouse:runwayml': 'ashby:runway-ml', 'greenhouse:wayve': 'ashby:wayve',
  'greenhouse:cerebrassystems': 'ashby:cerebras', 'ashby:fireworks-ai': 'ashby:fireworks',
  'greenhouse:nubank': 'ashby:nubank',
};
const CLOSED_JOB_URLS = new Set(['https://jobs.workable.com/view/rxp2yW8HrwEerookeZ9UiK/remote-machine-learning-engineer-in-egypt-at-nogood']);
// Job-aggregator homepages / search pages: not company-specific, so not useful as a "careers" link.
const GENERIC_URL = /^https?:\/\/(www\.)?(linkedin\.com|eg\.indeed\.com|indeed\.com|bayt\.com|drjobpro\.com|naukrigulf\.com|eg\.expertini\.com|jobs\.guaqai\.me)(\/|$)/i;

const fixUrl = (u, who) => {
  u = String(u || '').trim();
  if (!u) return '';
  if (u in URL_FIXES) { note(`- **${who}**: link \`${u}\` → ${URL_FIXES[u] ? '`' + URL_FIXES[u] + '`' : 'removed (domain no longer resolves)'}`); u = URL_FIXES[u]; }
  if (GENERIC_URL.test(u)) return '';
  return u;
};

// Duplicates the name-normalizer cannot see (same organization, different naming).
const MANUAL_MERGE = {
  egypt: [
    ['Dell Technologies Egypt (CoE)', 'Dell Technologies Egypt CoE'],
    ['Egypt-Japan Univ. of Science & Tech. (E-JUST)', 'Egypt-Japan University of Science & Technology (E-JUST)'],
    ['Egyrobo / Infinity Robotics / EMTech', 'Egyrobo for Robotic Systems S.A.E.'],
    ['IBM Egypt', 'IBM Egypt Client Innovation Centers'],
    ['Mansoura University (FCI)', 'Mansoura University & Mansoura Robotics Club'],
    ['Microsoft Egypt (ATLC / Dev Center)', 'Microsoft Advanced Technology Lab in Cairo (ATLC)'],
    ['Nile University — Center for Informatics Science (CIS)', 'Nile University (SESC & BHSRL)'],
    ['Siemens (DISW / EDA)', 'Siemens EDA'],
    ['Smart Eye AB (Egypt)', 'Smart Eye / Affectiva Egypt'],
  ],
  global: [
    ['Bosch BCAI', 'Bosch (incl. Bosch Rexroth & Sensortec)'],
    ['Intel OpenVINO', 'Intel'],
    ['NAVER & NAVER LABS Europe', 'NAVER LABS (incl. Europe)'],
    ['Siemens AI Lab', 'Siemens (incl. Siemens EDA)'],
    ['Woven by Toyota & TRI', 'Woven by Toyota'],
  ],
};
const NAME_OVERRIDE = {
  'Siemens AI Lab': 'Siemens', 'Bosch BCAI': 'Bosch', 'Intel OpenVINO': 'Intel', 'Woven by Toyota & TRI': 'Woven by Toyota & TRI',
  'Nile University — Center for Informatics Science (CIS)': 'Nile University', 'Mansoura University (FCI)': 'Mansoura University',
  'Microsoft Egypt (ATLC / Dev Center)': 'Microsoft Egypt (ATLC / Dev Center)', 'GlobalFoundries (InfiniLink)': 'GlobalFoundries Egypt (InfiniLink)',
  'EGROBOTS': 'Egrobots', 'Leoni Egypt': 'LEONI Egypt', 'Cairo University (FCAI & Engineering)': 'Cairo University',
  'Ain Shams University (FCIS)': 'Ain Shams University', 'Alexandria University (AleQCG)': 'Alexandria University',
};

// ---------------------------------------------------------------- taxonomies
const SECTOR_RULES = [
  ['Research & Academia', /universit|academ|institute\b|research (center|centre|institute)|national.*(lab|center)|\bR\. Research/i],
  ['Automotive & Mobility', /automotive|driving|adas|vehicle|trucking|mobility|transport|rail|autosar/i],
  ['Robotics & Autonomy', /robot|humanoid|physical ai|embodied|autonom|drone|uav|manipulat|cobot|\bamr\b|exoskeleton/i],
  ['Aerospace & Defense', /defen[cs]e|aerospace|space|military|satellite|avionic/i],
  ['Semiconductors & Hardware', /semiconductor|silicon|chip|asic|fpga|\beda\b|photonics|mems|processor|hardware|electronics|sensor/i],
  ['Health & Bio', /health|medic|bio|pharma|drug|surgical|clinical|life science|genom/i],
  ['FinTech, Banking & Quant', /fintech|bank|payment|financ|quant|trading|insur|regtech|lending|credit|hedge/i],
  ['Telecom', /telecom|5g|telco/i],
  ['Cloud, Infra & MLOps', /cloud|inference|mlops|data platform|infrastructure|devtool|developer tool|observab|compute/i],
  ['Consulting & IT Services', /consult|it services|outsourc|delivery|tech hub|services/i],
  ['Industrial & Energy', /industrial|manufactur|automation|plc|factory|logistic|warehouse|energy|oil|mining|construction|agri|utilit/i],
];
const SECTOR_FROM_SOURCE = {
  'Frontier & Big Tech': 'Frontier AI & Big Tech', 'Physical AI & Robotics': 'Robotics & Autonomy',
  'Semiconductors & Edge': 'Semiconductors & Hardware', 'Biotech & Scientific ML': 'Health & Bio',
  'Quant, FinTech, Cyber & Defense': 'FinTech, Banking & Quant', 'Research Lab / Institute': 'Research & Academia',
  'AI Cloud, Inference & MLOps': 'Cloud, Infra & MLOps',
  A: 'Robotics & Autonomy', C: 'Semiconductors & Hardware', D: 'Industrial & Energy', E: 'Automotive & Mobility',
  F: 'Aerospace & Defense', R: 'Research & Academia',
};
function classifySector(industry, sourceCat) {
  const mapped = SECTOR_FROM_SOURCE[sourceCat];
  if (mapped === 'Research & Academia' || mapped === 'Frontier AI & Big Tech') return mapped;
  for (const [name, re] of SECTOR_RULES) if (re.test(industry || '')) return name;
  return mapped || 'AI Software & Products';
}

const FOCUS_RULES = [
  ['LLMs & Generative AI', /\bllms?\b|large language|gen ?ai|generative|\bgpt|\brag\b|foundation model|transformer|agentic|ai agents?|multi-agent|prompt|diffusion/i],
  ['Computer Vision', /computer vision|\bcv\b|image|video|vision(?!-language-action)|object detection|\bocr\b|face|3d|nerf|gaussian|perception/i],
  ['NLP & Speech', /\bnlp\b|nlu|nlg|natural language|speech|\basr\b|\btts\b|\bstt\b|voice|translation|conversational|chatbot|dialect/i],
  ['Arabic AI', /arabic/i],
  ['Reinforcement Learning', /reinforcement|\brl\b|rlhf|grpo|imitation/i],
  ['Robot Learning & VLA', /\bvlas?\b|embodied|robot learning|world model|physical ai|robot foundation|policy learning/i],
  ['Robotics Software & ROS', /\bros\s?2?\b|robotics software|robotics sw|middleware|behavior tree|robot runtime/i],
  ['Perception, SLAM & Sensor Fusion', /perception|slam|locali[sz]ation|lidar|sensor fusion|state estimation|mapping|radar/i],
  ['Motion Planning & Controls', /motion planning|\bplanning\b|controls?\b|control systems|kinematic|\bmpc\b|whole-body|manipulation|locomotion|dynamics/i],
  ['Autonomous Driving & ADAS', /adas|autonomous driving|self-driving|autonomous vehicle|autoware|driver monitoring|autonomous truck|\bav\b|l4\b/i],
  ['Embedded & Firmware', /embedded|firmware|rtos|microcontroller|\bmcu|autosar|bare-metal|device driver|linux kernel/i],
  ['Edge AI & On-Device', /\bedge\b|on-device|tinyml|\bnpu|jetson/i],
  ['GPU, CUDA & HPC', /cuda|\bgpus?\b|\bhpc\b|triton|tensorrt|high-performance|distributed training|kernels?\b/i],
  ['ML Infrastructure & MLOps', /mlops|ml infra|ml systems|inference|serving|vllm|kubernetes|\bk8s\b|ml platform|data engineering|feature store|ci\/cd/i],
  ['Chip Design (ASIC/FPGA)', /asic|fpga|verilog|vhdl|\brtl\b|\bsoc\b|\beda\b|semiconductor|chip design|verification|photonics|analog|mixed-signal|serdes/i],
  ['Simulation & Digital Twins', /simulat|digital twin|isaac|mujoco|omniverse|gazebo|synthetic data/i],
  ['Industrial Automation & PLC', /\bplc\b|scada|industrial automation|process control|factory automation|\bdcs\b|industrial ai/i],
  ['Mechatronics & Hardware', /mechatronic|mechanical|actuat|hardware design|pcb|motor control|electronics design/i],
  ['Data Science & Analytics', /data scien|analytics|statistic|forecast|fraud|credit (risk|scoring)|tabular|quantitative/i],
  ['Search & Recommender Systems', /recommend|recsys|\bsearch\b|ranking|personali[sz]|retrieval/i],
  ['Healthcare & Bio AI', /medical|health|clinical|radiolog|biolog|drug|protein|genom|patholog|surgical/i],
  ['Drones & Aerial Systems', /drone|\buav|aerial|unmanned/i],
];
const detectFocus = (text) => FOCUS_RULES.filter(([, re]) => re.test(text)).map(([n]) => n);

const WORK_TYPE = {
  ai: { 1: 'Fundamental / core AI research', 2: 'Advanced ML engineering', 3: 'Applied ML engineering', 4: 'ML infrastructure & hardware', 5: 'AI integration & consulting' },
  egrob: { 'Tier 1': 'Direct robotics', 'Tier 2': 'Robotics enablers', 'Tier 3': 'Transferable engineering', 'Tier 4': 'Adjacent engineering', Research: 'Research & academia' },
  glrob: { Direct: 'Direct robotics', Hybrid: 'Robotics enablers', Adjacent: 'Adjacent engineering' },
};
const REL_RANK = { Core: 3, Strong: 2, Adjacent: 1 };
const relevanceFrom = {
  egai: (t) => ({ T1: 'Core', T2: 'Core', T3: 'Strong', T4: 'Strong', T5: 'Adjacent' }[t] || 'Strong'),
  glai: (tiers) => { const m = Math.min(...tiers.map((t) => +t.replace(/\D/g, ''))); return m <= 2 ? 'Core' : m <= 4 ? 'Strong' : 'Adjacent'; },
  egrob: (t) => ({ 'Tier 1': 'Core', 'Tier 2': 'Strong', 'Tier 3': 'Strong', 'Tier 4': 'Adjacent', Research: 'Strong' }[t] || 'Strong'),
  glrob: (t) => ({ Direct: 'Core', Hybrid: 'Strong', Adjacent: 'Adjacent' }[t] || 'Strong'),
};

// ---------------------------------------------------------------- geography
const US_STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
const COUNTRY_ALIASES = {
  us: 'United States', usa: 'United States', 'united states': 'United States', 'u.s.': 'United States',
  uk: 'United Kingdom', 'united kingdom': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom',
  uae: 'UAE', 'abu dhabi': 'UAE', dubai: 'UAE', 'united arab emirates': 'UAE', ksa: 'Saudi Arabia', 'saudi arabia': 'Saudi Arabia', riyadh: 'Saudi Arabia',
  ch: 'Switzerland', se: 'Sweden', at: 'Austria', de: 'Germany', fr: 'France', nl: 'Netherlands', dk: 'Denmark', no: 'Norway', fi: 'Finland',
  korea: 'South Korea', 'south korea': 'South Korea', seoul: 'South Korea', 'hong kong': 'Hong Kong', prc: 'China', shanghai: 'China', beijing: 'China', shenzhen: 'China', hangzhou: 'China',
  tokyo: 'Japan', singapore: 'Singapore', bengaluru: 'India', bangalore: 'India', toronto: 'Canada', montreal: 'Canada', on: 'Canada', qc: 'Canada', bc: 'Canada', ab: 'Canada',
  london: 'United Kingdom', paris: 'France', munich: 'Germany', zurich: 'Switzerland', berlin: 'Germany', amsterdam: 'Netherlands', eindhoven: 'Netherlands',
  'san francisco': 'United States', 'new york': 'United States', 'mountain view': 'United States', 'menlo park': 'United States', redmond: 'United States', seattle: 'United States',
  'palo alto': 'United States', boston: 'United States', pittsburgh: 'United States', 'santa clara': 'United States', austin: 'United States',
  türkiye: 'Turkey', turkiye: 'Turkey', istanbul: 'Turkey', ankara: 'Turkey',
  cairo: 'Egypt', giza: 'Egypt', alexandria: 'Egypt', taipei: 'Taiwan', hsinchu: 'Taiwan', 'czech republic': 'Czechia', czechia: 'Czechia', 'the netherlands': 'Netherlands',
};
const KNOWN_COUNTRIES = new Set(['United States', 'United Kingdom', 'Germany', 'France', 'Switzerland', 'Canada', 'China', 'Japan', 'South Korea', 'India', 'Singapore', 'UAE', 'Saudi Arabia', 'Qatar', 'Egypt', 'Netherlands', 'Sweden', 'Denmark', 'Norway', 'Finland', 'Austria', 'Italy', 'Spain', 'Belgium', 'Ireland', 'Poland', 'Czechia', 'Estonia', 'Portugal', 'Taiwan', 'Hong Kong', 'Australia', 'New Zealand', 'Brazil', 'Mexico', 'Argentina', 'Chile', 'Colombia', 'Nigeria', 'Kenya', 'South Africa', 'Morocco', 'Tunisia', 'Rwanda', 'Ghana', 'Ethiopia', 'Turkey', 'Greece', 'Luxembourg', 'Hungary', 'Romania', 'Ukraine', 'Lithuania', 'Slovenia', 'Jordan', 'Oman', 'Bahrain', 'Kuwait', 'Vietnam', 'Thailand', 'Malaysia', 'Indonesia', 'Philippines', 'Pakistan', 'Bangladesh', 'Iceland', 'Croatia', 'Serbia', 'Bulgaria', 'Slovakia', 'Latvia', 'Cyprus', 'Malta', 'Uruguay', 'Peru']);
const REGION_OF = (c) => {
  if (['United States', 'Canada'].includes(c)) return 'North America';
  if (['Brazil', 'Mexico', 'Argentina', 'Chile', 'Colombia', 'Uruguay', 'Peru'].includes(c)) return 'Latin America';
  if (['UAE', 'Saudi Arabia', 'Qatar', 'Jordan', 'Oman', 'Bahrain', 'Kuwait', 'Turkey'].includes(c)) return 'Middle East';
  if (['Egypt', 'Nigeria', 'Kenya', 'South Africa', 'Morocco', 'Tunisia', 'Rwanda', 'Ghana', 'Ethiopia'].includes(c)) return 'Africa';
  if (['China', 'Japan', 'South Korea', 'India', 'Singapore', 'Taiwan', 'Hong Kong', 'Australia', 'New Zealand', 'Vietnam', 'Thailand', 'Malaysia', 'Indonesia', 'Philippines', 'Pakistan', 'Bangladesh'].includes(c)) return 'Asia-Pacific';
  if (KNOWN_COUNTRIES.has(c)) return 'Europe';
  return '';
};
function countryOf(hq) {
  // Try the first listed HQ first, then the remaining "/"-separated ones (e.g. "Miami / Chicago, US").
  for (const seg of String(hq || '').replace(/\(.*?\)/g, '').split(/\s\/\s|;|\s&\s/)) {
    const parts = seg.split(',').map((s) => s.trim()).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; const low = p.toLowerCase();
      if (KNOWN_COUNTRIES.has(p)) return p;
      if (COUNTRY_ALIASES[low]) return COUNTRY_ALIASES[low];
      if (US_STATES.includes(p)) return 'United States';
    }
  }
  const low = String(hq || '').toLowerCase();
  for (const [k, v] of Object.entries(COUNTRY_ALIASES)) if (k.length > 3 && low.includes(k)) return v;
  for (const c of KNOWN_COUNTRIES) if (low.includes(c.toLowerCase())) return c;
  return '';
}
const EG_AREAS = [
  ['West Cairo & Giza', /smart village|giza|october|zayed|dokki|mohandess|abou rawash|abu rawash|haram/i],
  ['East Cairo', /new cairo|maadi|heliopolis|nasr city|almaz|settlement|tagamo|\bcfc\b|new capital|\bnac\b|katameya|shorouk|rehab|mokattam/i],
  ['Alexandria & Borg El Arab', /alex|borg/i],
  ['Eastern Industrial Belt', /10th|ramadan|badr|obour|ain sokhna|suez|port said|ismailia/i],
  ['Delta & Upper Egypt', /mansoura|tanta|assiut|asyut|aswan|damietta|zagazig|menoufia|minya|sohag|qena|benha|luxor|delta|upper egypt|kafr/i],
  ['Remote / Nationwide', /remote|nationwide/i],
  ['Cairo (central / unspecified)', /cairo/i],
];
const egArea = (loc) => (EG_AREAS.find(([, re]) => re.test(loc || '')) || ['Egypt (other)'])[0];

// ---------------------------------------------------------------- source → partial records
const parts = [];
const add = (p) => parts.push(p);

[...R.egAi.PRIMARY_COMPANIES_RAW.map((r, i) => [r, 'pri_' + (i + 1), 'Verified core']), ...R.egAi.SECONDARY_COMPANIES_RAW.map((r, i) => [r, 'sec_' + (i + 1), 'Directory-listed'])]
  .forEach(([r, sid, listType]) => {
    const [name, location, country, industry, tier, allTiers, activities, domains, teams, products, titles, website, careers] = r;
    const tierNums = splitList(allTiers).map((t) => +t.replace(/\D/g, ''));
    add({
      src: 'egai', sid: 'egai:' + sid, scope: 'egypt', field: 'ai', name, industry,
      location, parent: country, sourceCat: '',
      relevance: relevanceFrom.egai(tier), workTypes: tierNums.map((n) => WORK_TYPE.ai[n]),
      summary: activities, products, teams: splitList(teams), skills: splitList(domains), jobTitles: splitList(titles),
      website: fixUrl(website, name), careersUrl: fixUrl(careers, name),
      tierLabel: `Egypt AI/ML DB · ${tier} (${allTiers}) · ${listType}`,
    });
  });

R.egAi.RESEARCH_ORGS.forEach((o, i) => add({
  src: 'egai', sid: 'egai:res_' + (i + 1), scope: 'egypt', field: 'ai', name: o.name, industry: o.type,
  location: o.loc, parent: 'Egypt', sourceCat: 'Research Lab / Institute', relevance: 'Strong', workTypes: ['Research & academia'],
  summary: o.domains, products: o.projects, teams: [], skills: splitList(o.domains), jobTitles: [],
  website: fixUrl(o.url, o.name), careersUrl: '',
  extraNotes: [['Entry pathways', o.pathways]], tierLabel: 'Egypt AI/ML DB · Research organization',
}));

R.egRob.CORE_ENTITIES.forEach((e) => {
  const notes = [];
  if (e.flagNote) notes.push(['Flag', e.flagNote]);
  if (e.mncAudit) notes.push([`Multinational audit: ${e.mncAudit.verdict}`, e.mncAudit.detail]);
  add({
    src: 'egrob', sid: 'egrob:' + e.id, scope: 'egypt', field: 'robotics', name: e.name, industry: e.industry,
    location: e.location, corridor: e.corridor, parent: e.parentCountry, sourceCat: e.category,
    relevance: relevanceFrom.egrob(e.tier), workTypes: [WORK_TYPE.egrob[e.tier]],
    summary: e.products, relevanceNote: e.relevanceScope, products: '', teams: e.teams, skills: [...e.skills, ...e.domains], jobTitles: e.jobTitles,
    website: fixUrl(e.website, e.name), careersUrl: fixUrl(e.careersUrl, e.name),
    hiring: { Active: 'Actively hiring', 'Rolling CV': 'Rolling CV', 'No Public Openings': 'No public openings', Historical: 'Hired in the past' }[e.hiringStatus] || '',
    activeRoles: e.activeRoles, junior: e.juniorFriendly ? true : null, extraNotes: notes,
    tierLabel: `Egypt Robotics DB · ${e.tier} · ${R.egRob.CAT_NAMES[e.category] || e.category}`,
  });
});

R.glAi.DEFAULT_COMPANIES.forEach((c) => {
  let ats = c.ats || '';
  if (ats in ATS_FIXES) { note(`- **${c.name}**: job-board ID \`${ats}\` → ${ATS_FIXES[ats] ? '`' + ATS_FIXES[ats] + '`' : 'removed (no public board found)'}`); ats = ATS_FIXES[ats]; }
  add({
    src: 'glai', sid: 'glai:' + c.id, scope: 'global', field: 'ai', name: c.name, industry: c.category,
    hq: c.hq, locations: c.locs, regionHint: c.region, sourceCat: c.category,
    relevance: relevanceFrom.glai(c.tiers), workTypes: c.tiers.map((t) => WORK_TYPE.ai[+t.replace(/\D/g, '')]),
    summary: c.activities, products: c.products, teams: [], skills: splitList(c.specs), jobTitles: [],
    website: '', careersUrl: fixUrl(c.url, c.name), ats,
    visa: { Yes: 'Sponsors visas', Restricted: 'Restricted', Unverified: 'Unverified' }[c.visa] || '',
    tierLabel: `Global AI/ML Atlas · ${c.tiers.join(', ')} · ${c.category}`,
  });
});

R.glRob.BASE_COMPANIES.forEach((c) => add({
  src: 'glrob', sid: 'glrob:' + c.id, scope: 'global', field: 'robotics', name: c.name, industry: c.industry,
  hq: c.hq, locations: c.hq, regionHint: c.region, sourceCat: '',
  relevance: relevanceFrom.glrob(c.tier), workTypes: [WORK_TYPE.glrob[c.tier]],
  summary: c.relevance, products: c.products, teams: splitList(c.teams), skills: splitList(c.disciplines), jobTitles: splitList(c.jobTitles),
  website: '', careersUrl: fixUrl(c.careersUrl, c.name),
  tierLabel: `Global Robotics DB · ${c.tier} · ${c.industry}`,
}));

// ---------------------------------------------------------------- merge duplicates within each scope
const manualKey = {};
for (const [scope, pairs] of Object.entries(MANUAL_MERGE)) for (const [a, b] of pairs) manualKey[scope + '|' + norm(b)] = norm(a);
const groups = new Map();
for (const p of parts) {
  let k = norm(p.name); k = manualKey[p.scope + '|' + k] || k;
  const key = p.scope + '|' + k;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(p);
}
const SRC_LABEL = { egai: 'Egypt AI/ML', egrob: 'Egypt Robotics', glai: 'Global AI/ML', glrob: 'Global Robotics' };
const HIRING_RANK = { 'Actively hiring': 5, 'Rolling CV': 4, 'No public openings': 3, 'Hired in the past': 2, '': 0 };

const companies = [];
const usedIds = new Set();
let merges = 0;
for (const [, g] of groups) {
  const names = uniq(g.map((p) => p.name));
  if (g.length > 1) { merges += g.length - 1; note(`- Merged duplicate: ${g.map((p) => `"${p.name}" (${SRC_LABEL[p.src]})`).join(' + ')}`); }
  const override = g.map((p) => NAME_OVERRIDE[p.name]).find(Boolean);
  const name = override || [...names].sort((a, b) => a.length - b.length)[0];
  const scope = g[0].scope;
  let id = slug(name) + (scope === 'egypt' ? '-eg' : '');
  while (usedIds.has(id)) id += '-x';
  usedIds.add(id);

  const best = [...g].sort((a, b) => REL_RANK[b.relevance] - REL_RANK[a.relevance])[0];
  const sector = classifySector(best.industry + ' ' + (best.sourceCat === 'Research Lab / Institute' ? 'institute' : ''), best.sourceCat);
  const skills = uniq(g.flatMap((p) => p.skills));
  const fullText = g.map((p) => [p.name, p.industry, p.summary, p.relevanceNote, p.products, p.teams.join(' '), p.skills.join(' '), p.jobTitles.join(' ')].join(' ')).join(' ');

  let country, region, area = '', origin = '';
  if (scope === 'egypt') {
    country = 'Egypt'; region = 'Africa';
    const loc = g.map((p) => p.location).find(Boolean) || '';
    const corridor = g.map((p) => p.corridor).find(Boolean);
    area = corridor === 'East Cairo' ? 'East Cairo' : corridor === 'West Cairo' ? 'West Cairo & Giza' : corridor || egArea(loc);
    const parents = uniq(g.map((p) => p.parent));
    origin = parents.some((x) => !/^egypt( \/ custom)?$/i.test(x)) && !parents.every((x) => /^egypt/i.test(x)) ? 'Multinational branch' : 'Egyptian company';
  } else {
    const hq = g.map((p) => p.hq).find(Boolean) || '';
    country = countryOf(hq);
    region = REGION_OF(country) || (g[0].regionHint === 'Latin America & Africa' ? 'Latin America' : g[0].regionHint) || '';
    if (!country) note(`- ⚠ could not resolve country for "${name}" (HQ: ${hq})`);
  }

  const hiring = g.map((p) => p.hiring || '').sort((a, b) => HIRING_RANK[b] - HIRING_RANK[a])[0];
  const companyRec = {
    id, name, aliases: names.filter((n) => n !== name), scope,
    fields: uniq(g.map((p) => p.field)), sources: uniq(g.map((p) => p.src)), sourceIds: g.map((p) => p.sid),
    sector, relevance: best.relevance, workTypes: uniq(g.flatMap((p) => p.workTypes)),
    focus: detectFocus(fullText),
    country, region, area, origin,
    hq: g.map((p) => p.hq || p.location).find(Boolean) || '',
    locations: uniq(g.map((p) => p.locations || p.location)).join(' · '),
    parentCountry: scope === 'egypt' ? uniq(g.map((p) => p.parent)).join(' / ') : '',
    industry: uniq(g.map((p) => p.industry)).join(' · '),
    summary: g.map((p) => p.summary).find(Boolean) || '',
    products: uniq(g.map((p) => p.products)).join(' · '),
    teams: uniq(g.flatMap((p) => p.teams)), skills, jobTitles: uniq(g.flatMap((p) => p.jobTitles)),
    website: g.map((p) => p.website).find(Boolean) || '',
    careersUrl: g.map((p) => p.careersUrl).find(Boolean) || '',
    ats: g.map((p) => p.ats).find(Boolean) || '',
    visa: g.map((p) => p.visa).find(Boolean) || '',
    hiring: hiring || 'Unknown', activeRoles: uniq(g.map((p) => p.activeRoles)).join('; '),
    junior: g.some((p) => p.junior === true) ? true : null,
    profiles: g.map((p) => ({ source: SRC_LABEL[p.src], tier: p.tierLabel, summary: p.summary, relevanceNote: p.relevanceNote || '', products: p.products || '' })),
    notes: g.flatMap((p) => p.extraNotes || []).map(([label, text]) => ({ label, text })),
  };
  companies.push(companyRec);
}

// ---------------------------------------------------------------- jobs
const byScopeName = new Map();
for (const c of companies) for (const n of [c.name, ...c.aliases]) byScopeName.set(c.scope + '|' + norm(n), c);
const JOB_COMPANY_ALIAS = { 'BCG X Egypt': 'Boston Consulting Group (BCG X)', 'TII Abu Dhabi': 'Technology Innovation Institute (TII)' };
const findCompany = (scope, name) => byScopeName.get(scope + '|' + norm(JOB_COMPANY_ALIAS[name] || name)) || companies.find((c) => c.scope === scope && (norm(c.name).startsWith(norm(name)) || norm(name).startsWith(norm(c.name))) && norm(name).length >= 4);

function levelsFromExp(exp, cat) {
  if (/intern|student|candidate|phd/i.test(exp)) return ['Intern'];
  const m = String(exp).match(/(\d+)/);
  if (!m) return [{ fresh: 'Entry / new grad', mid: 'Mid', senior: 'Senior' }[cat] || 'Mid'];
  const n = +m[1];
  return [n <= 1 ? 'Entry / new grad' : n <= 4 ? 'Mid' : n <= 7 ? 'Senior' : 'Staff / principal'];
}
const levelsFromText = (s) => uniq(String(s).split('/').map((t) => t.trim().toLowerCase()).map((t) =>
  /intern|fellow/.test(t) ? 'Intern' : /new grad/.test(t) ? 'Entry / new grad' : /mid/.test(t) ? 'Mid' : /senior/.test(t) ? 'Senior' : /staff|principal/.test(t) ? 'Staff / principal' : ''));

const jobs = [];
let unlinkedJobs = 0;
R.egAi.ACTIVE_JOBS.forEach((j, i) => {
  const c = findCompany('egypt', j.company); if (!c) unlinkedJobs++;
  const closed = CLOSED_JOB_URLS.has(j.url) || /closed/i.test(j.status);
  if (CLOSED_JOB_URLS.has(j.url)) note(`- Job "${j.title}" at ${j.company}: posting is gone (HTTP 410) → marked Closed`);
  jobs.push({ id: 'egj' + (i + 1), scope: 'egypt', companyId: c?.id || '', company: j.company, title: j.title, focus: j.spec, location: j.loc,
    levels: levelsFromExp(j.exp, j.expCat), experience: j.exp, stack: j.skills, comp: '', visa: '',
    status: closed ? 'Closed' : /rolling/i.test(j.status) ? 'Rolling' : 'Open', statusNote: j.status, url: fixUrl(j.url, j.company) || j.url, asOf: 'Dec 2026' });
});
R.glAi.VERIFIED_JOBS.forEach((j, i) => {
  const c = findCompany('global', j.company); if (!c) unlinkedJobs++;
  jobs.push({ id: 'glj' + (i + 1), scope: 'global', companyId: c?.id || '', company: j.company, title: j.role, focus: '', location: j.loc,
    levels: levelsFromText(j.level), experience: j.level, stack: j.stack, comp: j.comp, visa: j.visa,
    status: j.status === 'Active' ? 'Open' : j.status, statusNote: j.status, url: fixUrl(j.url, j.company) || j.url, asOf: 'Dec 2026' });
});
// Job evidence feeds the company hiring / junior signals.
for (const j of jobs) {
  const c = companies.find((x) => x.id === j.companyId); if (!c) continue;
  if (j.status !== 'Closed' && HIRING_RANK['Actively hiring'] > HIRING_RANK[c.hiring === 'Unknown' ? '' : c.hiring]) c.hiring = 'Actively hiring';
  if (j.status !== 'Closed' && j.levels.some((l) => l === 'Intern' || l === 'Entry / new grad')) c.junior = true;
}
R.egAi.HISTORICAL_TEAMS.forEach((t) => {
  const c = findCompany('egypt', t.company);
  if (!c) { note(`- ⚠ historical team for unknown company "${t.company}"`); return; }
  c.notes.push({ label: `Known team: ${t.role}`, text: `${t.spec}. ${t.note} — Suggested action: ${t.action}` });
  if (c.hiring === 'Unknown') c.hiring = 'No public openings';
  c.outreach = true;
});

// cross-scope links (e.g. Valeo Egypt ↔ Valeo global)
const globalByNorm = new Map(companies.filter((c) => c.scope === 'global').flatMap((c) => [c.name, ...c.aliases].map((n) => [norm(n), c])));
for (const c of companies.filter((x) => x.scope === 'egypt')) {
  const g = [c.name, ...c.aliases].map((n) => globalByNorm.get(norm(n))).find(Boolean);
  if (g) { c.related = g.id; g.related = c.id; }
}

// ---------------------------------------------------------------- reference tables
const nameToId = (n) => { const c = findCompany('global', n) || findCompany('egypt', n); return c ? c.id : ''; };
const reference = {
  skills: [
    ...R.egAi.SKILLS_DATA.map((s) => ({ scope: 'Egypt', area: s.area, skills: s.skills, frameworks: s.fw, infra: s.infra, employers: s.employers, demand: s.demand })),
    ...R.glAi.SKILLS_DATA.map((s) => ({ scope: 'Global', area: s.domain.replace(/^\d+\.\s*/, ''), skills: s.skills, frameworks: s.frameworks, infra: s.hw, employers: s.employers, demand: s.demand })),
  ],
  roboticsDomains: R.glRob.TECHNICAL_DOMAINS.map((d) => ({ name: d.name.replace(/^\d+\.\s*/, ''), desc: d.desc, keywords: d.keywords, teams: d.teams, titles: d.titles,
    companies: d.companies.map((n) => ({ name: n, id: nameToId(n) })) })),
  jobFunctions: R.glRob.JOB_FUNCTIONS.map((f) => ({ ...f, fn: f.fn.replace(/^\d+\.\s*/, '') })),
  compUS: R.glRob.US_COMP.map(({ label, range, pct }) => ({ label, range, pct })),
  compIntl: R.glRob.INTL_COMP.map(({ label, range, pct }) => ({ label, range, pct })),
  valuations: R.glRob.EMERGING_VALUATIONS.map((v) => ({ ...v, id: nameToId(v.name) })),
  clusters: R.glRob.TRANSFERABLE_CLUSTERS.map((c) => ({ ...c, title: c.title.replace(/^\d+\.\s*/, '') })),
  regions: R.glAi.REGIONS_DATA, visas: R.glAi.VISAS_DATA,
};

// ---------------------------------------------------------------- output
companies.sort((a, b) => a.name.localeCompare(b.name));
const data = { version: 1, builtAt: new Date().toISOString().slice(0, 10), dataAsOf: 'Dec 2026', companies, jobs, reference,
  sourceCounts: { egai: R.egAi.PRIMARY_COMPANIES_RAW.length + R.egAi.SECONDARY_COMPANIES_RAW.length + R.egAi.RESEARCH_ORGS.length, egrob: R.egRob.CORE_ENTITIES.length, glai: R.glAi.DEFAULT_COMPANIES.length, glrob: R.glRob.BASE_COMPANIES.length } };
const { data: kept } = excludeFromDataset(data); // places and organisations the app leaves out (site/match.js)
fs.writeFileSync(outPath, '/* Generated by tools/build_data.mjs — combined Hunting DB dataset */\nwindow.HUNT_DATA = ' + JSON.stringify(kept) + ';\n');

const count = (arr, f) => Object.entries(arr.reduce((m, x) => { [].concat(f(x)).forEach((k) => (m[k] = (m[k] || 0) + 1)); return m; }, {})).sort((a, b) => b[1] - a[1]);
const summary = [
  `companies: ${companies.length} (from ${parts.length} source records, ${merges} duplicates merged)`,
  `jobs: ${jobs.length} (${unlinkedJobs} not linked to a company)`,
  'scope: ' + JSON.stringify(count(companies, (c) => c.scope)),
  'sector: ' + JSON.stringify(count(companies, (c) => c.sector)),
  'focus: ' + JSON.stringify(count(companies, (c) => c.focus)),
  'region: ' + JSON.stringify(count(companies, (c) => c.region)),
  'area: ' + JSON.stringify(count(companies.filter((c) => c.scope === 'egypt'), (c) => c.area)),
  'hiring: ' + JSON.stringify(count(companies, (c) => c.hiring)),
  'noFocus: ' + companies.filter((c) => !c.focus.length).map((c) => c.name).join(', '),
];
console.log(summary.join('\n'));
if (logPath) fs.writeFileSync(logPath, `# Data fixes applied while merging\n\n${log.join('\n')}\n`);
