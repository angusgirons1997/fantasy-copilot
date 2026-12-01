# Sixth Man — GPT contextual catch-up

Prepared by Claude (primary developer) on 1 December 2026 (Sydney) for GPT, which last reviewed the project through Codex against the
v8.8.0 baseline (late November 2026).

> **Update, 1 Dec (later):** until Claude is back next week, Codex implements and GPT reviews. What's in flight (the trade fixes on
> branch `trade-fixes-for-review`, not released) and the next corrections are in section 0 of `CLAUDE_HANDOFF.md`. The trade work
> since this briefing is in the newest sections of `CLAUDE.md`. Sections 2 to 6 below predate it.

When written this was a briefing, not a handover: Claude was the primary developer. Nothing in this
document changes the application. It is written from the repository, its documentation and the recent Claude development sessions;
where something could not be verified it says so.

Conventions used below:
- **Released** = signed by Mozilla and published as a GitHub release (Firefox installs these).
- **Unreleased** = in the repository on the owner's PC but not yet published. A push to `main` publishes, so the owner approves every release.
- **Proposed** = discussed, not built.
- Read `CLAUDE_HANDOFF.md` (the rules and traps) before any work in the repository.
- "BBM" = Basketball Monster. Player names are public NBA players. Other managers' team names are left out.

---

## 1. Current project state

### Repository and version

| Item | Value |
|---|---|
| Repository | https://github.com/angusgirons1997/fantasy-copilot (folder on the owner's PC: `sixth-man`) |
| Branch | `main` (the only branch; a push to `main` runs the release workflow) |
| Newest released version | **8.9.2** (1 Dec, commit `d0bfb7b`: the full-lineup fix `7d51204` plus the version bump) |
| Unreleased app changes | None |
| Version actually running in the owner's Firefox | **8.9.0** (checked in Firefox's `extensions.json` on 1 Dec). 8.9.1 and 8.9.2 had not been installed yet; Firefox installs updates on its own schedule |
| Uncommitted changes | None in application code. This document (`GPT_CONTEXT_CATCHUP.md`) is new and not committed |
| Baseline GPT/Codex reviewed | v8.8.0, commit `8f663f81e948a3c63546372f568272111c1f74b3`; restore tag `pre-codex-8.8.0` |

### What Sixth Man is

A Firefox add-on (Manifest V2, sidebar) for Yahoo head-to-head categories fantasy basketball. The owner plays two Yahoo leagues:
"Mad dogs and friends" (9 categories) and "Boomers vs Brits" (11 categories, including field goals made, free throws made and
double-doubles). It must work for any league, roster, build or punt; nothing may be specific to the owner's teams.

**Governing product rule (owner, 28 Nov, tightened through the 29 Nov–1 Dec sessions):** Sixth Man retrieves, preserves, compares and
explains Basketball Monster's analysis and Yahoo's league facts; **the owner decides**. No competing model of its own: no own
projections, valuations, category weights, matchup odds, thresholds or verdicts standing in for BBM. Allowed: factual transformations
(differences between comparable native results, summing category chances, game counts, legal roster placement), sorting by native
numbers, and filters the owner sets explicitly.

### Architecture and stack

- **Plain JavaScript, no framework, no bundler** (AMO source submission would otherwise need build steps). One vendored library:
  NumberFlow 0.6.2 (`firefox/vendor/number-flow/`).
- **Background** (`firefox/bg.js`, `firefox/sync.js`): all reads of Yahoo and BBM run here on alarms, so two syncs never collide on BBM's
  stateful ASP.NET pages. Light sync every 15 min, full sync about every 6 h, selected reads on their own cadence (see section 5).
  BBM pages are driven by WebForms postbacks (`serialize`, `postAt`, `bbmOpen`), with BBM page settings restored afterwards.
- **Panel** (`firefox/season.html` + `season.js`, `context.js`, `engine.js`, `strategy.js`, `h2h.js`): renders from `browser.storage.local`;
  opening a page never starts a sync.
- **Content scripts** on Yahoo (`content.js`, `yroster.js`, `ypage.js`, `inject.js`): read Yahoo pages and, only when the owner presses
  "Set lineups", submit lineups through Yahoo's own pages.
