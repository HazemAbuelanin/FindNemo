// Pulls the hard-coded datasets out of the 4 original HTML apps into raw JSON.
// Usage: node extract_sources.mjs <source_dir> <out.json>
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const [dir, out] = process.argv.slice(2);
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
function evalSlice(file, startMarker, endMarker, names) {
  const t = read(file); const a = t.indexOf(startMarker); const b = t.indexOf(endMarker, a);
  if (a < 0 || b < 0) throw new Error(`markers not found in ${file}`);
  const code = t.slice(a, b) + `\n;({${names.join(',')}})`;
  return vm.runInNewContext(code, {}, { timeout: 5000 });
}
const res = {
  egAi: evalSlice('egypt_ai_ml_ecosystem_explorer_live_web_scraper.html', 'const PRIMARY_COMPANIES_RAW', 'const STORAGE_KEY_CUSTOM',
    ['PRIMARY_COMPANIES_RAW','SECONDARY_COMPANIES_RAW','ACTIVE_JOBS','HISTORICAL_TEAMS','RESEARCH_ORGS','SKILLS_DATA']),
  egRob: evalSlice('egypt_robotics_physical_ai_advanced_engineering_intelligence_db_dec_2026(1).html', 'const DOMAINS_LIST', 'let activeTab',
    ['DOMAINS_LIST','CAT_NAMES','CORE_ENTITIES']),
  glAi: evalSlice('global_ai_ml_engineering_career_atlas_2026.html', 'const DEFAULT_COMPANIES', 'let db =',
    ['DEFAULT_COMPANIES','VERIFIED_JOBS','SKILLS_DATA','REGIONS_DATA','VISAS_DATA']),
  glRob: evalSlice('global_robotics_physical_ai_career_intelligence_db(2).html', 'const RAW_COMPANIES', 'const STORAGE_KEY',
    ['RAW_COMPANIES','TECHNICAL_DOMAINS','JOB_FUNCTIONS','US_COMP','INTL_COMP','EMERGING_VALUATIONS','TRANSFERABLE_CLUSTERS','QUICK_TAGS','BASE_COMPANIES']),
};
fs.writeFileSync(out, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res)) console.log(k, Object.fromEntries(Object.entries(v).map(([n, x]) => [n, Array.isArray(x) ? x.length : typeof x])));
