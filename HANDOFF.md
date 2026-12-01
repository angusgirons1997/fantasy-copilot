# Sixth Man handoff (29 Nov 2026, after step 5)

> Out of date: this series is finished and released (8.9.0 to 8.9.2). Read `CLAUDE_HANDOFF.md` first.

## The goal
Retire all of Sixth Man's own judgment logic. Sixth Man becomes a facilitator of Basketball Monster (BBM): it retrieves, compares and
explains BBM's numbers; the owner decides. No competing model. Allowed: plain factual transformations (summing category chances into
expected categories, game counts, legal roster placement), sorting by native metrics, and filters the owner sets explicitly.

## How we work (owner's rules for this series)
- One step at a time. Show the owner a plain-English before-and-after with real league examples, get a yes, then build.
- Commit each step locally on `main`. **Do not push**: a push to `main` signs and publishes a release. No release until the whole
  series is done and the owner says so. Firefox stays on 8.8.0 until then.
- Check every step "virtually": `node tools/test/all.js`, then the real-data replays on both leagues
  ("Mad dogs and friends", "Boomers vs Brits") with the wrapped store copy, then the phone page (`tools/phone/server.js` on
  127.0.0.1:8770 serves the working tree, so it shows each step live).
- Never use Yahoo's Pre-Season rank. Never type passwords; ask before any sign-in. No live roster or lineup action on Yahoo without
  the owner's explicit yes. More automated BBM/Yahoo page loads need the owner's decision.

## Done (all local, not pushed)
| Commit | Step |
|---|---|
| d63de6a | 1. Combined week chance retired: Matchup shows BBM's expected categories (sum of Matchup Monster's category chances). Unused news-keyword scorer deleted. |
| 42c95ee | 2. Anchors, category bands, "best punt" verdict, fit labels (Surplus / Value in lost / Anchor), other teams' "needs", the 20–80% in-play cut-off and the top-half drop protection retired. Roster groups: A free agent does more / Trade Monster has a swap / Keep. Every one- and two-category punt ranked on BBM team values for the owner to pick. Recent adds tagged, not skipped. |
| b0d084c | 3. Yahoo rank checks: the owner's 80% rank filter stays without the made-up draft-round exception; Sixth Man's own multi-player Yahoo estimate and the trade-chip verdict removed; both Yahoo ranks shown on every swap. |
| 7843e1c, 04a2b64 | 4. Lineup planner: engine.js cut from 534 to ~135 lines. Healthy players with a game start in legal Yahoo spots; on a crowded day the order is BBM category values per game summed over the categories played for. Removed: own odds and Monte Carlo, spread calibration and its forecast check, keep-Yahoo tolerance, shooting protection, stream suggestions, the matchup-estimate timing line, opponent-games guesses. Track record now compares Matchup Monster's pre-week expected categories with the result. |
| (this commit) | 5. Overnight multi-player shortlist retired (owner chose A): no own value curve, 80% screen or guesses; ~120 fewer BBM page loads a night. Multi-player deals are scored only when ticked on Yahoo's trade page. |

Checks at 04a2b64: all tests pass; both leagues render cleanly; saved trades and pickups unchanged (748/56/320 and 695/48/360);
lineup test passes in both leagues (it now skips players whose game is under way).
Checks at step 5 (store copy of 29 Nov 04:03): all tests pass; saved trades and pickups 747/320 and 669/360, no packages. With this
newer store copy, t_lineup "a day Yahoo refused shows red" (both leagues) and t_render Boomers "Week and Pickups name the same
actionable pickup" fail identically at 8b5a82e, so they come from the newer data, not step 5. Not yet looked into.

## Left to do
1. **Done (step 6):** leftover scaffolding removed. Was: **Leftover scaffolding**: `h2h.js` board values (`B.mine` val, `B.swap`, `B.order`, `H2H.worth`) still feed `logAdvice` and forced
   drops, and the `STRAT.bands` snapshot code is still stored. Nothing on screen uses them; trace and remove.
2. **Small display follow-ups**: the Yahoo trade-page companion rows still say "strong in / weak in" with the old 0.5 rule; a player's
   "Best in" values can include a punted category (BBM's value as given; owner may prefer to hide punted ones).
3. **Done (step 7):** lineups come from Basketball Monster's Team Lineup Schedule (see CLAUDE.md). Was: **Unverified**: BBM's Lineup Monster and Matchup Monster's Save Selections were never looked at. They may pick or score lineups
   natively. Looking needs the owner to sign in to BBM in the browser pane.
4. **Before release**: owner reviews the whole series on the phone page; then version bump (8.9.0 by the numbering rule, or 9.0.0 if
   the owner calls it wholesale), push, and give the .xpi as a clickable link. "Set lineups" on Yahoo should be watched once with the
   owner before relying on it.

## Where things are
- Repo: `C:\Users\angus\Documents\Claude Projects\sixth-man` (rules and history in `CLAUDE.md`, step notes under "Owner's goal (28 Nov)").
- Store copy for replays: `%LOCALAPPDATA%\fantasy-copilot\phone-store.json` (wrap as `{at, store}`; never commit it).
- Tests: `tools/test/all.js`, `t_render.js`, `t_lineup.js`, `t_native_results.js` (each takes the store export and `--league`).