- **Phone page** (`tools/phone/server.js`, `tools/phone/shim.js`): a Node server on the PC (127.0.0.1:8770) serves the same panel
  read-only to the owner's iPhone through Tailscale (`tailscale serve`), using a copy of the add-on's storage that the background posts
  every 5 minutes (sign-in keys stripped). Since 30 Nov the phone can also ask Trade Monster (see below).
- **Release**: `.github/workflows/firefox.yml` runs `node tools/test/all.js`, then signs the add-on with Mozilla (unlisted channel,
  `web-ext sign`), publishes a GitHub release and updates `updates.json`, which Firefox polls. AMO secrets live in GitHub secrets.

Main files (lines): `season.js` 1,936 · `sync.js` 1,077 · `context.js` 406 · `panel.js` 389 · `engine.js` 139 (was 534 at v8.8.0) ·
`advice.js` 128 · `yroster.js` 135 · `mm.js` 101 · `h2h.js` 47 (was the old week model) · `strategy.js` 24.

### Integrations (what is read, from where)

| Source | Tool / page | Stored as | Used for |
|---|---|---|---|
| BBM Matchup Monster | matchupmonster.aspx | `mm:` | Category win probabilities and projected totals for this week and next (Matchup page) |
| BBM Trade Monster "Find Trades" | trademonster.aspx | `bbmtm:<lid>` | Daily one-for-one swaps for each of the owner's players |
| BBM Trade Monster "Analyze Trade" | trademonster.aspx | `tmx:<lid>` (since 8.9.1) | Live exact score of a specific deal (Yahoo trade page, deal builder, phone) |
| BBM Trade Monster "Find Free Agents" | trademonster.aspx | `bbmfa:<lid>` | Pickups and Who to drop, every ~2.5 h and after league adds/drops |
| BBM Trade Monster "Analyze Add/Drop" | trademonster.aspx | session | Live score of the add/drop on Yahoo's add page |
| BBM Team Lineup Schedule | teamschedule.aspx | `bbmlu:<lid>` (since step 7) | Who BBM would start each day (this week and next) |
| BBM Analysis Monster | team values | `bbmstand:<lid>` | Build page, standings tables |
| BBM rankings / weekly projections exports | various | `bx:<lid>` | Per-game projections, BBM value (`lv`), category values (`cv`), analyst notes |
| Yahoo team, matchup, standings, settings, transactions | Yahoo pages / official API | `yr:`, `ylu:`, `ylive:`, `ystand:`, `ysetp:`, `tx:`, `lgscan:` | League facts, rosters, injury tags, Current ranks (never Pre-Season) |
| NBA schedule | cdn.nba.com | `nbasched` | Game days |

### Development conventions and documentation

- `CLAUDE.md` (repository root) is the running record of every agreed rule and decision, version by version; it is long and is the
  single most important file to read. Sections from "Codex review work (integrated 28 Nov 2026)" onwards cover the period since the
  GPT/Codex review.
- `HANDOFF.md` records the state of the "retire Sixth Man's own judgment" series after step 5 (29 Nov); items marked Done since.
- Owner's working rules for this series: one step at a time; a plain-English before-and-after with real examples from both leagues;
  the owner's yes before building; check each step with `node tools/test/all.js`, real-data replays on both leagues, and the phone page.
  Never use Yahoo's Pre-Season rank; never type passwords; no live Yahoo roster or lineup action without the owner's explicit yes;
  more automated BBM/Yahoo page loads need the owner's decision; never commit store exports (they hold league data).
- Communication preferences (owner, 30 Nov–1 Dec): plain language; don't talk about "committed / pushed" — an update is either
  **released or not**; no abbreviations in the UI.

---

## 2. Changes since the GPT/Codex review (v8.8.0 → today)

32 commits after the `pre-codex-8.8.0` tag. Releases since: **8.9.0** (30 Nov), **8.9.1** and **8.9.2** (1 Dec).

### 2.1 Codex patches integrated (28 Nov, commits `089fd8d`…`2d7ae21`, documented in `f73da53`)
The seven Codex patches were applied unchanged from the isolated copy: saved results on Trades and Pickups with per-result retrieval
time, coverage and input evidence; owner-triggered recheck of one exact result; Daily Brief "since your last visit"; Finder "All
scored" renamed "Above minimum"; the combined weekly chance labelled a Sixth Man estimate; lineup submission safeguards; exact no-drop
analysis for an open spot; pickup timing and restrictions; the suspect BBM games-field guard. Codex's automatic reads (a finished
day's Yahoo lineup, that day's BBM player results) were kept by the owner.

