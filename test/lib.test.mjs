// Scraper helpers: merging the same posting seen on several sources, parsing LinkedIn, archive bookkeeping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeCrossSourceJobs, normTitle, nameKey, countryFrom } from '../scraper/lib.mjs';
import { parseLinkedIn, archiveJobs, agoToDate } from '../scraper/jobs.mjs';

test('normTitle ignores case, punctuation and bracketed notes', () => {
  assert.equal(normTitle('Senior ML Engineer (Remote) – Perception'), normTitle('senior ml engineer - perception'));
});

test('mergeCrossSourceJobs: a LinkedIn copy of a job-board posting is merged into it', () => {
  const jobs = [
    { key: 'ats:1', source: 'ats', companyId: 'acme', company: 'Acme', title: 'Robotics Engineer', url: 'https://boards/1', firstSeen: '2026-12-10' },
    { key: 'li:1', source: 'linkedin', companyId: 'acme', company: 'Acme Inc.', title: 'Robotics Engineer', url: 'https://linkedin/1', firstSeen: '2026-12-08' },
    { key: 'li:2', source: 'linkedin', companyId: '', company: 'Other', title: 'Robotics Engineer', url: 'https://linkedin/2' },
  ];
  const r = mergeCrossSourceJobs(jobs);
  assert.equal(r.merged, 1);
  assert.deepEqual(r.jobs.map((j) => j.key), ['ats:1', 'li:2']);
  assert.deepEqual(r.jobs[0].alsoOn, ['linkedin']);
  assert.deepEqual(r.jobs[0].altUrls, ['https://linkedin/1']);
  assert.equal(r.jobs[0].firstSeen, '2026-12-08'); // earliest sighting wins
});

test('mergeCrossSourceJobs: two job-board postings with the same title stay separate', () => {
  const jobs = [
    { key: 'ats:1', source: 'ats', companyId: 'acme', title: 'Robotics Engineer', location: 'Berlin' },
    { key: 'ats:2', source: 'ats', companyId: 'acme', title: 'Robotics Engineer', location: 'Munich' },
  ];
  assert.equal(mergeCrossSourceJobs(jobs).jobs.length, 2);
});

test('mergeCrossSourceJobs: matches by company name when the LinkedIn job has no company id', () => {
  const jobs = [
    { key: 'ats:1', source: 'ats', companyId: '', company: 'Acme Robotics', title: 'ML Engineer' },
    { key: 'li:1', source: 'linkedin', companyId: '', company: 'Acme Robotics', title: 'ML Engineer' },
  ];
  assert.equal(mergeCrossSourceJobs(jobs).merged, 1);
});

test('nameKey and countryFrom', () => {
  assert.equal(nameKey('Acme Technologies, Inc.'), nameKey('ACME'));
  assert.equal(countryFrom('San Francisco, CA'), 'United States');
  assert.equal(countryFrom('London, England, United Kingdom'), 'United Kingdom');
});

test('parseLinkedIn reads title, company, location and age from the reader markdown', () => {
  const md = `Jobs\n*   [Robotics Software Engineer](https://eg.linkedin.com/jobs/view/robotics-123456789?trk=x)\n    \n    #### [Acme](https://www.linkedin.com/company/acme?trk=y)\n    \n    Cairo, Egypt  2 weeks ago\n`;
  const [r] = parseLinkedIn(md);
  assert.equal(r.title, 'Robotics Software Engineer');
  assert.equal(r.url, 'https://eg.linkedin.com/jobs/view/robotics-123456789');
  assert.equal(r.company, 'Acme');
  assert.equal(r.location, 'Cairo, Egypt');
  assert.equal(r.posted, '2 weeks ago');
  assert.ok(Date.parse(agoToDate(r.posted)) < Date.now() - 13 * 864e5);
});

test('archiveJobs: adds, closes the ones that disappeared, reopens', () => {
  const archive = { jobs: {} };
  archiveJobs(archive, [{ key: 'a', title: 'A', source: 'ats' }, { key: 'b', title: 'B', source: 'ats' }]);
  const r = archiveJobs(archive, [{ key: 'a', title: 'A', source: 'ats' }], (x) => x.source === 'ats');
  assert.equal(r.archiveClosed, 1);
  assert.equal(archive.jobs.b.status, 'Closed');
  const r2 = archiveJobs(archive, [{ key: 'b', title: 'B', source: 'ats' }]);
  assert.equal(r2.archiveReopened, 1);
  assert.equal(archive.jobs.b.status, 'Open');
});
