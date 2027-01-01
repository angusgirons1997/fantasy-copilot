# Sixth Man Performance & Competitive Advantage: completion register

As of 9 Dec 2026. Commits fc01b06 → e6ce87e on `main`, local only (not pushed, not released). Baseline: 9.4.0.
Status words: code complete = built and tested on synthetic data; **live pending** = needs real weeks of evidence before anything can be
called validated. No item demonstrates competitive advantage yet: the private archive has no fully reconcilable matchup week.

| # | Item | Status | Files / functions | Tests | Real evidence | Limitation / owner decision |
|---|---|---|---|---|---|---|
| P01 | Baseline audit, both leagues | Code complete, run | `tools/perf/audit.js` | t_perf_archive | Run on the 9 Dec store: 171 records; daily results from 2 Dec only; final lineups from 22 Nov (League A 7 of 49 days) | Evidence before late Nov is gone (retention), not recoverable |
| P02 | Private versioned archive, migration | Code complete | `evidence.js` (`Archive`, `ingest`, `migrate`, content-hashed revisions) | t_perf_archive A01–A04 | Live in 9.4.0 store? No: ships with 9.5.0 | Archive location (decision 1) |
| P03 | Retention safety, backup/restore, health | Code complete | `evidence.js` cleanup gate (`covers`), `evhealth` self-test line, Diagnostics → Download / Restore evidence archive, PC mirror `/evidence` | t_perf_archive, t_phone, t_perf_isolation | Pending release | `unlimitedStorage` (decision 2) |
| P04 | Prospective native snapshots, full tested alternatives | Code complete | `journal.js` candidate snapshots (every Find Free Agents pair, unrounded, horizon, filters, coverage, both simple benchmarks) | t_perf_journal A05 | Pending release | Uses only reads the sync already makes |
| P05 | Decision events, confirmation, optional influence | Code complete | `journal.js` events, `J.reconcile`; `EVHOOK` in 4 places | t_perf_journal A06–A07 | Pending release | No owner UI for intent/audit answers yet (decision 7) |
| P06 | Daily replay, Yahoo reconciliation | Code complete | `replay.js` `timeline`, `substitute` (policy substitute-and-fill-v1), week chaining | t_perf_replay A08–A11 | Weeks 5–6 "incomplete" (daily results start 2 Dec) | Needs full weeks after release |
| P07 | Hold/alternative scoring, category correctness | Code complete | `replay.js` `scoreWeek`, `evaluateDecision`, `evaluateSuggestion` | t_perf_replay A12–A15 | Pending | Ties = 0.5; 3-decimal sensitivity flagged |
| P08 | Horizon / conflict / overlap | Code complete | `replay.js` horizons, joint non-additive matchup effect | t_perf_replay A16–A17 | Pending | |
| P09 | Streaming chains, starts, acquisitions | Code complete | `replay.js` `evaluateChain` | t_perf_stream A18 | 3 moves, intent unknown | Intent comes only from the owner (decision 7) |
| P10 | Forecast calibration / stability | Code complete | `forecast.js` (Brier vs 0.25, bins, stability over compatible revisions) | t_perf_forecast A19–A20 | 0 scored: see finding F-1 | Ties excluded until BBM's convention is known |
| P11 | Lineup execution and alternative replay | Code complete | `replay.js` `lineupExecution`, `lineupEffect` | t_perf_lineup_trade A21 | 0 pressed days in archive | |
| P12 | Complete trade follow-up | Code complete | `replay.js` `tradeLedger`, `evaluateTrade` | t_perf_lineup_trade A22 | 0 executed | Rejected offers: Yahoo doesn't show them (unavailable) |
| P13 | BBM / Yahoo simple benchmarks | Code complete | `bench.js` `simpleBenchmarks` (same drop) | t_perf_bench A23 | 0 complete pairs | |
| P14 | Manual BBM / unaided paired protocol, time | Code complete (scoring) | `bench.js` `auditPairs` (unaided recorded before reveal) | t_perf_bench A23 | None recorded | Recording UI not built (decision 5/7) |
| P15 | Search audit, gaps, expanded contribution, latency | Code complete | `bench.js` `searchEvidence`, `searchGap` | t_perf_bench A24 | 0 snapshots | Gap needs owner audits |
| P16 | Offline weekly scorecard, drilldown | Code complete, run | `perfreport.js` `build`/`markdown`, CLI `tools/perf/report.js` | t_perf_report A25–A29 | Private report v2 written (insufficient evidence) | |
| P17 | Rolling 4/8, season, version, uncertainty | Code complete | `perfreport.js` windows, cohorts, block bootstrap (≥ 8 periods) | t_perf_report A25–A27 | 0 of 8 periods | |
| P18 | Desktop Performance, phone summary | Code complete | `perfui.js`; Season → Performance (`season.js`, `desk.js`) | t_perf_view, t_perf_report A29 | Not yet seen in Firefox | Owner to review look (current design followed) |
| P19 | Weekly diagnostics, impact register | Code complete | `perfreport.js` `diagnostics`; `perfregister.js` (IR-001) | t_perf_report A30 | Diagnostics flag weeks 5–6 incomplete | Effect target (decision 6) |
| P20 | Full regression, no added requests, release approval | Code complete; **release awaiting owner** | t_perf_isolation (request counts = 9.4.0, no advice file reads the layer) | `node tools/test/all.js`: all passed; lint clean | | "Release as 9.5.0?" |

