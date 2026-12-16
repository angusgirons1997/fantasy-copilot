// Development impact register (Performance phase, file 03 section 6): one entry per material change, with its hypothesis, baseline,
// window, tests and decision. measurementOnly entries may only expect evidence metrics to move. Shown in Season → Performance on the
// desktop and in the offline report (tools/perf/report.js). Edit here only.
// Approved logic baseline: 9.4.0 (the handoff names v9.3.0; 9.4.0 is the version released with the owner's 8 Dec review decisions).
(function (root) {
const ENTRIES = [
  {
    "id": "IR-001",
    "hypothesis": "The evidence archive, decision journal and offline replay record what Sixth Man showed and what happened without changing any advice, ranking, native number, lineup policy or filter.",
    "metric": "E01 evidence completeness; E02 scoreability",
    "baseline": "9.4.0 (no archive: retention deleted mmw after 14 days and pjday/ylu after 42)",
    "window": "from installation of the release carrying it to the end of the season",
    "version": "9.5.0 (released 9 Dec 2026)",
    "approval": "owner approved the 9.5.0 release (9 Dec 2026)",
    "tests": "t_perf_archive, t_perf_journal, t_perf_replay, t_perf_stream, t_perf_forecast, t_perf_lineup_trade, t_perf_bench, t_perf_report, t_perf_isolation; full suite unchanged",
    "decision": "pending",
    "measurementOnly": true,
    "evidence": "weekly report evidence health"
  },
  {
    "id": "IR-002",
    "hypothesis": "Recording what Find Free Agents tested after every PC sync (not only when a page is drawn on the PC) gives every week candidate snapshots, so replays and benchmarks have evidence whether the owner looks on the phone or the PC. Pre-action exposure is separated from later association, and every confirmed move is accounted for in the joint replay. No advice, ranking or native number changes.",
    "metric": "E01 evidence completeness (candidate snapshots per week); D02 exposure split (pre-action / timing unresolved / retrospective); P02 joint replay coverage",
    "baseline": "9.6.1 (candidate snapshots only from pages drawn on the PC: 0 recorded 2 to 9 Dec)",
    "window": "from installation of the release carrying it to the end of the season",
    "version": "9.6.2 (released 10 Dec 2026)",
    "approval": "owner asked for background recording and approved the 9.6.2 release (10 Dec 2026)",
    "tests": "t_perf_background, t_perf_journal (AU-003), t_perf_replay (CR-003), t_perf_isolation",
    "decision": "pending",
    "measurementOnly": true,
    "evidence": "weekly report evidence health"
  },
  {
    "id": "IR-003",
    "hypothesis": "Reading player results whichever league is selected on the projection site, catching up every missed day, dating two-week matchups and matching Yahoo moves correctly lets finished matchups be scored. The weekly question gives a blind own pick to compare with. No advice, ranking or native number changes.",
    "metric": "E01 evidence completeness (days with results and final lineups); E02 scoreability (scored decisions)",
    "baseline": "9.11.2 (0 of 7 recorded pickups fully scored on 16 Dec 2026, 0 own picks)",
    "window": "from installation of the release carrying it to the end of the season",
    "version": "9.12.0 (released 17 Dec 2026)",
    "approval": "owner approved building it (16 Dec 2026) and the 9.12.0 release (17 Dec 2026)",
    "tests": "t_weeks, t_decisions, t_perf_journal, t_perf_view, t_perf_report, t_phone, t_perf_isolation",
    "decision": "pending",
    "measurementOnly": true,
    "evidence": "weekly report evidence health"
  }
];
if (typeof module !== 'undefined' && module.exports) module.exports = ENTRIES;
root.PERF_REGISTER = ENTRIES;
})(typeof window !== 'undefined' ? window : globalThis);
