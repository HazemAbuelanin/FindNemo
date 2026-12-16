// The export API's data layer (scraper/export.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExport, renderExport, toCsv, csvCell, DATASETS } from '../scraper/export.mjs';

const src = {
  companies: [
    { id: 'acme', name: 'Acme Robotics', country: 'Egypt', sector: 'Robotics & Autonomy', fields: ['robotics'], focus: ['Perception, SLAM & Sensor Fusion'], skills: ['ROS 2', 'C++'], relevance: 'Core', summary: 'Robots, "really" good, ones' },
    { id: 'bank', name: 'Some Bank', country: 'UK', sector: 'FinTech, Banking & Quant', fields: [], focus: [], skills: [], relevance: 'Adjacent', summary: 'Payments' },
  ],
  jobs: [
    { key: 'ats:1', title: 'Robotics Software Engineer', company: 'Acme Robotics', companyId: 'acme', location: 'Cairo, Egypt', source: 'ats', firstSeen: '2026-12-10T00:00:00Z', relevant: true },
    { key: 'ats:2', title: 'Accountant', company: 'Some Bank', companyId: 'bank', location: 'London', source: 'ats', firstSeen: '2026-11-01T00:00:00Z' },
  ],
  archive: { jobs: {} },
  saved: { jobs: { 'ats:1': { key: 'ats:1', auto: true, savedAt: '2026-12-11', score: 80, reasons: ['ROS 2'], description: 'Full text', job: { title: 'Robotics Software Engineer', company: 'Acme Robotics' } } }, companies: {} },
  store: { profile: { roles: ['Robotics Software Engineer'], skills: ['ROS 2', 'C++'], home: { country: 'Egypt' }, places: ['home'] }, tracker: { acme: { status: 'Applied', notes: '=cmd' } }, savedJobs: {}, settings: { geminiKey: 'SECRET' } },
  focusRules: [],
};

test('every dataset builds', () => {
  for (const name of Object.keys(DATASETS)) assert.ok(buildExport(name, src));
});

test('companies carry match score and tracker status', () => {
  const { rows } = buildExport('companies', src);
  const acme = rows.find((r) => r.id === 'acme');
  assert.ok(acme.match > 0);
  assert.equal(acme.trackerStatus, 'Applied');
});

test('matched=1 keeps only items at or above the profile thresholds; min overrides', () => {
  assert.deepEqual(buildExport('jobs', src, { matched: true }).rows.map((r) => r.key), ['ats:1']);
  assert.equal(buildExport('jobs', src, { min: 0 }).rows.length, 2);
});

test('since filters by first seen', () => {
  assert.deepEqual(buildExport('jobs', src, { since: '2026-12-01' }).rows.map((r) => r.key), ['ats:1']);
});

test('saved-jobs includes the posting text and who saved it', () => {
  const [r] = buildExport('saved-jobs', src).rows;
  assert.equal(r.description, 'Full text');
  assert.equal(r.savedBy, 'auto');
});

test('the full export never contains API keys', () => {
  const out = renderExport('all', 'json', src);
  assert.ok(!out.body.includes('SECRET'));
  assert.ok(JSON.parse(out.body).companies.length === 2);
});

test('CSV quoting and spreadsheet-formula safety', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  const csv = toCsv([{ a: 1, b: 'x' }, { a: 2, c: 'y' }]);
  assert.match(csv, /^﻿a,b,c\r\n1,x,\r\n2,,y\r\n$/);
});

test('formats: ndjson lines, csv, JSON-only datasets refuse csv, unknown dataset is a 404', () => {
  assert.equal(renderExport('jobs', 'ndjson', src, { min: 0 }).body.trim().split('\n').length, 2);
  assert.match(renderExport('companies', 'csv', src).body, /Acme Robotics/);
  assert.throws(() => renderExport('profile', 'csv', src), /only available as JSON/);
  assert.throws(() => renderExport('nope', 'json', src), (e) => e.status === 404);
  assert.throws(() => renderExport('jobs', 'xml', src), (e) => e.status === 400);
});
