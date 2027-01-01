# T3: can missed games be predicted better than by Basketball Monster's own weekly count?
Written 27 Dec 2026, before running. Data: store-2026-12-22.json (27 Dec copy not available).
Already seen: T1's result that players missed about 8 to 14% of counted games, that a flat cut doesn't help picks, and that perfect knowledge of who plays is worth about +0.07 categories a pick. So these weeks are EXPLORATORY.

**Cannot be tested yet: injury words.** The store keeps only today's injury tags, no dated history covering the league. Only recent absences and back-to-backs are tested here.

Weeks: 30 Nov, 7 Dec, 14 Dec. 23 Nov is left out: daily results start 22 Nov, so there is no history before it.
Players: rostered in either league, listed by both sites (T1's pool, both leagues merged, NAMES keys), Basketball Monster count above 0. Known gap: the stars lost to spelling (F-001).
Actual games and production: sum of the daily results Monday to Sunday (not pjact, which was read too early for 14 Dec).
Team game days: bundled schedule, plus any day at least 5 of a team's players have a line (NBA Cup). Team = team on 22 Dec.
History: daily results from 22 Nov to the SATURDAY before the week, because the forecasts were saved on Sunday afternoon. Secondary: to the Sunday.

Games predictions, each = Basketball Monster's count x p:
- P0: p = 1 (Basketball Monster as given).
- P1: flat p = average rate of the other two weeks.
- M1: p = (games played in his team's last 8 games + 4 x 0.9) / (games counted + 4). Constants fixed now.
- M2: p by current run of missed team games (0, 1, 2-3, 4+), rates from the other two weeks, each pulled toward P1 by 10 games' weight.
- M3: M2, with second nights of back-to-backs scaled by the rate ratio seen in the other two weeks.

Measure A: squared error of games in the week. Measure B: T1's simulated pickup (same code and category rules, Basketball Monster rates for every arm), categories a pick above P0; also the hindsight ceiling. 20,000 trials a week, 3 seeds.
Main candidate: M2. The others are reported, not chosen between afterwards.
Mark for "worth confirming": M2 beats P1 on A in all three weeks and by 5% or more on average, AND on B gains over P0 in all three weeks with a mean of +0.015 or more.
Mark for a finding: same direction on at least 4 later weeks (from 21 Dec) and the checker agrees.

## Correction after the first run (27 Dec), marks unchanged
The first run (`T3-first-run/`) counted unread games as missed games: some daily results lack whole games (SAS, ATL, TOR, IND on 3 Dec; more in the week of 7 Dec). Its numbers are void. Now: (1) each player's week is whichever of the daily sum and the weekly read (pjact) has more games; (2) a past team day counts as history only when at least 5 of the team's players have a line. Nothing else changed.
