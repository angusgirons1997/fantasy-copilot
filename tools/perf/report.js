/* eslint-env node */
// Weekly performance report (Performance phase, Stage 8), offline. Reads one evidence file, writes the report as JSON and Markdown
// into a private folder (never this repository), and keeps every version: a re-run on the same evidence writes nothing new; a change
// (a corrected Yahoo result, a matchup that finished) writes the next version with the reason.
//   node tools/perf/report.js <store export | phone-store.json | evidence export (.json) | evidence.jsonl>
//        [--out <folder>] [--as-of YYYY-MM-DD] [--since 9.5.0] [--redact]
// Default folder: %LOCALAPPDATA%\fantasy-copilot\evidence\reports. --redact replaces league and player names (for sharing).
// Reads a file only; no network.
'use strict';
const fs = require('fs'), path = require('path');
global.window = global; require('../../firefox/names.js'); const EVID = require('../../firefox/evidence.js'); global.EVID = EVID;
require('../../firefox/journal.js'); require('../../firefox/replay.js'); require('../../firefox/forecast.js'); require('../../firefox/bench.js');
const P = require('../../firefox/perfreport.js');
const args = process.argv.slice(2); const file = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out' && args[args.indexOf(a) - 1] !== '--as-of' && args[args.indexOf(a) - 1] !== '--since');
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!file) { console.error('usage: node tools/perf/report.js <file> [--out folder] [--as-of YYYY-MM-DD] [--since X.Y.Z] [--redact]'); process.exit(2); }
const REPO = path.resolve(__dirname, '..', '..');

async function load(f) { const txt = fs.readFileSync(f, 'utf8'); const A = EVID.Archive(EVID.memAdapter(), { appVersion: 'report' });
  if (/\.jsonl$/i.test(f)) { await A.importAll(EVID.fromLines(txt)); return { A, store: null }; }
  const j = JSON.parse(txt); if (j.format === 'sixthman-evidence') { await A.importAll(j); return { A, store: null }; }
  const store = j.store || j; await A.ingest(store); return { A, store }; }
function redact(r) { const s = JSON.stringify(r); const names = new Set(); r.leagues.forEach(L => L.decisions.forEach(d => { if (d.add) names.add(d.add); if (d.drop) names.add(d.drop); }));
  let out = s; [...names].sort((a, b) => b.length - a.length).forEach(n => { out = out.split(JSON.stringify(n).slice(1, -1)).join('player-' + EVID.hash(n).slice(0, 6)); });
  const o = JSON.parse(out); o.leagues.forEach((L, i) => { L.name = 'League ' + String.fromCharCode(65 + i); }); o.redacted = true; return o; }

(async () => {
  const dir = path.resolve(opt('--out') || path.join(process.env.LOCALAPPDATA || '.', 'fantasy-copilot', 'evidence', 'reports'));
  if (dir.startsWith(REPO + path.sep) || dir === REPO) { console.error('Refusing to write a private report inside the repository: ' + dir); process.exit(2); }
  const { A, store } = await load(path.resolve(file)); const docs = await A.all();
  const asOf = opt('--as-of') || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const lids = [...new Set(docs.filter(d => d.type === 'matchup').map(d => d.lid))].sort();
  const leagues = lids.map((lid, i) => ({ lid, name: (store && store['lgscan:' + lid] && store['lgscan:' + lid].league) || 'League ' + String.fromCharCode(65 + i) }));
  const reg = JSON.parse(fs.readFileSync(path.join(__dirname, 'impact-register.json'), 'utf8')).entries;
  const appVersion = JSON.parse(fs.readFileSync(path.join(REPO, 'firefox', 'manifest.json'), 'utf8')).version;
  let r = P.build(docs, { asOf, leagues, register: reg, since: opt('--since'), appVersion, now: new Date().toISOString() });
  if (args.includes('--redact')) r = redact(r);
  fs.mkdirSync(dir, { recursive: true });
  const stem = 'weekly-' + r.leagues.map((L, i) => String.fromCharCode(65 + i) + 'w' + (L.latest == null ? 'none' : L.latest)).join('-') + (r.redacted ? '-redacted' : '');
  const prevV = fs.readdirSync(dir).map(f => (f.match(new RegExp('^' + stem + '-v(\\d+)\\.json$')) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b).pop();
  const prev = prevV ? JSON.parse(fs.readFileSync(path.join(dir, stem + '-v' + prevV + '.json'), 'utf8')) : null;
  const next = P.revise(prev, r);
  if (!next) { console.log('No change since ' + stem + '-v' + prevV + ': nothing written.'); return; }
  const base = path.join(dir, stem + '-v' + next.version);
  fs.writeFileSync(base + '.json', JSON.stringify(next, null, 2)); fs.writeFileSync(base + '.md', P.markdown(next));
  console.log('Wrote ' + base + '.json and .md' + (next.revisedFrom ? ' (revised from v' + next.revisedFrom + ': ' + next.revisionReason + ')' : ''));
  console.log(next.leagues.map((L, i) => 'League ' + String.fromCharCode(65 + i) + ': latest completed matchup ' + (L.latest == null ? 'none' : 'week ' + L.latest) + ', ' + L.decisions.length + ' executed pickups, ' + L.interpretation).join('\n'));
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
