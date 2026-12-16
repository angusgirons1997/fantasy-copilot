/* eslint-env node */
// The PC's own checks (16 Dec): run by the phone page server every morning, with no Claude session and nobody to press Allow. Before
// this, Claude's scheduled runs stopped at a permission question with nobody there, so no check ever finished.
//   every day: the full test suite, every page drawn on the latest real league data, and how old that data is
//   weekly (the first run from Monday on): the advice backtest and the performance report's tables
// Results: handoff/checks/latest.json and latest.md (this PC only: the folder is left out of git). The server passes latest.json's
// summary to the add-on, which warns when a check fails or hasn't run. Data comes from that server on this PC (a program like Claude can
// see an outdated private copy of %LOCALAPPDATA%), else its file; nothing leaves the PC. node tools/checks.js [--weekly]
'use strict';
const { spawnSync } = require('child_process'); const fs = require('fs'), os = require('os'), path = require('path');
const REPO = path.resolve(__dirname, '..'), OUT = process.env.SIXTHMAN_CHECKS || path.join(REPO, 'handoff', 'checks'); const DIR = path.join(process.env.LOCALAPPDATA || os.homedir(), 'fantasy-copilot');
const FILE = path.join(DIR, 'phone-store.json'), EVF = path.join(DIR, 'evidence', 'evidence.jsonl');
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
const localDay = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const mondayOf = t => { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localDay(d); };
// due once a day from 7 am, and again after an hour when a run died without finishing
function due(now, st) { if (new Date(now).getHours() < 7) return false; if (!st) return true; if (st.finished && localDay(st.finished) === localDay(now)) return false; return !st.started || now - st.started > 3600e3; }
const summary = st => st ? { at: st.finished || null, since: st.since || st.started || null, ok: st.ok !== false, failed: (st.checks || []).filter(c => !c.ok).map(c => c.name) } : null;
function run(args, timeout) { const r = spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8', timeout: timeout || 40 * 60e3, maxBuffer: 5e7, windowsHide: true, env: Object.assign({}, process.env, { NODE_PATH: path.join(REPO, 'node_modules') }) });
  return { ok: r.status === 0, out: ((r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + r.error.message : '')).trim() }; }
// Basketball Monster's and Yahoo's weekly projections against what players did: the app's own score (CTX.projScore) plus the direction,
// projected minus actual per game, for each week and category
function projections(st) { global.window = global; require('../firefox/names.js'); require('../firefox/context.js'); const key = global.NAMES.key; const IX = { p: 1, 3: 2, r: 3, a: 4, s: 5, b: 6, to: 11 }; const weeks = [], missing = []; const done = new Set();
  Object.keys(st).filter(k => k.startsWith('pjlog:')).forEach(k => { const L = st[k]; if (!L || !L.start || done.has(L.start)) return; done.add(L.start); const A = st['pjact:' + L.start]; if (!A || !A.by) { if (Date.parse(L.start) + 8.5 * 864e5 < Date.now()) missing.push(L.start); return; }
    const act = {}; Object.entries(A.by).forEach(([n, r]) => { act[key(n)] = r; }); const bias = src => Object.fromEntries(Object.entries(IX).map(([c, i]) => { let e = 0, g = 0; Object.entries(L[src] || {}).forEach(([n, b]) => { const a = act[key(n)]; if (!a || !a[0] || a[i] == null) return; e += b[i] * a[0] - a[i]; g += a[0]; }); return [c, g ? Math.round(e / g * 1000) / 1000 : null]; }));
    weeks.push({ week: L.start, projectedMinusActualPerGame: { basketballMonster: bias('bbm'), yahoo: bias('yh') } }); });
  return { score: global.CTX.projScore(st), weeks: weeks.sort((a, b) => a.week < b.week ? -1 : 1), endedWeeksWithoutResults: missing.sort() }; }
async function main() { fs.mkdirSync(OUT, { recursive: true }); const F = path.join(OUT, 'latest.json'); const prev = read(F) || {}; const started = Date.now(); const save = o => { fs.writeFileSync(F + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(F + '.tmp', F); };
  const since = prev.since || started; save(Object.assign({}, prev, { started, since })); const checks = []; const add = (name, r, note) => checks.push({ name, ok: r.ok, note: note || null, out: r.ok ? null : r.out.split('\n').filter(l => !/^\s+at |^$|^✓/.test(l)).slice(-60).join('\n').slice(-6000) });
  add('The test suite', run(['tools/test/all.js']));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sixthman-')); let s = null; try { const r = await fetch('http://127.0.0.1:8770/store.json'); if (r.ok) s = await r.json(); } catch (e) { void e; } s = s && s.store ? s : read(FILE);
  const STORE = path.join(tmp, 'store.json'); if (s) fs.writeFileSync(STORE, JSON.stringify(s)); const age = s && s.at ? (Date.now() - Date.parse(s.at)) / 3600e3 : null;
  if (s) add('Every page on your real leagues', run(['tools/test/t_render.js', STORE])); add('Sixth Man is syncing', { ok: age != null && age <= 36, out: age == null ? 'No copy of your leagues on this PC' : 'Last copy from Firefox: ' + s.at }, age == null ? null : Math.round(age) + ' hours since the last copy');
  // weekly: kept with the week it was made for, so a Monday the PC was off is made up the next day
  let weekly = prev.weekly || null; const wk = mondayOf(started);
  if (s && (process.argv.includes('--weekly') || !weekly || weekly.week !== wk)) { const b = run(['tools/advice-backtest.js', STORE]); add('The weekly advice backtest', b); if (b.ok) fs.writeFileSync(path.join(OUT, 'backtest.txt'), b.out);
    const ev = fs.existsSync(EVF) && fs.statSync(EVF); const p = run(['tools/perf/report.js', ev && ev.size && Date.now() - ev.mtimeMs < 2 * 864e5 ? EVF : STORE, '--out', tmp]); const j = p.ok && fs.readdirSync(tmp).filter(f => /^weekly-.*\.json$/.test(f)).sort().pop(); const e = j ? run(['tools/perf/review-export.js', path.join(tmp, j), '--out', path.join(tmp, 'review')]) : { ok: false, out: p.out };
    if (e.ok) fs.cpSync(path.join(tmp, 'review'), path.join(OUT, 'review'), { recursive: true }); add('The weekly performance report', e); let q; try { const x = projections(s.store); fs.writeFileSync(path.join(OUT, 'projections.json'), JSON.stringify(x, null, 1)); q = { ok: true }; } catch (err) { q = { ok: false, out: err.stack }; } add('The weekly projection check', q); if (b.ok && e.ok && q.ok) weekly = { week: wk, made: Date.now() }; }
  fs.rmSync(tmp, { recursive: true, force: true }); const ok = checks.every(c => c.ok); save({ since, started, finished: Date.now(), ok, checks, weekly });
  fs.writeFileSync(path.join(OUT, 'latest.md'), '# Sixth Man checks, ' + localDay(Date.now()) + '\n\n' + checks.map(c => '- ' + (c.ok ? 'Passed: ' : 'FAILED: ') + c.name + (c.note ? ' (' + c.note + ')' : '') + (c.out ? '\n\n```\n' + c.out + '\n```\n' : '')).join('\n') + '\n');
  console.log(ok ? 'all passed' : checks.filter(c => !c.ok).map(c => 'failed: ' + c.name).join('\n')); process.exitCode = ok ? 0 : 1; }
if (require.main === module) main();
module.exports = { due, summary, status: () => read(path.join(OUT, 'latest.json')) };
