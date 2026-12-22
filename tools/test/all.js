// Every check that needs no store export: lint (undefined names) and the browser-free tests. The release workflow runs this
// before signing, so a failing check blocks the release. Run: node tools/test/all.js (needs eslint 8 and jsdom installed)
// They run side by side, a few at a time (the click-through test in four parts): same tests, minutes instead of twenty.
const { spawn } = require('child_process'), os = require('os');
const steps = [
  ['lint', 'npx', ['eslint', '--no-eslintrc', '-c', 'tools/test/eslintrc.json', 'firefox/*.js']],
  ['t_ilback2', 'node', ['tools/test/t_ilback2.js', 'firefox/season.js']],
  ['t_tags', 'node', ['tools/test/t_tags.js']],
  ['t_advice', 'node', ['tools/test/t_advice.js']],
  ['t_names', 'node', ['tools/test/t_names.js']],
  ['t_move', 'node', ['tools/test/t_move.js']],
  ...[0, 1, 2, 3].map(i => ['t_dash_moves part ' + (i + 1) + ' of 4', 'node', ['tools/test/t_dash_moves.js'], { PART: i + '/4' }]),
  ['t_move_exact_readback', 'node', ['tools/test/t_move_exact_readback.js']],
  ['t_move_once_restart', 'node', ['tools/test/t_move_once_restart.js']],
  ['t_trade_whole', 'node', ['tools/test/t_trade_whole.js']],
  ['t_records', 'node', ['tools/test/t_records.js']],
  ['t_projlog', 'node', ['tools/test/t_projlog.js']],
  ['t_yahoo', 'node', ['tools/test/t_yahoo.js']],
  ['t_phone', 'node', ['tools/test/t_phone.js']],
  ['t_bbm', 'node', ['tools/test/t_bbm.js']],
  ['t_alert', 'node', ['tools/test/t_alert.js']],
  ['t_decisions', 'node', ['tools/test/t_decisions.js']],
  ['t_season_end', 'node', ['tools/test/t_season_end.js']],
  ['t_bbm_only', 'node', ['tools/test/t_bbm_only.js']],
  ['t_multi', 'node', ['tools/test/t_multi.js']],
  ['t_one_reading', 'node', ['tools/test/t_one_reading.js']],
  ['t_horizon', 'node', ['tools/test/t_horizon.js']],
  ['t_c03', 'node', ['tools/test/t_c03.js']],
  ['t_sync_speed', 'node', ['tools/test/t_sync_speed.js']],
  ['t_gamelog', 'node', ['tools/test/t_gamelog.js']],
  ['t_fadrop', 'node', ['tools/test/t_fadrop.js']],
  ['t_leagues', 'node', ['tools/test/t_leagues.js']],
  ['t_trade_done', 'node', ['tools/test/t_trade_done.js']],
  ['t_create', 'node', ['tools/test/t_create.js']],
  ['t_offers', 'node', ['tools/test/t_offers.js']],
  ['t_outtag', 'node', ['tools/test/t_outtag.js']],
  ['t_autolu', 'node', ['tools/test/t_autolu.js']],
  ['t_autolu_manual_guard', 'node', ['tools/test/t_autolu_manual_guard.js']],
  ['t_lineup_policy_parity', 'node', ['tools/test/t_lineup_policy_parity.js']],
  ['t_yahoo_action_interleave', 'node', ['tools/test/t_yahoo_action_interleave.js']],
  ['t_desk', 'node', ['tools/test/t_desk.js']],
  ['t_injury_punt', 'node', ['tools/test/t_injury_punt.js']],
  ['t_league', 'node', ['tools/test/t_league.js']],
  ['t_review', 'node', ['tools/test/t_review.js']],
  ['t_period', 'node', ['tools/test/t_period.js']],
  ['t_mm_team', 'node', ['tools/test/t_mm_team.js']], ['t_fa_label', 'node', ['tools/test/t_fa_label.js']], ['t_weeks', 'node', ['tools/test/t_weeks.js']],
  ['t_perf_archive', 'node', ['tools/test/t_perf_archive.js']],
  ['t_perf_journal', 'node', ['tools/test/t_perf_journal.js']],
  ['t_perf_background', 'node', ['tools/test/t_perf_background.js']],
  ['t_perf_replay', 'node', ['tools/test/t_perf_replay.js']],
  ['t_perf_stream', 'node', ['tools/test/t_perf_stream.js']],
  ['t_perf_forecast', 'node', ['tools/test/t_perf_forecast.js']],
  ['t_perf_lineup_trade', 'node', ['tools/test/t_perf_lineup_trade.js']],
  ['t_perf_bench', 'node', ['tools/test/t_perf_bench.js']],
  ['t_perf_report', 'node', ['tools/test/t_perf_report.js']],
  ['t_perf_isolation', 'node', ['tools/test/t_perf_isolation.js']],
  ['t_perf_view', 'node', ['tools/test/t_perf_view.js']],
];
let bad = 0, next = 0; const many = Math.max(2, Math.min(6, Math.floor((os.cpus() || []).length / 2)));
const one = ([name, cmd, args, env]) => new Promise(done => { let out = ''; const p = spawn(cmd, args, { shell: process.platform === 'win32', env: Object.assign({}, process.env, env) });
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); const end = ok => { if (!ok) bad++; console.log((ok ? '✓ ' : '✗ ') + name + (ok ? '' : '\n' + out)); done(); };
  p.on('error', e => { out += e.message; end(false); }); p.on('close', code => end(code === 0)); });
const worker = async () => { while (next < steps.length) await one(steps[next++]); };
Promise.all(Array.from({ length: many }, worker)).then(() => { console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0); });
