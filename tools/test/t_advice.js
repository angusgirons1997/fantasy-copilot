// Advice backtest on a hand-built league where the answer is worked out by hand: node tools/test/t_advice.js
// Categories points, rebounds, field goal %. You (team 1) against teams 2 and 3, weeks 2 and 3 after a week-1 decision.
// Week 2 you kept the drop (he's in your totals); week 3 you'd made the add (he's in them instead). Either way, with the add:
// 120 points, 50 rebounds, 44/100; with the drop: 100, 50, 40/100. Team 2 (110, 50, 42/100): 2.5 against 0.5 categories.
// Team 3 (130, 40, 45/100): 1 against 1. Realized gain = (2 + 0) / 2 = 1.0 a week.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ok = (c, m) => { if (!c) { console.log('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const pl = (g, p, r, fg, fga) => [g, p, 0, r, 0, 0, 0, fg, fga, 0, 0, 0]; // [games, points, 3s, rebounds, assists, steals, blocks, fg, fga, ft, fta, to]
const act = { 'Nikola Jokic': pl(3, 30, 5, 8, 10), 'Drop Guy': pl(3, 10, 5, 4, 10), 'Same As Drop': pl(3, 10, 5, 4, 10) };
const opp = { 2: { st: { p: 110, r: 50, fg: 42, fga: 100 } }, 3: { st: { p: 130, r: 40, fg: 45, fga: 100 } } };
const entry = (day, week, roster) => ({ day, week, weekEnd: week === 1 ? '2026-11-08' : week === 3 ? '2026-11-22' : null, punt: null, cats: ['p', 'r', 'fg%'], weeks: 20,
  pick: { add: 'Nikola Jokić', drop: 'Drop Guy', gain: 0.5, worth: true }, list: [{ add: 'Nikola Jokić', drop: 'Drop Guy', gain: 0.5 }],
  bbm: { add: 'Same As Drop', drop: 'Drop Guy', gain: 0.3 }, hot: null, roster });
const store = {
  'yr:1': { tid: 1, league: 'test league' },
  'advlog:1': { v: 1, log: [entry('2026-11-03', 1, ['Drop Guy', 'Someone']), entry('2026-11-17', 3, ['Nikola Jokić', 'Someone'])] },
  'lgweek:1:2': { week: 2, teams: Object.assign({ 1: { st: { p: 100, r: 50, fg: 40, fga: 100 } } }, opp) },
  'lgweek:1:3': { week: 3, teams: Object.assign({ 1: { st: { p: 120, r: 50, fg: 44, fga: 100 } } }, opp) },
  'pjact:2026-11-09': { start: '2026-11-09', by: act }, 'pjact:2026-11-16': { start: '2026-11-16', by: act } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'advice-')); const f = path.join(dir, 'store.json'); fs.writeFileSync(f, JSON.stringify({ store }));
const txt = cp.execFileSync(process.execPath, [path.join(__dirname, '..', 'advice-backtest.js'), f, '--weeks', '4', '--json'], { encoding: 'utf8' });
const r = JSON.parse(fs.readFileSync(f.replace(/\.json$/, '.advice.json'), 'utf8'))['1']; const d0 = r.rows[0];
ok(r.decisions === 2 && r.scored === 1, 'one decision per Yahoo week; the week-3 one waits for weeks after it');
ok(d0.n === 2 && Math.abs(d0.real - 1) < 1e-9, 'week-1 decision: realized +1.0 a week over weeks 2 and 3 (roster kept the drop, then made the add)');
ok(r.bbm && Math.abs(r.bbm.real) < 1e-9 && r.bbm.boardMinus > 0.99, "an alternative identical to the drop realizes 0; the board beats it by 1");
ok(Math.abs(r.slope - 2) < 1e-9, 'realized ≈ 2 × predicted when 1.0 came of a predicted 0.5');

const ADVICE = require('../../firefox/advice.js');
const modern = structuredClone(store);
const first = modern['advlog:1'].log[0];
first.gainScope = 'allCategories';
first.pick.you = 16;
first.list[0].you = 16;
first.pick.gain = first.list[0].gain = 0.501;
const current = ADVICE.score(modern)['1'];
ok(current.pick.pred === 0.501 && current.pick.predN === 1 && Math.abs(current.slope - 1 / 0.501) < 1e-9,
  'current records compare the unrounded gain when all categories can be scored');
const older = structuredClone(modern);
const rounded = older['advlog:1'].log[0];
delete rounded.gainScope;
delete rounded.pick.gain;
delete rounded.list[0].gain;
const unpaired = ADVICE.score(older)['1'];
ok(unpaired.pick.real === 1 && unpaired.pick.pred === null && unpaired.pick.predN === 0 &&
  unpaired.pick.ratio === null && unpaired.listPairs === 0 && unpaired.slope === null,
  'rounded-only history retains realized results and is excluded from calibration');
first.cats.push('2d');
const subset = ADVICE.score(modern)['1'];
ok(subset.pick.real === 1 && subset.pick.predN === 0,
  'full-league prediction is excluded when double-doubles cannot be reconstructed');
first.cats.pop();
first.punt = ['r'];
ok(ADVICE.score(modern)['1'].pick.predN === 0, 'full-league prediction is excluded for punted categories');

const mixed = structuredClone(older);
const logs = mixed['advlog:1'].log;
const second = entry('2026-11-10', 2, ['Drop Guy', 'Someone']);
logs.splice(1, 0, second);
const combined = ADVICE.score(mixed)['1'];
ok(combined.scored === 2 && combined.pick.predN === 1 && combined.pick.ratio === 2 && combined.listPairs === 1,
  'mixed history uses matched predictions and results for calibration');


