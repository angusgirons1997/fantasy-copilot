# T2: does picking for the categories you can still win beat picking on overall value?
Written 29 Dec 2026, before running. Data: `store-2026-12-29.json`.
Already seen (T1): choosing by category beat choosing most games on 30 Nov, 7 Dec, 14 Dec. NOT seen: either rule against overall value, and anything for 21 Dec.

Same made-up matchup as T1: two random 10-man teams, 6 random candidates, one is added. Basketball Monster's weekly rates x its game count for every rule. Players: rostered in either league (both logs merged), so a pickup here is better than a real free agent (that is T4). 9 categories, free throw % now included (attempts are complete since the 22 Dec re-read).

Rules compared:
- V, overall value: his week's production in standard units (each category's spread over the pool, percentages as makes above the pool's rate), summed over 9 categories. The opponent is ignored.
- E, winnable categories: expected categories won against that opponent, using a normal spread per category. The spread comes only from the OTHER weeks' errors (T1 used the same week's, a small leak).
- F, the app's "For your matchup" order (9.20.0): projected categories turned minus given away, then share of gaps closed. Point projections only, no uncertainty.
- G, most games. Random pick = zero.
Score: categories really won.

Weeks: 23 Nov, 30 Nov, 7 Dec, 14 Dec exploratory. 21 Dec is held out: reported, not used to choose anything. No constant is tuned.
Trials 20,000 a week, seeds 7 and 99. Uncertainty: leave out one tenth of the players at a time (jackknife), because trials reuse the same players.

Primary, E - V. Worth confirming: above 0 in all four exploratory weeks, mean +0.03 or more, and above 0 on 21 Dec.
Secondary, F - E and F - V: same marks in size and direction.
Finding: needs the same direction on at least 4 later weeks (from 21 Dec) and the checker.
Not covered: legal lineups, who is dropped, real free agents, teams built to a plan (random teams are more even than real ones, which changes how many categories are in play).
