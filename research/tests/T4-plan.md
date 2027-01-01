# T4: sources and pickup orders on the players really on waivers
Written 1 Jan 2027, before running. Data: `store-2027-01-01.json` (results), `store-2026-12-22.json` (Basketball Monster's forecast for everyone, read 3:33 am New York on Tue 22 Dec, before that day's games; rosters read the same hour).
Checked before writing, no results seen: every team's games are in the daily results for 22 Nov to 30 Dec, about 230 to 340 lines a full day, free agents included.
Already seen: T1 and T2 on rostered players for 21 Dec. NOT seen: anything on free agents.

Waiver pool: nobody's roster in that league (both sites' names in the weekly log; for 22 Dec the roster read), played in the 7 days before the window. Then the best 60 on per-game all-category value from the forecast being used by all rules or, for the source test, from the average of the two forecasts, so neither source picks the pool.
Made-up matchup: two random 10-man teams from that league's rostered players, 6 candidates from the pool. The candidate replaces one of my 4 worst by per-game value (the streaming spots); 9 categories. Real rosters and legal lineups are T5.

## Part A, sources (one window, 22 to 27 Dec, six days)
Basketball Monster (B), recent average (R: his games since 22 Nov, 3 or more), their plain average (M). Yahoo gives no forecast for free agents, so it can't be tested here.
- Error: per game and over the window, free agents only, against B.
- Decision: each source picks the add and drop with the most expected categories (T2's E). Games: B's count for all (A1), then team games for all (A2).
- One window can't meet T1's marks. It is exploratory: "worth confirming" needs a gain over B of +0.03 a pick or more AND over 2 jackknife errors. A finding needs 4 later windows too.

## Part B, pickup orders (weeks 30 Nov, 7, 14, 21 Dec)
Forecast for everyone: recent average x team games (no saved forecast exists for free agents in older weeks). Same rules as T2: V weekly all-category value, E expected categories, F the app's "For your matchup" score (9.20.0), G most games, S per-game value (stand-in for season Win%).
A move is allowed only when the add's per-game value is at least the drop's (stand-in for "a swap that costs Win% is left out"). F picks nothing when its best score is 0 or less, as the app does; that counts as no move.
- Primary: F - V. Holds on waivers if below 0 in all four weeks and mean -0.03 or lower. Fails if the mean is above -0.01.
- Secondary: E - V, F - S, V - S, same size and direction marks.
- These are the same calendar weeks as T2, so agreement is NOT new weeks. The standing rule stays: judge F - V when 28 Dec, 4 Jan and 11 Jan are in.
Trials 20,000 a week and league, seeds 7 and 99. Error: leave out a tenth of players at a time.
Repeat for Part B on 22 to 27 Dec with B's real forecast and counts: descriptive.