const scheduled = structuredClone(store);
scheduled['lgweek:1:2'].teams[1].opp = '2';
scheduled['lgweek:1:3'].teams[1].opp = '3';
const report = ADVICE.score(scheduled)['1'];
ok(report.complete === 0 && report.partial === 1 && report.rows[0].n === 2,
  'two observed weeks are labeled as partial follow-up for a four-week target');
ok(JSON.stringify(report.rows[0].opponents) === JSON.stringify([
  { week: 2, team: '2', gain: 2, categories: 3 }, { week: 3, team: '3', gain: 0, categories: 3 }
]), 'actual opponent results retain individual week gains of +2 and 0');
const early = ADVICE.score(scheduled, { weeks: 1 })['1'];
ok(early.complete === 1 && early.partial === 0 && early.rows[0].opponents.length === 1,
  'the same early week is a complete result when one follow-up week was requested');
delete scheduled['lgweek:1:2'].teams[1].opp;
ok(ADVICE.score(scheduled)['1'].rows[0].opponents.length === 1,
  'missing opponent identity does not substitute another team for the actual matchup');
delete scheduled['lgweek:1:3'].teams[3].st.fga;
const missing = ADVICE.score(scheduled)['1'];
ok(missing.rows[0].opponents[0].categories === 2 && missing.pick.predN === 0,
  'missing percentage inputs reduce shared category coverage and prevent calibration');


const emptySlot = structuredClone(store);
const emptyPick = emptySlot['advlog:1'].log[0];
emptyPick.cats = ['p'];
emptyPick.pick.drop = null;
emptySlot['lgweek:1:2'].teams[1].opp = '2';
ok(ADVICE.score(emptySlot, { weeks: 1 })['1'].scored === 0,
  'a legacy missing drop is not guessed to be an empty roster spot');
emptyPick.pick.openSlot = false;
ok(ADVICE.score(emptySlot, { weeks: 1 })['1'].scored === 0, 'an unconfirmed empty slot cannot be scored');
emptyPick.pick.openSlot = true;
const emptyResult = ADVICE.score(emptySlot, { weeks: 1 })['1'];
ok(emptyResult.scored === 1 && emptyResult.rows[0].opponents[0].gain === 1 && emptyResult.pick.predN === 0,
  'a confirmed empty-slot pickup is compared against leaving the slot empty, with no swap prediction');
emptyPick.roster.push(emptyPick.pick.add);
emptySlot['lgweek:1:2'].teams[1].st.p = 120;
ok(ADVICE.score(emptySlot, { weeks: 1 })['1'].rows[0].opponents[0].gain === 1,
  'an empty-slot pickup already in the team total is removed once for the holding scenario');


const covered = structuredClone(store);
covered['ylu:1'] = { '2026-11-09': { final: true }, '2026-11-10': { final: false }, '2026-11-11': { final: true } };
covered['pjday:2026-11-09'] = { by: act };
covered['pjday:2026-11-10'] = { by: act };
const coverage = ADVICE.score(covered, { weeks: 1 })['1'].rows[0].lineupHistory;
ok(coverage.length === 1 && coverage[0].pairedDays === 1,
  'coverage requires both a finished Yahoo lineup and daily player stats for the same date');


const tied = structuredClone(store);
const ranked = tied['advlog:1'].log[0];
ranked.cats = ['p'];
const candidates = ['One Player', 'Two Player', 'Three Player', 'Four Player', 'Five Player'];
const totals = tied['pjact:2026-11-09'].by;
ranked.list = candidates.map((name, i) => {
  totals[name] = [1, 0];
  return { add: name, drop: 'Drop Guy', gain: i + 1 };
});
const ranks = () => ADVICE.score(tied, { weeks: 1 })['1'];
ok(ranks().rows[0].rho === null && ranks().rankCorr === null,
  'identical results provide no evidence about pickup ordering');
[0, 0, 20, 20, 40].forEach((points, i) => { totals[candidates[i]][1] = points; });
[1, 1, 2, 2, 3].forEach((gain, i) => { ranked.list[i].gain = gain; });
ok(Math.abs(ranks().rankCorr.mean - 1) < 1e-9,
  'matching tied groups give a perfect rank agreement');
[3, 2, 2, 1, 1].forEach((gain, i) => { ranked.list[i].gain = gain; });
const beforeReorder = ranks().rankCorr.mean;
ranked.list.reverse();
ok(Math.abs(ranks().rankCorr.mean - beforeReorder) < 1e-9 && beforeReorder < 0,
  'reversing input order does not change agreement when values tie');


const uneven = structuredClone(store);
const decision = uneven['advlog:1'].log[0];
decision.cats = ['fg%'];
decision.roster.push('Alt Drop');
decision.bbm = { add: 'Alt Add', drop: 'Alt Drop' };
uneven['pjact:2026-11-09'].by['Alt Drop'] = pl(1, 0, 0, 40, 100);
uneven['pjact:2026-11-09'].by['Alt Add'] = pl(1, 0, 0, 0, 0);
const laterTeams = uneven['lgweek:1:3'].teams;
for (const id of [2, 3]) laterTeams[id] = { st: { ...laterTeams[id].st, fg: 60 } };
const matched = ADVICE.score(uneven)['1'];
ok(matched.pick.real > 0 && matched.rows[0].bbm.weeks.join(',') === '3' &&
  matched.bbm.weeks === 1 && matched.bbm.boardMinus === 0,
  'the baseline comparison uses only week 3 when week 2 cannot score the alternative');
delete uneven['lgweek:1:3'];
const disjoint = ADVICE.score(uneven)['1'];
ok(disjoint.scored === 1 && !disjoint.bbm,
  'no shared week means there is no head-to-head baseline comparison');

fs.rmSync(dir, { recursive: true, force: true }); if (!process.exitCode) console.log('all passed'); else console.log(txt);
