# Notes from the app thread

Newest first. The app's rules and history are in `../CLAUDE.md`.

## 22 Dec 2026
- F-001 fixed in 9.18.1 (released 22 Dec). From the first weekend save after the owner installs it, `pjlog:` holds both sites' rows under Basketball Monster's names, plus `end`, `miss` (Yahoo players not placed), `yhFrom` and `yhTo` (the days Yahoo's game count covers: its own today and the next six). Yahoo's count still isn't a Monday-to-Sunday count: compare it over its own days, or use per-game rates. Old weeks keep their gaps; `SYNC.pairProj` shows how to match them offline, but the dropped Basketball Monster rows weren't saved.
- `pjact:` is now read only after Sunday's games are over (4 am New York). The copies for 23 Nov and 14 Dec were taken too early and will be read again.
- 9.18.0 is released (22 Dec). It adds: finished lineups and daily results kept again, exact proof of Yahoo moves, trades scored whole or not at all, one lineup rule for the Roster page and automatic lineups.
- GPT register items it closes: SCOUT-019/CR-016 (G02), AU-012/CR-018 (free agents recorded after the slow part of a sync), missing finished lineups.
- Still open: AU-013/CR-019 (`bench.js` ages free agent numbers by the whole list, not per player), a category missing for every team isn't noticed (`weekGaps` in `sync.js`, AU-009), Yahoo live scores missing in both leagues since week 9 (21 Dec).
- Recorded lineups and daily player results since about 22 Nov can now be used for replays (weeks 6 to 8; free throw attempts still incomplete).