### 2.2 The "BBM facilitator" series: retiring Sixth Man's own judgment (29 Nov, all released in 8.9.0)

| Step | Commit | What was removed or changed | Why |
|---|---|---|---|
| 1 | `d63de6a` | Combined "chance to win the week" gone everywhere; Matchup shows BBM's category chances and their sum as expected categories. News-keyword scorer deleted | Codex finding 2: independent-categories product was Sixth Man's own model |
| 2 | `42c95ee` | Anchors, category bands (dead/swing/locked), best-punt verdict, fit labels (Surplus / Value in lost / Anchor), other teams' "needs", 20–80% in-play cut-off, top-half drop protection | Own thresholds and classifications |
| 3 | `b0d084c` | Yahoo rank check reduced to the owner's 80% filter (no draft-round exception); trade-chip weak/strong verdict replaced by both ranks as numbers | Owner's filter is allowed; the exception and verdict were ours |
| 4 | `7843e1c` | Lineup planner cut to legal placement; own odds, Monte Carlo, spread calibration and forecast check, streaming suggestions removed | Own week model |
| 5 | `bcbeaeb` | Overnight multi-player trade shortlist retired (~120 BBM page loads a night; 104 deals asked on 28 Nov found 1 realistic deal; its value-curve screen did not predict Analyze Trade) | Owner chose option A |
| 6 | `0893dab` | Leftover board/band scaffolding (`H2H.board`, `STRAT.bands` snapshots) deleted; advice log uses BBM's own highest-value free agent | Clean-up |
| 7 | `5b618ce`, `0f6c543` | **Starters come from BBM's Team Lineup Schedule** (beige = start, unshaded = bench, pink = out), read every 2 h and after roster changes; a day whose shading disagrees with BBM's own "Active" row is unreadable and keeps Yahoo's lineup. Yahoo hard-out tags, IL spots, no game, dropped and locked players still override BBM. Next week: BBM's "Next Week" button only moves on the second press (found live) | Owner (29 Nov): "this is who Basketball Monster thinks you should start" |
| follow-up | `30fd1b7` | Last on-screen judgments removed: live card's Swing/Safe/Gone/Protect labels (85/60/40/15% cut-offs), next-week "stronger in" line and "Four-game free agents" ranking, punted categories in "Best in", Yahoo trade page's ±0.5 strong/weak lines (now the three best BBM category values as numbers) | Owner: "Remove all" |

### 2.3 UI/UX changes (30 Nov–1 Dec)
- Panel always opens on **Matchup** (tab kept in memory only). Swiping the expected-categories card switches this/next week.
- **Saved results** moved off Trades/Pickups into Settings → Diagnostics (owner: backend checking, not for daily use).
- **"Since your last visit"** removed (owner: implied by the data being current).
- Pickups: **Free agents / Who to drop** share one spot with a sub-tab switch; over Yahoo's roster limit it opens on Who to drop.
- **Deal builder** on every Trade block swap ("Expand this deal"): a Get / Give / Drop summary, then tick lists of the other team's
  players and the owner's (six per side by BBM rest-of-season value, then "Show N more"), each with BBM's value on the right; a "You'd
  drop" list when getting more players than giving; "Ask Trade Monster · 2-for-1" runs Analyze Trade on exactly that deal; the
  coloured result (you +x · them y of 99) and the existing detail folds appear below. Two redesigns at the owner's request (radio lists
  were "clunky"; chips replaced by a list with ratings).
- **Phone asks**: the phone page queues a deal on the PC's phone server; Firefox (from 8.9.0) collects it every 5 s, asks Trade Monster
  and posts the answer back (typically 8–12 s; 29 s observed once). The phone says at once when Firefox isn't collecting.
- **One Trade Monster reading per swap** (8.9.1): every Analyze Trade answer is saved (`tmx:`), and every page uses it instead of the
  daily Find Trades number when it is newer; each swap line names its source and age ("Trade Monster Find Trades, 21 h ago").
- Phone page re-reads the PC's copy when the owner returns to it, and keeps phone-side settings (e.g. the trade block) in the phone's
  localStorage.

