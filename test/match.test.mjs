// Profile matching (site/match.js): the scores everyone sees, so changes here should be deliberate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../site/match.js';
const M = globalThis.NemoMatch;

const profile = M.normalizeProfile({ roles: ['Robotics Software Engineer', 'Perception Engineer'], skills: ['ROS 2', 'C++', 'SLAM', 'PyTorch'], focus: ['Perception, SLAM & Sensor Fusion'],
  levels: ['Mid'], places: ['home', 'remote'], home: { country: 'Egypt', cities: [] }, years: 3 });

test('termRe: ROS 2 matches ROS2, C++ is literal, word boundaries hold', () => {
  assert.ok(M.termRe('ROS 2').test('Experience with ROS2 and Nav2'));
  assert.ok(M.termRe('C++').test('Modern C++ (17/20)'));
  assert.ok(!M.termRe('SLAM').test('islamabad'));
});

test('roleHits: all meaningful words in any order', () => {
  assert.deepEqual(M.roleHits(['Perception Engineer'], 'Senior Engineer, Perception'), ['Perception Engineer']);
  assert.deepEqual(M.roleHits(['Perception Engineer'], 'Perception Researcher'), []);
});

test('placesOf: home country, remote and regions', () => {
  assert.deepEqual(M.placesOf('Cairo, Egypt', profile).slice(0, 1), ['home']);
  assert.ok(M.placesOf('Remote - US', profile).includes('remote'));
  assert.ok(M.placesOf('Munich, Germany', profile).includes('europe'));
});

test('scoreJob: a strong match outranks a weak one, and explains itself', () => {
  const strong = M.scoreJob({ title: 'Robotics Software Engineer (ROS 2, C++)', location: 'Cairo, Egypt', relevant: true }, profile, null, []);
  const weak = M.scoreJob({ title: 'Data Analyst', location: 'Cairo, Egypt' }, profile, null, []);
  assert.ok(strong.score > 70, `strong=${strong.score}`);
  assert.ok(weak.score < 30, `weak=${weak.score}`);
  assert.ok(strong.parts.some((p) => p.k === 'role') && strong.parts.some((p) => p.k === 'skills'));
  assert.equal(strong.parts.reduce((n, p) => n + p.pts, 0) > 0, true);
});

test('scoreJob: wrong level and wrong place are penalised and reported as gaps', () => {
  const m = M.scoreJob({ title: 'Senior Robotics Software Engineer', location: 'Tokyo, Japan', relevant: true }, profile, null, []);
  assert.ok(m.penalties.some((p) => p.k === 'level'));
  assert.ok(m.penalties.some((p) => p.k === 'place'));
  assert.ok(m.gaps.some((g) => g.k === 'level') && m.gaps.some((g) => g.k === 'place'));
  assert.ok(m.score < 20);
});

test('scoreJob: excluded words zero the score', () => {
  const p = { ...profile, exclude: ['defense'] };
  assert.equal(M.scoreJob({ title: 'Robotics Engineer, Defense Systems' }, p, null, []).score, 0);
});

test('scoreJob: no profile → null', () => {
  assert.equal(M.scoreJob({ title: 'x' }, M.normalizeProfile({}), null, []), null);
});

test('curve: identity up to 50, then flattens without reaching 100 for realistic scores', () => {
  assert.equal(M.curve(30), 30); assert.equal(M.curve(50), 50);
  assert.ok(M.curve(100) > 70 && M.curve(100) < 85);
  assert.ok(M.curve(150) < M.curve(200) && M.curve(200) < 100);
  assert.equal(M.curve(-5), 0);
});

test('strong jobs no longer tie at 100%', () => {
  const a = M.scoreJob({ title: 'Perception Engineer, SLAM (C++, ROS 2)', location: 'Remote', relevant: true }, profile, null, [['Perception, SLAM & Sensor Fusion', /slam|perception/i]]);
  const b = M.scoreJob({ title: 'Robotics Software Engineer', location: 'Remote', relevant: true }, profile, null, []);
  assert.notEqual(a.score, b.score);
  assert.ok(a.score < 100 && b.score < 100);
});

test('analyzePosting: years, degree, visa, mode, salary, matched and missing skills', () => {
  const t = `About you: 5+ years of professional experience in robotics. MSc or PhD preferred.
    Strong C++ and ROS 2; experience with Kubernetes and Docker is a plus. Kubernetes everywhere.
    This is a hybrid role in Berlin. We are unable to sponsor visas. Salary: €70k – €90k.`;
  const a = M.analyzePosting(t, profile);
  assert.equal(a.years, 5);
  assert.equal(a.degree, 'PhD');
  assert.equal(a.visa, 'no');
  assert.equal(a.mode, 'Hybrid');
  assert.match(a.salary, /70k/);
  assert.deepEqual(a.matched.sort(), ['C++', 'ROS 2'].sort());
  assert.equal(a.missing[0], 'Kubernetes'); // mentioned most
  assert.ok(a.missing.includes('Docker'));
  assert.ok(!a.missing.includes('ROS') && !a.missing.includes('C++'));
});

test('scoreJob with posting text: years gap and extra skills', () => {
  const j = { title: 'Robotics Software Engineer', location: 'Remote', relevant: true, description: 'Requires 8+ years of experience. SLAM, PyTorch and Kubernetes.' };
  const m = M.scoreJob(j, profile, null, []);
  assert.ok(m.parts.some((p) => p.k === 'posting'));
  assert.ok(m.gaps.some((g) => g.k === 'years'));
  assert.ok(m.gaps.some((g) => g.label === 'Kubernetes'));
});

test('deriveSearches: titles in home country plus remote', () => {
  const s = M.deriveSearches(profile);
  assert.ok(s.some((q) => q.location === 'Egypt' && q.keywords === 'Robotics Software Engineer'));
  assert.ok(s.some((q) => q.remote));
});