Preserved behaviour (unchanged, full suite green): protect, unrounded Win% points, three drops per extra free agent, best tested
replacement order, recent drops shown, descriptive punts, no Wait until Monday, Yahoo rank filter, full-lineup fill, bars +2 / +3 / −1,
draft panel. Live code only gained: four `EVHOOK` statements, the archive calls in the sync, the Performance sub-tab, the archive buttons
and the "exploratory" label on the old "Does the advice win?" card.

## Finding for the owner
- **F-1 Matchup Monster opponent:** the stored Matchup Monster weeks for 23 Nov and 30 Nov name the following week's opponent (Yahoo
  schedule disagrees); 7 and 14 Dec are right. The scorer excludes them (opponent-mismatch). Possibly a live collection timing issue;
  not fixed (logic outside this phase).

## Owner decisions
1. Archive location/retention: default = add-on IndexedDB + PC copy `%LOCALAPPDATA%\fantasy-copilot\evidence`, kept all season and after.
2. `unlimitedStorage` permission so Firefox never evicts the archive (manifest change; recommended).
3. Install 9.5.0 on the PC and restart the phone server (it gained `/evidence`).
4. Extra collection budget: none used. Earlier weeks can't be rebuilt.
5. Manual benchmark frequency (optional unaided/manual BBM audits): suggest one a week.
6. Practical effect target: suggest +0.5 category points per matchup over 8 periods before calling a change worthwhile.
7. How you record intent (stream / hold) and audits: no UI yet; propose a small "why" pick on Pickups later, with your approval.
8. Baseline naming: 9.4.0 (handoff said 9.3.0; 9.4.0 holds your 8 Dec decisions).

## Commands
- Report: `node tools/perf/report.js <store or evidence export> [--out folder] [--as-of YYYY-MM-DD] [--since 9.5.0] [--redact]`
  (writes `weekly-Aw<N>-Bw<M>-v<k>.json/.md`; refuses the repo; nothing written when unchanged).
- Evidence health: `node tools/perf/audit.js <file> --redact`. Tests: `node tools/test/all.js`.
- Schema: evidence docs `{type, lid, key, revs[{payload, observedAt, ingestedAt, appVersion, recordId, hash, completeness, seq}]}`,
  `schemaVersion` in the export; `migrate()` runs on open; restore only adds missing revisions.

## Weekly review (Monday)
Open Season → Performance on the PC: Yahoo result (context), pickups vs holding for the finished week, season line, "To look at".
Numbers only count once a matchup reconciles; under 8 matchups the answer stays "insufficient evidence" by design.

## Owner's answers, 9 Dec (and what was built: commits 3d69ea8, fd7182f)
1 archive location: yes. 2 `unlimitedStorage`: already in the manifest since Stage 1, nothing to change. 3 install: approved (after the
release). 4 no extra collection: fine. 5 own-pick audits: weekly Monday reminder built (bg.js `remindOwnPick`, one Firefox
notification, 9 am New York) + the three-step recorder on Season → Performance. 6 no effect target: every change tracked, noise vs real
decided afterwards; data collection is the objective. 7 intent: "Why did you make these moves?" (stream / keep / injury cover / other)
built. 8 baseline 9.4.0.
- Dashboards: PC/phone `perf.html` (full report, both leagues, download for review) and the private Claude artifact
  "Sixth Man Performance Review" (https://claude.ai/artifact/Ny9wZRE8TgHM9eFMX714N9), filled by `tools/perf/review-export.js` from the
  same report. Weekly refresh of the artifact: needs a scheduled task (owner to approve).
