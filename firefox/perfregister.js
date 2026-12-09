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
  }
];
if (typeof module !== 'undefined' && module.exports) module.exports = ENTRIES;
root.PERF_REGISTER = ENTRIES;
})(typeof window !== 'undefined' ? window : globalThis);