### 2.4 Bug fixes and regressions
- **Phone asks silently dropped** (found 1 Dec, fixed on the phone server, no release needed): the add-on has no host permission for
  127.0.0.1, so Firefox let the request through but blocked the add-on from reading the reply; asks were marked taken and lost. The server
  now sends `access-control-allow-origin` to the add-on.
- **Stale phone copy**: an iPhone home-screen page kept a days-old copy (showed an old +5 / 0 for a swap whose current list read was
  +1 / +2). Fixed by re-reading on return (above).
- **Regression introduced in step 7, fixed in 8.9.2** (`7d51204`): when one of BBM's starters is unavailable on Yahoo (here
  Jalen Duren, on Yahoo's IL but active in BBM's lineup on Wed 2 Dec), Sixth Man correctly benched him but, under step 7's rule "never fill
  a free spot", left the spot empty — showing 9 starters and "bench Stephon Castle". The fix fills any spot BBM's starters leave free
  with a benched player who has a game, healthy before questionable, highest **BBM rest-of-season value** first. Released in
  8.9.2 with the owner's yes (1 Dec).
- Refused-day lineup test gap (when every starter is locked) fixed in the test; a lineup test that assumed singular wording fixed.

### 2.5 Status of the previous GPT/Codex findings

| GPT/Codex finding (Targeted development review, 28 Nov) | Status | Notes |
|---|---|---|
| 1. Give the owner control of the lineup being analysed; Yahoo's saved lineup as baseline; show legal alternatives; owner chooses what BBM analyses | **Superseded / partly rejected** | The owner chose BBM as the starter source (Team Lineup Schedule), not Yahoo-baseline-plus-owner-choice. Yahoo's lineup is the fallback only when BBM hasn't given a day or it's unreadable. **Disagreement to flag:** the 1 Dec fix (`7d51204`) reintroduces an automatic replacement choice — by BBM's own value, but the choice of *using value for replacement* is Sixth Man's. Codex warned against exactly this kind of local replacement ranking. The owner's explicit demand was a full lineup. Not yet released |
| 1 (cont.) Planned lineup is sent to Matchup Monster (`tickPlan`) | **Outstanding** | Still active: the plan (now BBM's lineup) is ticked into Matchup Monster before reading the week. Codex's "Save Selections" round-trip is still unverified |
| 1 (cont.) Late-scratch alert picks "the first eligible bench player" | **Outstanding** | `newsCheck` in sync.js was not changed in this series; it still names one swap |
| 2. Combined weekly odds are local | **Accepted, done** (step 1) |  |
| 2. Streaming/pickup timing scored locally | **Accepted, mostly done** (steps 2, 4, follow-up). "Wait until Monday" (game count comparison) remains: factual |  |
| 2. Inferred punts, team fit, opponent needs | **Accepted, done** for fit/needs (step 2). Punts: the in-app punt starts from BBM's own punt setting, then the owner sets it in Sixth Man; it never changes BBM's settings |  |
| 3. Saved results visible independently of other data | **Accepted then modified by the owner**: built (Codex patch), then moved to Settings → Diagnostics (30 Nov) |  |
| 3. "All scored" → "Above minimum" | Accepted |  |
| 4. Freshness meaningful on the Brief; "since your last visit" | **Accepted then removed by the owner** (30 Nov). Per-swap source and age now shown on trade lines (8.9.1) |  |
| 4. tmAsk reuse without checking inputs | **Partly addressed**: exact answers show retrieval time and a recheck button (Codex); 8.9.1 stores answers with timestamps; the 2.5 h reuse window remains |  |
| 5. Schedule Grid, Daily Projections, Usage Monster, analyst feed | **Outstanding** (not started) |  |
| Historical games field ("g") unsafe | **Kept** (guard unchanged) | Root cause on BBM's side unresolved |
| Trade discovery: cached shortlist missed native deals | **Superseded**: shortlist retired (step 5); multi-player deals now built by the owner in the deal builder and scored live |  |
| Matchup Monster "Process" reverts selections; "Save Selections" | **Outstanding / unverified** | Not looked at since |
| Deferred: Trade Workshop, Player Radar, more backtesting | Still deferred |  |

---

## 3. Current product direction

### Owner's objectives (as understood)
- Win more categories in two Yahoo H2H leagues with less effort: one place that shows what BBM recommends, current against Yahoo's facts,
  on PC and iPhone.
- **Trust**: every number traceable to BBM or Yahoo, with its source and age; one reading per question, the same across pages and devices
  (owner, 1 Dec: "this should only be seeing one trade reading which should be the trade reading across the board").
- **Speed**: the owner finds the app slow (1 Dec) — both page load in Firefox and Trade Monster asks.
- **Correct, complete lineups**: "I clearly need to start a full 10 player roster" (1 Dec).

### Agreed principles and constraints
- BBM supplies analysis, Yahoo supplies facts, the owner decides; no own model (section 1).
- The app never makes roster changes; lineups are pushed only when the owner presses Set lineups. Never change BBM punt settings unless asked;
  restore BBM page settings after postbacks.
- Trades are evaluated one at a time; never recommend specific player-for-player deals as advice — show BBM's numbers and the owner's filters.
- Yahoo Current rank only, never Pre-Season.
- UI: no abbreviations; light and dark themes; plain colour-coded words plus the numbers; Sixth Man brand (navy/orange/cream, Poppins,
  Barlow Condensed, Graduate; fonts bundled).
- No Chrome build.

### How the vision evolved
- ≤ 8.8.0: Sixth Man had its own "one measure" (expected categories won per week from BBM projections), own bands, anchors, week odds
  and lineup optimiser, increasingly wrapped around BBM tools.
- 28 Nov (GPT/Codex review): native results visible and dated; local judgments to be retired in phases with approval.
- 29 Nov: the owner went further — **retire all of Sixth Man's own judgment**, including lineups: BBM decides who starts.
- 30 Nov–1 Dec: shift from analysis plumbing to **usability**: open on Matchup, fewer panels, the deal builder, phone parity (asking
  Trade Monster from the phone), one consistent reading. And a pragmatic correction: lineups must be full even when BBM's own lineup
  is out of date with Yahoo's injury list.

### Recent owner decisions and feedback (chronological)
- 29 Nov: "Yes remove the old" (planner); lineups = "who Basketball Monster thinks you should start".
- 30 Nov: open on Matchup; restore the swipe to next week; Saved results are backend-only; Who to drop and Free agents in one tile with
  a sub-menu; no "since your last visit"; remove all remaining Sixth Man judgments; deal builder must expand swaps into 2-for-1 / 2-for-2;
  builder redesigned twice (list rows, BBM value on the right — "DO NOT COME UP WITH YOUR OWN METRIC"); phone must be able to ask.
- 1 Dec: "released or not" language; one trade reading across the board; full 10-player lineups; asked Claude to install updates in
  Firefox directly (done for 8.9.0 by swapping the signed file while Firefox was closed).
- A real trade (Castle for Derrick White, Boomers) was accepted and then **vetoed** by the league because it looked uneven on Yahoo's
  totals. BBM scored it modestly positive for both sides; the owner questioned how. Explanation given: Trade Monster measures weekly
  category matchups across the league, not player totals; the owner punts assists and 3-pointers in that league (BBM setting), where
  Castle's edge lies, while White adds blocks, steals and fewer turnovers. This is a useful case for GPT: **BBM's view and what other
  managers see (Yahoo totals/ranks) diverge**, and only the owner's rank filter addresses acceptance.

---

## 4. Current work in progress

| Item | State |
|---|---|
| Full-lineup fix (`7d51204`) | Released in 8.9.2 (1 Dec) |
| 8.9.1/8.9.2 in Firefox | Released; Firefox was still on 8.9.0. Claude offered to install it (close Firefox, swap the signed file, reopen) |
| "Set lineups" on Yahoo | **Never watched live with the owner since step 7** (planned; required before relying on it) |
| Firefox background reading Team Lineup Schedule | Verified live only by running the same steps in the in-app browser (29 Nov); the 8.9.0 background has since stored `bbmlu:` for both leagues (seen in the phone copy), but not independently audited |
| Speed complaint (1 Dec) | Not investigated beyond Trade Monster asks. Analyze Trade on BBM: ~6 s for its three page loads (timed live); phone round trip 8–12 s (once 29 s while a sync was running). Panel render speed in Firefox not measured |

### Known technical debt and limitations
- `tickPlan` still sends the planned lineup to Matchup Monster; Matchup Monster's "Save Selections" round trip unverified.
- Late-scratch alert (`newsCheck`) still names one replacement by its own rule.
- `bbmAnalyze` leaves BBM's selected league on the league it asked about (the sync switches leagues as needed, but the "restore BBM page
  settings" rule is not met for that one setting).
- Exact answers are reused for 2.5 h within a session (`exactResult`), separate from the stored `tmx:` answers.
- Phone settings overlay (`sset:`, `activeLeague`) wins over the PC's copy for those keys forever; there is no merge.
- `h2h.js` remains only to add up Yahoo's live totals; `strategy.js` keeps name/category helpers.
- `t_stand` fails on Boomers data (hand calculation vs table 3; "header shows the maths"); pre-existing before this series and **never
  investigated**.
- Historical "games" field from BBM's Full Season view is unreliable (Codex); guarded, not resolved.
- The add-on has no host permission for the phone server (127.0.0.1); the phone round trip depends on the server's CORS header.

---

## 5. Validation and reliability

### Tests
- `node tools/test/all.js` (lint plus 13 scripts: t_ilback2, t_tags, t_advice, t_names, t_yahoo, t_phone, t_bbm, t_alert, t_decisions,
  t_season_end, t_bbm_only, t_multi, t_one_reading): **all pass** at `7d51204` (1 Dec). Runs in the release workflow before signing.
- Real-data replays (store copies of the owner's leagues, never committed): `t_render.js` and `t_lineup.js` pass for both leagues on the
  1 Dec copy and the 29 Nov copies; `t_native_results.js` passes (Mad dogs 699 trades / 300 pickups, Boomers 660 / 360 saved rows on 1 Dec).
- `t_stand.js`: Mad dogs passes; **Boomers fails (5 checks)**, pre-existing.
- Unit/fixture tests added in this period: Team Lineup Schedule parser (real markup, year boundary, unreadable day), planner with BBM
  lineups, "newest Trade Monster answer wins", phone ask queue (same-site only, add-on only, CORS header, "not collecting" response).

### Validated against live data (1 Dec unless stated)
- Team Lineup Schedule read on both leagues: right team chosen by name, 14 days, every day matching BBM's Active row, BBM active spots equal
  Yahoo's (29 Nov, in the in-app browser).
- Analyze Trade timings (~6 s on BBM) and that its per-player "Drop" option changes the score (Tatum for Reaves + Cunningham: no drop +2,
  drop Clingan −6, drop Robinson +3).
- End-to-end phone ask through Firefox 8.9.0 (8–12 s).
- Firefox 8.9.0 installed and active after the file swap.

### Unverified / assumptions
- Firefox's own "Set lineups" with BBM-chosen starters (step 7 onwards) — not yet watched.
- Whether BBM re-picks its lineup when one of its starters is ruled out on its own news.
- The 8.9.1 "one reading" behaviour inside Firefox (it is tested offline and the phone side works; Firefox isn't on 8.9.1 yet).
- Matchup Monster "Save Selections"; BBM's historical games field; Schedule Grid / Daily Projections / Usage Monster retrieval.
- Why Find Trades and Analyze Trade differ for the same swap at nearby times (observed: +1/+2 list vs +3/+1 live, a few hours apart).
  Not tested whether they agree when read at the same moment.

### Evidence the app improves decisions or results
**None established.** The advice log (`advlog:`), projection scorecard and "Does the advice win?" scorecard exist, but the model they
scored was retired, and no analysis since 28 Nov measures whether following BBM-through-Sixth-Man wins more categories. Codex's review
reached the same conclusion. The one live trade outcome in this period (vetoed) is anecdotal.

---

## 6. Forward direction

### Roadmap and priorities (as currently understood; not formally agreed)
1. Confirm Firefox has updated to 8.9.2 (full lineups).
2. Watch "Set lineups" on Yahoo once with the owner.
3. Speed: measure panel render and sync contention; decide whether Trade Monster asks should run outside the background sync's queue.
4. Remaining local logic: late-scratch replacement, the full-lineup replacement order, `tickPlan` into Matchup Monster.
5. Investigate `t_stand` on Boomers.
6. Decide whether to measure outcomes again (advice scorecard on BBM-sourced decisions).

### Open product and technical decisions
- Is "fill a free spot by BBM rest-of-season value" acceptable as the owner's rule, or should the owner choose replacements (Codex's
  recommendation)?
- Should Find Trades and Analyze Trade be reconciled further (e.g. analyze every displayed swap at display time, at a page-load cost)?
- Trade acceptance: other managers judge on Yahoo totals/ranks; the only acceptance signal is the owner's 80% rank filter. Is more needed?
- Should the phone overlay settings sync back to the PC?
- How much more automated BBM traffic is acceptable (each new read needs the owner's decision)?

### Where GPT and Codex could add value
- **Independent verification** of the full-lineup rule and the lineup pipeline end to end (BBM lineup → Yahoo overrides → fill → Set lineups),
  ideally with a captured real day.
- **BBM methodology research**: why Find Trades and Analyze Trade differ; what Trade Monster's settings (Per Game Value, Remaining
  Projections, Josh projections) imply for the Win% numbers; whether Team Lineup Schedule respects Yahoo injured-list spots.
- **Performance profiling** of the panel (`season.js` renders large HTML strings for every tab; Settings now includes all saved results).
- **Outcome measurement design**: a credible way to tell whether the app improves category wins.
- **UX review** of the Matchup, Lineup, Pickups and Trades pages on a phone, against the owner's "fast, few panels, one reading" goals.
- The `t_stand` Boomers failure.

---

## 7. Supporting material

### Repository files to read first
- `CLAUDE.md` — all rules and decisions (start at "Codex review work (integrated 28 Nov 2026)" and read to the end).
- `HANDOFF.md` — series state after step 5.
- `firefox/season.js` — `resolveDay` (lineup per day, the new fill), `tmDeals` (one reading per swap), `xpHtml` / `anaOn` / `phoneAsk`
  (deal builder and asks), `pickupTile`, `dropOrder`, `nativeResultsHtml`.
- `firefox/sync.js` — `parseTLS` / `bbmLineups` (Team Lineup Schedule), `bbmAnalyze` (+ `tmx:` save), `bbmFAs`, `bbmTrades`, `tickPlan`, `newsCheck`.
- `firefox/engine.js` — lineup placement from BBM's starters.
- `firefox/context.js` — `tmVerdict`, `o1`, `liveCard`, `nextCard`.
- `firefox/bg.js` — alarms, phone-ask collector.
- `tools/phone/server.js`, `tools/phone/shim.js` — phone page and ask queue.
- `tools/test/` — `all.js` and the scripts above; `t_lineup.js`, `t_render.js`, `t_native_results.js`, `t_stand.js` take a store export.
- `.github/workflows/firefox.yml` — release pipeline.

### Commits worth inspecting
`f73da53` (Codex integration record) · `d63de6a`, `42c95ee`, `b0d084c`, `7843e1c`, `bcbeaeb`, `0893dab`, `5b618ce` (series steps 1–7) ·
`30fd1b7` (last judgments removed) · `7677527`, `5bda0ed`, `7baa28b` (deal builder) · `4ffb78b` (phone ask CORS fix) · `828f6e4`
(one reading per swap) · `7d51204` (full-lineup fix, released in 8.9.2).

### Earlier GPT/Codex material (outside the repository, on the owner's PC)
`OneDrive\Documents\ChatGPT\Sixth Man\` — `GPT_DEVELOPMENT_REVIEW.md` and `Codex pickup review\` (`CLAUDE_FINAL_HANDOFF.md`,
`SIXTH_MAN_TARGETED_DEVELOPMENT_REVIEW.md`, `BASKETBALL_MONSTER_INTELLIGENCE_AUDIT.txt`, the patch series).

### Screenshots (not in the repository; the owner can attach them)
- Deal builder as a list with BBM values and Trade Monster's result (phone page, 30 Nov) — taken by Claude in the in-app browser
  (the +6 / −1 shown was a stand-in, not a real answer).
- The owner's Yahoo Research Assistant comparison of Derrick White vs Stephon Castle (season and remaining projections), 1 Dec.
- The owner's Firefox screenshot of the Lineup page for Wed 2 Dec in Boomers showing 9 starters and "Move to bench" for Castle
  (the regression fixed in `7d51204`), 1 Dec.

### Not included on purpose
Credentials, tokens, the owner's email, store exports, other managers' team names, and the phone server's Tailscale address.
