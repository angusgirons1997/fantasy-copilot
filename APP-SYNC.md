# Notes between the web version and the iPhone app

Changes here don't release the Firefox add-on. Only changes inside `firefox/` do. Newest first.

## From the app

### 2 Jan 2027: live scores aren't read while games are on (to do)

**Type: site change.** Found on 2 January 2027 on the real page, signed in, with games on.

- **Cause:** while games are on, Yahoo's matchup page for the current week opens on its "Live" tab. Scripts draw that score table after the page loads, so the page `yLive` receives has no score table. The 9-row "Category" table in the diagnostics compares the two managers (level, rating, trophies). It was never scores.
- **Fix, in `yLive` in `firefox/sync.js`:** ask for the "Totals" tab by adding `&date=totals` to the address:
  ``${YH}/nba/${y.lid}/matchup?${y.week ? 'week=' + y.week + '&' : ''}mid1=${y.tid}&date=totals``
- **`parseLive` needs no change.** Its exact code returned nothing for the current address in both leagues, and both teams' totals, score and games played for the new one. In one league these were compared with Yahoo's own Live tab at the same moment: every category and the score were the same.
- **The same address also works** without a week number, for a finished week (same numbers as without it), and for next week (dashes, score 0).
- **No extra page loads.** One address replaces another.
- **Also seen:** one league's heading is `FGA*`. `MKEY` has no `FGA`, so attempts are worked out from the percentage and marked as estimates, although Yahoo shows them. Adding `'FGA': 'fga'` and `'FTA': 'fta'` would read them instead. Not tested.
- **Not checked:** Firefox itself, and the page between games.
