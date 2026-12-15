// Removes the places and organisations listed in site/match.js (EXCLUDED_PLACE / EXCLUDED_ORG) from the seed dataset.
// Used by tools/build_data.mjs before it writes site/data.js. Run on its own to clean an existing file:
//   node tools/exclude.mjs [site/data.js]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'site/match.js'), 'utf8'));
const NM = globalThis.NemoMatch;

// excluded organisations as they appear inside longer text ("Mobileye EyeQ", "Microchip/Hailo")
const ORG_TOKEN = /\b(mobileye|mentee(bot| robotics)?|ai21|aidoc|arbe|decart|hailo|innoviz\w*|percepto|robotican|israel aerospace)\b/i;
const bad = (t) => ORG_TOKEN.test(t) || NM.isExcludedPlace(t);
// prose that can't be fixed by dropping list items
const PROSE = [
  [/,? ?InnovizThree 600g humanoid LiDAR,? ?/g, ', '], [/,? ?Mobileye MenteeBot,? ?/g, ', '],
  [/deep Israel & Cairo R&D/g, 'deep Cairo R&D'], [/ \+ acquired Hailo edge AI accelerators/g, ' and edge AI'],
  [/ ?\(incl\. Hailo\)/g, ''], [/ \(incl\. Mentee Robotics\)/g, ''], [/ ?\((Hailo|R&D): [^)]*\)/g, ''], [/ \(Haifa\)/g, ''],
  [/\/Hailo\b/g, ''], [/\bHailo\//g, ''], [/, ,/g, ','], [/\(\s*,\s*/g, '('],
];
// split a list on commas / semicolons that are not inside brackets
const splitList = (s) => s.split(/\s*[,;]\s*(?![^()]*\))/);

function cleanString(s) {
  for (const [re, to] of PROSE) s = s.replace(re, to);
  if (!bad(s)) return s;
  const parts = splitList(s);
  if (parts.length > 1) return parts.filter((p) => !bad(p)).join(', ');
  return null; // a single value that is entirely about an excluded place or organisation
}
function clean(v, removedIds) {
  if (typeof v === 'string') return cleanString(v);
  if (Array.isArray(v)) return v.filter((x) => !(x && typeof x === 'object' && (removedIds.has(x.id) || (x.name && cleanString(x.name) === null))))
    .map((x) => clean(x, removedIds)).filter((x) => x !== null && x !== '');
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) { const c = clean(x, removedIds); o[k] = c === null ? '' : c; } return o; }
  return v;
}

export function excludeFromDataset(data) {
  const removed = data.companies.filter((c) => NM.isExcludedCompany(c));
  const removedIds = new Set(removed.map((c) => c.id));
  const companies = data.companies.filter((c) => !removedIds.has(c.id))
    .map((c) => ({ ...clean(c, removedIds), related: removedIds.has(c.related) ? undefined : c.related }));
  const jobs = data.jobs.filter((j) => !NM.isExcludedJob(j) && !removedIds.has(j.companyId)).map((j) => clean(j, removedIds));
  return { data: { ...data, companies, jobs, reference: clean(data.reference, removedIds) }, removed: removed.map((c) => c.name) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.resolve(process.argv[2] || path.join(ROOT, 'site/data.js'));
  const text = fs.readFileSync(file, 'utf8');
  const start = text.indexOf('{'), end = text.lastIndexOf('}') + 1;
  const { data, removed } = excludeFromDataset(JSON.parse(text.slice(start, end)));
  fs.writeFileSync(file, text.slice(0, start) + JSON.stringify(data) + text.slice(end));
  console.log(`removed ${removed.length} companies: ${removed.join(', ') || '(none)'}`);
}
