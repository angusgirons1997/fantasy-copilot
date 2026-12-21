// Every check that needs no store export: lint (undefined names) and the browser-free tests. The release workflow runs this
// before signing, so a failing check blocks the release. Run: node tools/test/all.js (needs eslint 8 and jsdom installed)
const { spawnSync } = require('child_process');
const steps = [
  ['lint', 'npx', ['eslint', '--no-eslintrc', '-c', 'tools/test/eslintrc.json', 'firefox/*.js']],
  ['t_ilback2', 'node', ['tools/test/t_ilback2.js', 'firefox/season.js']],
  ['t_tags', 'node', ['tools/test/t_tags.js']],
  ['t_advice', 'node', ['tools/test/t_advice.js']],
  ['t_names', 'node', ['tools/test/t_names.js']],
  ['t_move', 'node', ['tools/test/t_move.js']],
  ['t_dash_moves', 'node', ['tools/test/t_dash_moves.js']],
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
let bad = 0;
for (const [name, cmd, args] of steps) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32' });
  const ok = r.status === 0; if (!ok) bad++;
  console.log((ok ? '✓ ' : '✗ ') + name + (ok ? '' : '\n' + (r.stdout || '') + (r.stderr || '')));
}
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
