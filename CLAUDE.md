# Fantasy co-pilot: notes for every coding session

Firefox add-on (Manifest V2, sidebar) for Yahoo head-to-head categories fantasy basketball, built on
Basketball Monster (BBM) projections and Yahoo league pages. The code is in `firefox/`. There is no Chrome
build: don't make one, mention one or add steps for one.

The tool must work for any league, roster, build or punt. Nothing may be specific to the owner's own teams.

## Where every number comes from (rewritten 19 Dec 2026)

Sixth Man has no valuation model of its own. `H2H.board` (expected categories won), the planner's odds, category bands, anchors and "top half is
never droppable" are retired. Where an older section below still describes them, it is history; the latest dated section wins.

- **Pickups and who to drop:** Basketball Monster's Find Free Agents and Analyze Add/Drop: your Win% change in points, over the range picked.
- **Trades:** Trade Monster (Find Trades, Analyze Trade): both teams' Win% change in points.
- **The matchup:** Matchup Monster's chance per category and their sum. Yahoo for the live score and every league fact.
- **Standings and builds:** Analysis Monster.
- **Who starts:** Basketball Monster's Team Lineup Schedule; today, Yahoo's out tags come first. A spot it leaves free goes to the benched player
  with a game and the highest rest-of-season value, healthy before questionable.
- **Suggested drops:** never a player you protect or one on the injured list. Nobody else is off limits.
- **Empty roster spot:** `openSpots` in `season.js`. When one is open, every pickup is a plain add.

A new feature that values a player uses Basketball Monster's own number. A second way of valuing a player is a bug.

**Player names (7.41.0):** one rule in `firefox/names.js` (`NAMES.key`, `same`, `pick`) for every page, the sync and Set lineups.
Same key (accents, dots, Jr/III dropped, known nicknames like Moe → Moritz), else same surname with one first name the start of
the other (Nic/Nicolas, an initial) and never two different teams. Two players who fit equally → no match, never a guess. Never
match on surname alone. Test: `node tools/test/t_names.js`.

Any new feature that values a player must use the board. A second valuation path is a bug: it is what made
pages contradict each other before 7.32.0.

## Owner's rules for advice (apply in code and copy)

- Current roster only, unless trades are explicitly assumed.
- BBM numbers with the snapshot date. Don't present noise-level differences as decisions.
- Category bands: dead (<~15% of teams beaten), swing (~25–75%), locked (>~90%). Waste = value in dead
  categories, or surplus in locked ones.
- Trades are evaluated one at a time. Never recommend specific player-for-player deals: give the profile
  (category strengths, market tier) and the players who fit it.
- Sixth Man can make roster moves on Yahoo (owner, 17 Dec; see "Yahoo replacement" at the end). Never change BBM's punt settings unless asked. Restore BBM page
  settings after postbacks.
- UI: no abbreviations, light and dark themes, plain colour-coded words plus the primitive numbers.

## Lineups (agreed with the owner, 7.37.0: don't re-decide these)

- **Injuries:** Yahoo's tag on the team page decides. `HARD_OUT` (O, OUT, INJ, SUSP, NA, OFS) never starts. The player's games
  are marked `zero` before `E.plan`, whatever Basketball Monster projects. A `DOUBTFUL` player (GTD, DTD, Q, D) starts only into a
  spot no healthy player with a game can fill.
- **One pass per day:** `resolveDay` in `season.js` runs on every open day. It benches:
  - anyone out
  - anyone with no Yahoo game
  - anyone no longer on the Yahoo roster
  - anyone in an IL spot

  It then fills free spots with the best healthy player with a game, using Yahoo's eligibility, and leaves locked players where
  they are. What the Team page shows is exactly what "Set lineups" sends (`plan:` → `weekDays` → `yroster.js` `assign`).
- **The Yahoo side:** `assign` starts only the listed starters. It never fills a gap from the bench list.
- **After a pickup or drop:** leaving a Yahoo add/drop page re-reads the roster (`rosterNow`), as does a roster older than 10
  minutes. Any day read before a roster change is read again. The owner then presses Set: lineups are never pushed without the
  click.
- **Day markers:**
  - pulse while Set runs
  - green once Yahoo has re-read and confirmed that day
  - red if Yahoo refused it

  An out player left in a starting spot doesn't make a day yellow by himself. Set benches him anyway.
- **Test:** `node tools/test/t_lineup.js <export>` covers all of the above, including a simulated Set turning every day green.

## Build page (agreed with the owner, 7.39.0: don't re-decide these)

- Season → Build starts with your build: the category chips are buttons that punt or unpunt straight away (`setPunt`, with
  Undo). Below it, Your categories: "beats X of N teams" (Analysis Monster, today) and your rank on its team values, no bands.
- **Compare punts** (`bestBuilds`, 29 Nov: no "Best available punt" verdict): every build of no punt, any one category or any pair. For each,
  Basketball Monster's Analysis Monster team values summed over the kept categories; your rank against the league on that sum.
  Best = highest rank, then fewer punts, then widest margin. It is not the one measure on purpose: on the roster as it stands,
  punting can only lower expected categories won. Shown at the top ("Use this build") and as the top three under Try a different
  build, next to your own preview.

## League tab standings (7.40.0, agreed with the owner)

`standProj` / `standingsCard` in `season.js`. One table at a time, chosen with tabs at the top of the card (Current, Still to
win, Projected final; `S(lg).stnTab`, 7.40.1). The three tables:
1. **Current standings:** Yahoo's rank, W-L-T and pct (a tie counts as half a win), with the playoff line.
2. **Remaining categories to win:** Basketball Monster's Analysis Monster rest-of-season win rate × categories a week × weeks left,
   with the per-opponent "you W-L-T". The maths is in the header.
3. **Projected final standings:** Yahoo W + expected wins; L + the rest of the categories left; ties unchanged, none projected; pct
   as Yahoo works it; playoff line at Yahoo's playoff team count; your gap to the line in categories.

Categories a week come from Yahoo's settings (`ysetp.cats`). Weeks left = (first playoff week − 1) − the weeks already in Yahoo's
standings, counted as (W + L + T) ÷ categories, so a finished week is never counted twice. No model of our own and no adjustments:
the rate is Analysis Monster's as given. Checked by hand against the 16 Nov Mad dogs numbers.

## Trades from Trade Monster (7.50.0, every trade feature since 7.51.0)

Every trade number is Basketball Monster's: both teams' Win% change in Trade Monster, shown as category matchups won out of 99 a
week (Win% x 99). The co-pilot has no trade maths of its own (`trade.js` and `H2H.side`'s "for them" were removed in 7.51.0).
- **Find Trades** (`bbmTrades` in `sync.js`, daily with the full sync, `bbmtm:<lid>`): each of your players' one-for-ones.
  `tmDeals` in `season.js` applies the bar (`bar99`, +3), the acceptance checks (`themMin` −1, `yahooFair`: see 8.8.0) and indexes the
  deals by your player (`by`) and by theirs (`tgt`). Best trades, the Trade block, Finder, the Roster trade lines and its sell
  labels (a sell = a realistic swap that clears the bar) all read it.
- **Analyze Trade** (`bbmAnalyze` in `sync.js`, asked live via `M.ana` in `ctxBlock`): the deal ticked on Yahoo's trade or offer
  page, with Basketball Monster's category "Gains" row. `tmVerdict` in `context.js` shows it. The companion (`companion`) lists
  both rosters with Find Trades' one-for-one for each player. The phone page can't ask Trade Monster and says so.
- The co-pilot only adds detail: what the other team needs, Yahoo ranks, injuries, the season so far, Josh's notes, and the
  "most of the gain is in one category" note (over 70% of Basketball Monster's positive category gain).

## Pickups from Find Free Agents (7.52.0)

- **Find Free Agents** (`bbmFAs` in `sync.js`, every 2.5 hours and after any league add/drop, `bbmfa:<lid>`): each of your players set to Drop, its top 20 free agents
  with your Win% change. `bbmBoard` in `season.js` rebuilds the board's `list` from it (best drop per free agent, the old drop rules
  kept: never an injured-list spot or a keep; since 29 Nov recent adds can be drops, tagged "Recent add", and there is no top-half rule) and `B.you(add, drop)` gives any listed pair, x 99.
  The bar is `pick99` (Settings → Advice: +3 / +2 / +1 of 99). Pickups, the Week brief, Lineup step 1 and the drop label all read it.
- **Wait until Monday**: the drop has more games left this week than the add in Matchup Monster's grid (`mmWeek`, `gamesLeft`).
- **This week** (`weekHoles`, 29 Nov): Matchup Monster's chance in every category you play for, lowest first, and its free agents in
  its own order with games left and their category values where you trail (under 50%). No cut-off or score of ours; never reorders the list.
- **Analyze Add/Drop** (`bbmAnalyzeAdd`, live via `M.anaAdd`): the Yahoo add card's swap. Empty roster spot: the list shows each
  free agent with his best drop ("≥"); the Yahoo card asks for the plain add.
- Not yet on Basketball Monster (the Lineup phase): the week planner's streams and `b.swap` for pairs it didn't list.

## Matchup from Matchup Monster (7.53.0)

- **The hero, the live card and the next-week card** read `bbmView(m, p)` in `season.js`: Matchup Monster's Win Probability per
  category (`bbmWin`) and its totals, as given. Expected categories = their sum, against "you need N"; Ahead /
  Even / Behind compares that sum with half the categories (`evenLean`). No chance for the whole week (retired 29 Nov: BBM gives none); the planner's "their lineup" switch is gone from the hero.
- **Your planned lineup is ticked** before the read: `tickPlan` in `sync.js` sets your game ticks to `plan:<league>` (under 12 hours
  old) and processes again (`m.planned`). Started = ticked, benched = not; played days and players the plan doesn't list keep
  Yahoo's imported ticks. The opponent is as imported from Yahoo. Next week is as set on Yahoo.
- **Live:** Yahoo's score and totals so far are the facts; the chances and the totals at the finish are Matchup Monster's.
- No Matchup Monster week (a failed read or a synthetic week): the card says so instead of showing numbers.
- Still the old measure, on purpose: the forecast logs (`h2hfc`, `lgfc`) that feed the forecast check.

**Basketball Monster first (7.50.0, owner's founding rule):** advice starts from BBM's own outputs. The add-on's existing logic sifts and adds detail to them, but never replaces them with its own numbers. Nothing existing is removed. Trades: sync.js `bbmTrades` runs Trade Monster's "Find Trades" (button FINDTRADES, DD2 blank = whole league) for each of your players once a day, stored as `bbmtm:<lid>`. `tmDeals` in season.js turns Team1+/Team2+ (Win% points) into category matchups out of 99 (× 0.99). A swap is shown when you gain at least `bar99` (default +3). It's realistic when they lose at most `themMin` (default −1) and Yahoo's ranks look fair to them (`yahooFair`, 8.8.0; was a 15-place gap). Otherwise it goes under "Good for you, unlikely to be accepted", with the reason. All three are per-league settings. Best trades shows the profile you're selling, then the teams he fits (their needs from teamNeeds) and their players. The co-pilot's own category breakdown only adds the ">70% in one category" note. Do next names your player only. Next phases: Pickups from Matchup Monster's "Free Agents to Consider" and BBM weekly projections (fill the week's category holes), then Matchup, then Lineup.

**Sixth Man brand (7.54.0, locked by the owner):** the add-on is called Sixth Man (the gecko id stays the same, or updates break).
- Colours: court navy #0E1A2B, ball orange #F26B1D, orange for text on cream #C24E0C, hardwood cream #F5F1EA. Light theme = cream,
  dark = navy, never white or black (`theme.css` `:root` and its dark block; `--brand-*` tokens).
- Type: Poppins for text, Barlow Condensed 800 for the wordmark and the hero number (`--wordmark`), Graduate for the 6. All three are
  bundled in `firefox/fonts` (open font licence), never loaded from the web.
- Icon: an orange ball, both curved seams, the Graduate 6 between them, on a rounded navy square; 16 and 32 px drop the seams.
  Drawn by `tools/icons.html` (needs the repo served over http). The phone's home-screen icon is a full navy square (iOS rounds it).
- Landing page: `home.html` replaced the Draft / In season menu. The full animation plays on the very first open (`landingSeen`), a
  quicker one after, none with reduced motion. "Check this week" opens the season panel; Draft is a small link under it.
- Phone: opens on the landing page, navy `theme-color` for Safari's home-screen app.
- The repo folder is `sixth-man` (renamed from `fantasy-copilot` on 22 Nov 2026); the GitHub repo and release names are unchanged.

**Phone page (7.47.0, owner has an iPhone):** `tools/phone/server.js` serves the add-on's own panel read-only on this PC (127.0.0.1:8770), using `tools/phone/shim.js` in place of Firefox's browser API. The background (bg.js `toPhone`) posts its storage there every 5 minutes, leaving out sign-in keys, and only posts from moz-extension origins are accepted. The copy is kept in %LOCALAPPDATA%\fantasy-copilot\phone-store.json, outside the repo. The phone reaches it through Tailscale (`tailscale serve --bg 8770`), never a public address. It starts at login from Startup\fantasy-copilot-phone.vbs. It also reopens Firefox minimised if it isn't running on two checks 2.5 minutes apart; an empty "no-firefox" file in that folder pauses this. The PC must be awake with Firefox open. On the phone it is view-only, and Sync re-reads the PC's newest copy. Test: t_phone.

**Navigation (7.46.0, agreed with the owner):** one bottom tab per decision: Matchup (key `week`: Do next across roster, lineup and
trades, then the full weekly estimate; never hide the estimate), Lineup (`team`), Pickups (`players`: free agents and waivers), Trades
(`trades`: Best trades, Roster, Trade block, Finder, and the Yahoo trade-page card; Roster moved here from Season in 7.49.0 because the
owner puts players on the block from it), Season (`season`: standings, League so far, then Build, How it works). Old stored `strategy`/`league` map to the new keys (`OLDTAB`). `strategyCard` takes `page`; `data-gostab="page:sub"`
links across pages. Best trades has no waiver section (that is Pickups).

**UI polish and NumberFlow (7.45.0):** no UI frameworks: the add-on stays plain JavaScript (React libraries would need a
bundler and AMO source submission). The v13 block at the end of `theme.css` is the polish pass. `firefox/vendor/number-flow/`
is NumberFlow 0.6.2, readable and unchanged apart from what its README lists; keep library files `.js`, never `.mjs`. `roll()` in
`season.js` rolls `.hero-pct` and `.tcs-n b` when a sync changes them, then restores the plain text; without the library they pulse as before.

## Reliability (7.42.0)

- **Reading Yahoo and Basketball Monster pages:** match what a thing is (a player link goes to `/players/<id>`), never what it
  isn't (class names change). Yahoo markup is tested against `tools/test/fixtures` (`t_yahoo.js`).
- **Last good copy:** a read that comes back implausible never overwrites a good one (league rosters: `okScan` in `sync.js`).
- **Loud failures:** `selfTest` runs after every full sync. Failed checks show in the panel's status line, and a newly failing
  check sends one Firefox notification.
- **Release gate:** `node tools/test/all.js` runs in the release workflow before signing.

## Security

- Never type passwords. The BBM password is only in the add-on's local storage (obfuscated) and is only
  sent to basketballmonster.com.
- AMO signing secrets live in GitHub secrets and are entered by the owner. Never handle them.

## Release checklist

1. Lint:
   - `eslint --no-eslintrc -c <config>` with no-undef and no-unused-vars on the changed files.
   - boot.js, content.js, panel.js and yroster.js have known content-script globals.
2. Render every tab with test stores (normal, injured-list, injured, recent-add variants) and check the items below.
   `node tools/test/t_render.js <copilot-test-data.json>` does the render and the step 3 consistency check offline, in jsdom.
   Settings → Diagnostics → Download test data gives the export: everything except sign-ins. Contrast still needs Firefox.
   - no page errors
   - contrast and size audit in light and dark
3. Consistency check: Players #1 and its drop must equal:
   - the Week brief
   - the Team step 1
   - the Best moves waiver #1

   The drop must read "A free agent does more". Every sell must be in Best moves. Finder shows rostered
   players only.
4. Bump `firefox/manifest.json` version, commit, push to `main`. GitHub Actions signs the add-on with
   Mozilla and publishes the release.
5. Wait for the run to finish, check the .xpi URL returns 200, then give the owner the direct link:
   `https://github.com/angusgirons1997/fantasy-copilot/releases/download/vX.Y.Z/fantasy-copilot-X.Y.Z.xpi`

## Forecast check (calibration)

- **Data:**
  - Each week the panel logs a pre-week forecast for every league matchup (`lgfc:<lid>:<start>`, via the
    `next` view).
  - Sync stores every team's final weekly totals (`lgweek:<lid>:<week>`).
- **In-app fit:** `CTX.calibrate` fits the spread multiplier `ctx.sdMul` from those pairs, eased in until
  200 results. It applies to every probability, including the one measure. Settings → Forecast check shows
  the Brier score and the calibration bins.
- **Offline (retired 29 Nov, tool deleted):** `node tools/backtest.js copilot-forecast-data.json` (Settings → Diagnostics → Download
  forecast data) gives:
  - out-of-sample scores
  - a league-wide retro (current rosters × actual games, so it is optimistic about width)
  - per-category fits and actual ÷ projected means
- The pickup and trade bars are in units of the one measure. If the spread moves a lot, check the bars
  against the owner's stated trade bar.
- **Spread per category:** `SCALE` in `h2h.js`, measured on the 2025-26 season (`tools/spread-study.js`, deleted 29 Nov). This
  replaced a single 2.5.
- **The field:** `lgfc` also stores each team's projected totals. `CTX.uplift` compares them with actual totals
  (streaming and lineups). It is shown in Settings only, not used in advice, until about four weeks of data.
- **Projection scorecard:** from Saturday before each Monday, sync saves BBM `next` per-game projections and
  Yahoo "Next 7 Days" projections for rostered players (`pjlog:<lid>:<monday>`). After the Sunday, BBM player
  rankings for that date range give the actuals (`pjact:<monday>`, restoring the owner's page settings).
  `CTX.projScore` compares BBM, Yahoo and their average. Owner's rule (2026-11-24): BBM stays the
  projection base all season. The comparison is tracked only; it never switches the base by itself. A pattern in the
  disparity may be built into the logic later, ONLY when the owner agrees to it.
- **Advice backtest:** the forecast check tests probabilities, not whether the advice wins. Once a day, when the season
  panel renders, `logAdvice` in `season.js` keeps `advlog:<lid>`. It's a raw record only and never feeds advice. It holds:
  - the board's pick with its predicted gain, and the top 10
  - Basketball Monster's top free agent and Yahoo's most added, each with its best drop
  - your roster
- **The scorecard everything answers to (7.43.0):** the scoring lives in `firefox/advice.js` (`ADVICE.score`), shared by the panel
  (League tab, "Does the advice win?" under Forecast check) and the offline tool. A feature or model change should show it moves
  this number.
- **Scoring the advice offline:** `node tools/advice-backtest.js copilot-forecast-data.json [--weeks 4]` scores each weekly
  decision on the following weeks' actual player totals (`pjact`) and actual league totals (`lgweek`), in the board's unit,
  against holding and both alternatives. It reports:
  - realized vs predicted gain
  - how well the board's order holds up
- **Tests:** browser-free tests are in `tools/test`. Panel render tests run against the add-on loaded in
  Firefox (`web-ext run`). Never commit store exports: they hold the owner's league data.

## 8.0.1 fixes
- Opening a page never starts a sync; the background (bg.js alarms) keeps the store current and the page shows the last copy at once.
- Status dots (`.dot`, `.fd`, `.ndot`, `.ldot`, `.dchip::after`, landing ticks) are drawn as little basketballs (`--ball` mask in theme.css), same colours.
- Season → Build sits in a fold (`details.bfold`, data-k `buildfold`), closed by default.
- iPhone home-screen app: the page starts below the status bar (`env(safe-area-inset-top)`), with a page-coloured strip behind the clock.
- The in-app punt is app-wide inside Sixth Man but never changes BBM's own punt settings (BBM's value ranks follow BBM's settings).

## 8.0.2
- Landing: one connection bar (green "Live" when the newest sync is under 40 min old and every league's last sync worked; amber otherwise), then a whistle and crowd cheer made with Web Audio in home.js (no sound files). Browsers block sound before a tap, so then it plays on the first tap.
- Sync button is in the top bar (`#syncNow` in season.html): arrows only, spinning while a sync runs, a green tick for 1.6 s when one finishes (`syncTick`).
- Matchup page order: live / chances first, then "Today: do next", then next week.
- Light syncs every 15 min in the background; the page asks for one at once if a league has no Find Free Agents list yet.
- Ball glyphs: 24-unit mask with three seams, 12–14 px.

## 8.0.3
- Landing sounds live in `sound.js` (Web Audio, no files): court lines drawing = shoe squeaks, the ball's drop = two bounces (at 55% and 85% of the `drop` keyframes), bar full = a short whistle, Let's play = swish then crowd cheer (the page waits 1.7 s so it's heard). Each fires from the animation's own `animationstart`, so it stays in time at either speed. `SND.at` plays nothing until sound is allowed (most phones need a tap first) and never queues stale sounds.
- The Matchup Monster health check allows few free agents in the last two days of a week (only players with games left are listed then).
- 8.0.4: the Let's play cheer is a recording, `firefox/sounds/cheer.mp3` ("Short crowd cheer" by Driken5482 on Pixabay, Pixabay Content License: free in apps, no credit needed), decoded once on open and faded out at 1.65 s. The whistle is about 0.4 s. The phone server serves .mp3.

## 8.0.5 lineup truth
- Each day's Yahoo lineup (`ylu:<lid>`) is re-read by the background sync: today every sync, other days left this week every 2 hours or after a roster change. Before this, day copies were only read while the panel was open and could be a week old.
- `actualFor` overlays the newest roster read (`yr:`) on an older day copy: injury tags and injured-list spots come from the newest read, and players no longer on the roster drop out.
- `resolveDay`: a player Yahoo shows healthy, off the injured list and with a game that day is never kept out by Basketball Monster's zero / IL flag (`yPlays`). Yahoo out tags still bench a player.
- Landing sounds are all recordings (`firefox/sounds/`): squeak and swish are files the owner supplied, whistle and bounce are Pixabay (Pixabay Content License). Start offsets were measured once and live in `sound.js`. No crowd cheer; Let's play is the swish only.

## 8.0.6 (released as 8.0.7: Mozilla kept a half-finished 8.0.6 upload after a network error)
- Landing: where the page can't play sound yet (iPhone Safari always; Firefox if it blocks), the intro holds paused behind "Tap to tip off" (`body.wait` / `body.tap`, `#tip` in home.html); the tap turns sound on and starts the intro, so squeak, bounce and whistle play. Where sound is already allowed, or with reduced motion, it starts at once as before.
- `SND.at` after a tap (`armed`) waits for Safari's `resume()` instead of dropping the sound.
- Reverted on 23 Nov 2026 at the owner's request (home.html, home.js, sound.js back to 8.0.5): the sounds all played at once. Don't bring the tap gate back.

## Trade block (8.1.0; "Players who fit" and "Looking for" replaced in 8.7.0, see below)
- Trades → Trade block matches profiles, not Trade Monster's lists (those gave stars for a regular player). For each player on the block:
  what he offers (his category values +0.5 and up), what you're looking for (your swing categories from Analysis Monster team values,
  `M.needs(M.L.me)`), the teams that need what he brings (`teamNeedsAll`), and the players who fit (`blockFits`): other teams' players
  5 places above to 20 below his Basketball Monster rank who are +0.5 or more in a category you need. Best trades still reads Trade Monster.

## 8.2.0 (owner's asks)
- Best trades is gone (Trades = Roster, Trade block, Finder). Each Trade block card ends with that player's Trade Monster swaps as Best trades
  showed them (`tmBlock`: teams with a realistic deal, up to three deals each, then "Good for you, unlikely to be accepted"). Do next's
  trade line puts the player on the block and opens it (`data-blockadd`).
- Roster: "Put on the trade block" sits on every player row; the read groups are dropdowns (`details.rgrp`), closed when the page opens.
- Sync button: arrows round a basketball; orange and spinning while syncing, red when the last sync failed (`sync:<lid>.err`), green otherwise.
- Settings: the header is sticky edge to edge and covers the status-bar area; every group is a card closed to its heading (`fold`, `details.sfold`).

## 8.3.0 (owner's trade strategy: anchors and surplus)
- Owner's rule: surplus is the lead in a category, not the player. Selling is for over-indexed output; never sell the player who holds a
  won or contested category up.
- Bands: lost is beating under 25% of teams (0–2 of 11; was 15%). Swing 25–75%, safe 75–90%, locked above (`STRAT.TH0`, engine default).
- Remove-him test (`anchorDrops(lg, M, give, get)` in season.js): today's Analysis Monster totals (`bbmstand.tot`); his BBM rest-of-season
  output (`ros.st × g`) out, what comes back in (a trade's players, or BBM's best free agent by rest-of-season value when nothing does),
  scaled in proportion to the roster's raw output. Teams beaten are re-counted. A category dropping a band (won→contested,
  contested→lost) is an anchor drop; locked→safe isn't.
  Plain removal with nothing coming back made every player an anchor, which is why the free agent fills the spot.
- A sell read (holds/wasted) that's an anchor becomes "Anchor" (green). Other players with drops carry an Anchor tag and an "Anchor:
  without him …" line. Each Trade block swap and Yahoo's trade page warn: "after this swap/trade <cat> drops from won to contested
  (you'd beat 7 teams, not 10)". Do next's trade line skips anchors. Test: t_anchor (made-up league).

## 8.0.8 (design pass: Impeccable, Web Design Guidelines, Webapp Testing)
- Late-scratch alerts (`newsCheck` in sync.js) come from today's Yahoo lineup (`yr:` with `date` = today, under 3 h old), never a saved `plan:` (it can be days old). The swap is a bench player who is healthy, off the injured list, has a game, isn't locked and is eligible for the out starter's spot; otherwise "Nobody on your bench can take his spot". Test: t_alert.
- "Today: do next" shows a lineup alert only on its own day.
- Lineup day badges sit on the chip's corner (`.dchip::after` top/right −5px) so they no longer cover the day name; `color-scheme: light dark` on `:root`.
- Left for the owner: the sync button (30×32) and Build punt chips (26 px tall) are under the 44 px touch size.

## 8.4.0 (multi-player trades back, on Trade Monster)

Built after two devil's-advocate reviews with the owner (24 Nov; the logic-review skill). Goal: no good deal hidden, no absurd one shown.

- Every number shown is Trade Monster's Analyze Trade. The add-on only picks which deals to ask about (`sync.js`):
  - `worthOf`: a player's worth is Basketball Monster's value (lv, no punt) above the league's last starter (teams x starting
    spots), times his share of games left. `lineup(roster)` judges a deal on that team's best lineup (top starting-spots players),
    so newcomers who wouldn't start add nothing and two newcomers push out two starters.
  - `fair`: the other team's lineup must get back at least the owner's setting (default 80%, Settings) of what it loses. Deals
    where the owner gives more are not cut here: Trade Monster's score shows if that costs him.
  - `multiCands`: estimates (only for choosing) from Find Free Agents (cost of losing each of your players) and Find Trades'
    one-for-ones (what each of theirs adds). Per team: the 5 best deals of any shape (no two bringing back the same players)
    and 2 "upgrades" for their players worth more than any of yours (Trade Monster never pairs those).
  - `bbmMulti`: one Analyze Trade page per team (both rosters read from it), each deal asked from it, the page reopened once if a
    second ask fails. Uneven deals: give more and the best free agent is added; get more and your least valuable player is
    dropped; they drop their least valuable when they get more. The first time an add or drop is used it's asked again
    without it: the same Win% means Trade Monster ignored it, so it's switched off and the Finder says the spot isn't counted.
    Scores are kept up to 3 days while both rosters are unchanged, so each day's asks go to new deals.
- Finder: deals over the trade bar. Realistic also hides deals where they lose more than the limit, or where the same lineup
  test on Yahoo ranks (what the other manager sees) fails; Any shows those with the note "Yahoo's ranks make this look uneven". A failed day says "Couldn't score deals" rather than "none".
- Not verified live before release (Basketball Monster not signed in on the in-app browser): whether one page takes several
  asks, and whether Analyze Trade counts a free-agent add or a drop. The code checks both at run time.
- Yahoo trade page numbers: green above 0, red below, grey 0, nothing when Trade Monster has no one-for-one.

## 8.5.0 (roster limits, drops, pickups; owner's logic review 24 Nov)

- `rosterCheck(y)` (`season.js`) is the one count for the injured-list card, Pickups, Do next and the planner. Spots outside the
  injured list: league settings (starting spots + bench). Injured-list spots: Yahoo's counter on the team page (`y.il.max`), which
  wins over the weekly settings, so a league change shows at once. Who may go on the IL: Yahoo's own mark (IL in his position
  choices on the team page). A player already on the IL who has no injury status Yahoo allows there must come off it.
- Card: healthy players off the IL, injured players into open IL spots (only as many as the roster needs), then drops, named.
  It never guesses who Yahoo means; when Yahoo's warning doesn't match the counts it says so.
- Drops (`dropOrder`): every player, injured or not, cheapest to lose first on Find Free Agents (the same numbers as Pickups).
  Never a protected player, a recent add or a top-half player (top half now on value over the rest of the season, games left
  counted). An IL player is a drop only when an injured player of yours can then take his spot.
- Pickups: over the limit, no add advice ("Fix your roster first"); an open spot that needs an injured player moved to the IL
  says so ("after moving X to the injured list").
- Launch intro: the full sequence plays every time (the quick repeat version is gone). Trades and Season sub-tabs: equal widths.
## 8.6.0 (one verdict per player, Who to drop; owner's logic review 25 Nov)
- Owner's process rule: one yardstick. A player's worth to you is Basketball Monster's Win% change when he's replaced by his best
  realistic option (Find Free Agents for a free agent, Trade Monster for a trade). Labels explain that number; they are never a
  second verdict. No add-on value model decides a label. Before building new advice logic: logic-review on the design, then the
  contradiction checks in `t_render` on both leagues' real data (local only: store exports never go to GitHub).
- Roster labels (`readsFor`): `best` = his best free agent in Find Free Agents, from the free agents Pickups offers (`B.pool`: not
  your recent drops or players taken). "A free agent does more" (costs) = best clears the pickup bar, he isn't held (IL, keep,
  recent add, top half) and no realistic trade does more. A sell = Trade Monster's realistic swap over the trade bar, worth at
  least the free agent. Everything else is "Keep", ordered by what his best free agent would cost you. "Fits your build", "Small
  impact" (the add-on's own value, bottom third) and "Doesn't help you" (never assigned) are gone. Every player shows
  "Free agent X in his place: +N of 99 (your pickup bar +B)".
- Anchor: measured against his own best free agent (was BBM's top free agent overall), never on a drop candidate, shown as a
  reason line (no separate chip on a keep). A sell that's an anchor still becomes the "Anchor" group. The Matchup page's trade
  line now runs the anchor test with the player coming back.
- Try a build: the "of your top six fit" count is gone (it was the add-on's own model; BBM has no Find Free Agents for a build you
  haven't picked). Category counts and team rank stay.
- Who to drop (`dropOrder`, `dropCard`, Pickups, above the free agents): every player of yours, least missed first. Each is
  measured against the same free agents (those Find Free Agents tested against every one of your players), averaged, so the
  free agent cancels out: a dropped player usually isn't replaced. Held players are listed with the reason, never chosen for you.
  Without a shared free agent: BBM's rest-of-season value. Over Yahoo's limit the Lineup page's card shows first (same function).
- Over-the-limit card: the headline names the cause ("X (Questionable) can't stay on the injured list and your 14 other spots
  are full"), not a count that looks fine; "Drop only: an add-and-drop leaves you just as over". No free agent row claims an
  empty spot while over.
- Pickups: the "categories in play" block is one line; each row shows "This week: N games · fills …"; the explanation shows
  once above the list; Matchup Monster's week-only picks that aren't in the season list are rows marked "This week only";
  a pickup exactly at the bar is tagged "At your bar".
- Tests: t_ilback2 (Questionable on the IL), t_render (no drop candidate with an anchor line, every drop candidate clears the
  bar, the card's drop = Who to drop's least-missed free choice, no empty-spot row while over).
- Fixes after 8.6.0 (owner, 25 Nov; ship with the next feature release): Trades sub-tab labels centred on their buttons; the
  league tabs are only redrawn when they change, and the panel ignores its own unchanged settings saves (that redraw loop made
  the header flicker after a tab tap); `scrollbar-gutter: stable`. Trade block button: full width under the player's name, blue
  off, orange on, a pop when it changes. The label key is a grid of pills.

## 8.7.0 Trade block (owner's logic review, 25 Nov)
- One verdict line per card (`blockVerdict`): his best realistic deal (Find Trades one-for-one or a multi-player deal), else the best
  "Worth asking" swap, else "No deal that helps you" with his best free agent ("A free agent does more" only when his roster label says so).
  "Trade Monster hasn't read him yet" when he has no Find Trades list: never "no swap adds".
- Looking for = the header's swing categories (the saved bands, `V.grp.swing`, with the date set). Other teams' needs still use team values.
- Players who fit (`blockFits`): from his own Find Trades list (`tmDeals` `by[id].all`), strong (+0.5) in a swing category, you ≥ 0 and
  them ≥ your limit (8.1.0's star-for-a-regular case), best for you first, both numbers shown. The made-up rank window is gone.
- Worth asking: replaced in 8.8.0 (below).
- Multi-player deals with him: `multiDeals` (shared with the Finder, same filters); realistic in the open, unlikely folded.
- Find Trades is read for every player of yours (the cap of 16 in `bbmTrades` is gone: 2 to 8 more page loads a day per league).
- Test: t_render puts every player on the block on the real store (one verdict each, one swing set, fits cost neither side, unread
  players never get "no swap adds").

## 8.8.0 trade model: Yahoo's view (owner, 25 Nov: Yahoo's rank is often all other managers look at)
Built after a devil's-advocate pass on real data (Suggs: Basketball Monster 79, Yahoo 105; the 8.7.0 block offered Giannis for him).
- One-for-one Yahoo check (`yahooFair` in season.js, the same in context.js for Yahoo's trade page): your player's Yahoo rank x the
  fairness setting (`fairMin`, 80%) must be no worse than theirs, or the two within one draft round (as many places as teams). It's
  directional (105 for 200 is a win in their eyes, so it passes) and relative (105 for 93 is close; 105 for 5 isn't). No Yahoo rank: not judged.
  Rejected designs: the 15-place gap (both directions, same size at rank 5 and 200); Basketball Monster's lineup worth at the Yahoo rank
  (72 of 78 Mad dogs swaps failed: worth is ~0 near replacement); BBM value at the Yahoo rank (negative below ~60, so absurd swaps passed).
  The "Yahoo ranks within" setting is gone; the 80% setting now reads "On Yahoo's ranks they get back at least". Multi-player deals keep
  their lineup test on Yahoo ranks with the same share.
- Trade block: Players who fit need you > 0, them within your limit and Yahoo fair. Worth asking = Yahoo fair but Basketball Monster says
  they lose more than your limit (often all they'll look at). Unfair on Yahoo = folded as unlikely.
- Trade chip note (`chipNote`): Yahoo rank vs Basketball Monster rank, past the fairness share and more than a draft round apart: "weak"
  (Yahoo ranks him lower: others value him below what he's worth to you) or "strong" (a good time to sell). Information only, never a verdict.
- Yahoo rank = the team page's Current rank ONLY. Owner's rule (25 Nov): NEVER the Pre-Season rank, not even as a fallback (`parseRanks` fell back to
  it, so Suggs read 105 = Pre-Season; his Current is 223). Current = the column labelled Current, else the rank column beside Pre-Season in
  the Rank group; none = no rank (the Yahoo checks then skip, and the sync status shows "Yahoo Current ranks" failing). Test: t_yahoo.
- Where Current comes from (owner, 25 Nov: essential, must ALWAYS come through): the team page's "Average Stats" view, not the default
  "Stats" view. `yLeague` reads each team page, and when it has no Current rank follows Yahoo's own "Average Stats" link (found by its
  words), else `?stat1=AS&stat2=AS_<season year>` (unverified address). Every Yahoo rank on every page (trades, Yahoo's trade page,
  pickups) comes from this one read (`lgscan.teams[].ranks`).
- `lgscan.rk = 'current'` marks a copy read this way; the panel (`context.js` yrank) ignores ranks without it. Until Current ranks arrive
  the roster read runs on any sync, at most hourly (`rkTry`), not just the 6-hourly full sync. `selfTest` fails "Yahoo Current ranks"
  (status line + one Firefox notification) when fewer than 50 players have one.


## Codex review work (integrated 28 Nov 2026, owner's HANDOFF.md)
- **Governing rule (tightens "Basketball Monster first"):** Sixth Man retrieves, preserves, compares and explains Basketball Monster's
  analysis and Yahoo's league facts; the owner decides. No competing model, even on BBM inputs: no own projections, valuations, category
  weights, matchup odds, strategic rankings, inferred punts or recommendations standing in for BBM. Allowed: factual transformations
  (differences between comparable native results, summing category win chances into expected categories, game counts, legal roster
  placement), sorting by native numbers, explicit owner filters. Every number keeps its source, scenario, settings, period and freshness.
  No native answer: show the evidence and its limits, not a verdict.
- **What landed** (7 commits after 8.8.0, applied unchanged from the isolated Codex package; restore point tag `pre-codex-8.8.0`):
  Saved results on Trades and Pickups (every saved row, including below-minimum, negative and old, without the matchup or standings
  inputs; test `t_native_results.js <export>`); per-result retrieval times, coverage and input evidence; owner-triggered recheck of one
  exact result; Daily Brief shows Yahoo roster changes and newly seen BBM news since the last visit (unranked); the Finder's "All scored"
  is now "Above minimum"; the combined weekly chance is labelled a Sixth Man estimate; lineup submission safeguards; exact no-drop
  analysis for an open spot; pickup timing and restrictions; the suspect BBM games field guarded for historical comparisons.
- **Automatic reads Codex added, kept by the owner (28 Nov):** a finished day's Yahoo lineup (`yluFinalTry:`, at most every 6 h per
  league) and that day's BBM player results (`pjday:`, `bbmRange`, at most every 6 h; restores the rankings page settings). Any further
  increase in automated request frequency needs its own owner decision.
- **Next priorities, each needing the owner's approval before behaviour changes:** retire the local combined weekly odds (show
  Matchup Monster's category chances, their sum as expected categories, Yahoo's actual score; overall odds only from a native result for
  the same scenario) after tracing what depends on them; investigate native lineup selection via Matchup Monster's Save Selections with
  Yahoo's saved lineup as the baseline; then review the other local judgments (starter and replacement choice, streaming order, pickup
  timing, multi-player screening, inferred punts, needs/surplus labels, playoff projections). Trade Workshop, Player Radar and further
  backtesting stay deferred. Codex's reports: OneDrive\Documents\ChatGPT\Sixth Man\Codex pickup review.
- **Owner's goal (28 Nov): retire every piece of Sixth Man's own judgment logic**, in phases, each approved before it changes behaviour.
  Inventory: `h2h.js` (own week model: combined odds, pickup board scaffold, `H2H.worth` fallback, `h2hfc` forecast logs), `engine.js`
  `plan` (starter optimiser, streaming, Monte Carlo odds, news-sentiment `noteScore`, `leagueFit` fallback), `anchorDrops`, `STRAT.bands`
  thresholds and `bestBuilds`, `teamNeedsAll`/`M.needs`, `weekHoles` cut-offs, `dropOrder` protections, `yahooFair`, `sync.js` `worthOf`/`multiCands`.
  Step 7 done (29 Nov, not released, owner said "yes, as described"): lineups from Basketball Monster. Its Team Lineup Schedule
  (teamschedule.aspx, Members menu) shades each game it counts active from your positional active spots: beige = start, unshaded = bench,
  pink #ffcccc = out on its injury news. `bbmLineups`/`parseTLS` in sync.js read it (team picked by your Yahoo team name in TEAMDD, put
  back after; next week from Saturday: checked live 29 Nov, the page only moves on the second Next Week postback, so it is pressed
  until next Monday shows, at most twice; a fresh load always opens on this week, so nothing is put back) every 2 hours, after a roster change, as
  `bbmlu:<lid>`. A day whose shaded count doesn't match the page's Active row is unreadable (`bad`). The planner (`engine.js` lineup,
  `opts.bbmLu`) starts exactly its active players; a day it hasn't given (or unreadable) keeps Yahoo's starters (`opts.yStart`).
  Supersedes the 7.37.0 lineup rules: no DOUBTFUL "sits for a healthy player" rule (Basketball Monster decides), `resolveDay` never
  fills a free spot (the page says "N spots free: Sixth Man doesn't fill them, your call"), `valOf` and "Value X · lowest starter Y" gone.
  Kept: Yahoo's HARD_OUT tags, injured-list spots, no game, not on the roster and locked players; the page says "X is out on Yahoo;
  Basketball Monster had him active". Bench chips: "Basketball Monster: bench" / "has him out" / "Not on Basketball Monster's lineup".
  Matchup Monster has no lineup chooser (Save/Load/Import Provider Selections only). Checked live 29 Nov on both leagues (in the browser pane, same steps
  as the sync): your team picked by name, 14 days read (this and next week), every day matching the Active row, Basketball Monster's
  active spots equal to Yahoo's in both leagues, the site league left on Mad dogs. Not yet seen: the Firefox background sync doing it (8.8.0). Tests: t_bbm (parser),
  t_decisions (planner), t_lineup (Basketball Monster source, benched-with-free-spot, unreadable day).
  Step 6 done (29 Nov, not released): leftover scaffolding. `H2H.board` is gone: `boardFor` is your roster (with keeps) and
  Find Free Agents' lists only. A drop you choose is found on your roster. The advice log's "projected-value pick" is Basketball
  Monster's highest-value free agent with games left (was value x games, which picked a player with 0 games), its drop and gain from
  Find Free Agents, else logged unscored; no `sdMul`. No band snapshot (`strat:` no longer written, `STRAT.bands/weights/snapshot/TH0`
  and the threshold settings code deleted); Build reads your punt and today's Analysis Monster. `h2h.js` keeps only `live` (the live
  card's "now" totals) until step 2. Deleted: tools/backtest.js, tools/test/mkfake.js, tools/spread-study.js. t_lineup tests the
  refused day on the first open day with an unlocked starter (it failed when every starter that day was locked: a test gap).
  Next: live card "Sixth Man's category labels" (85/60/40/15% cut-offs) and next-week "streams" go with the step-2 display fixes.
  Step 5 done (29 Nov, not released, owner picked option A): the overnight multi-player run is retired. On the 28 Nov run it asked
  Analyze Trade about 104 deals (~120 BBM page loads a night) and found 1 realistic deal over the bar; its value-curve screen and
  summed-one-for-one guess did not predict Analyze Trade. Gone: sync.js `worthOf`, `fair`, `multiCands`, `bbmMulti`, `analyzeOpen`,
  `analyzeOn` and the nightly `bbmtm2:` call; season.js `multiDeals`, `multiBlock`, the Finder's Multi-player deals list, the saved
  "Analysed packages" group, multi-player deals in the trade-block verdict. A deal ticked on Yahoo's trade page is still scored live
  (`bbmAnalyze`). `fairMin` now means only the one-for-one Yahoo rank share. Old `bbmtm2:` keys in storage are ignored.
  Step 4 done (29 Nov, not released): the lineup planner. `engine.js` (534 to ~135 lines) keeps roster matching and legal placement
  only: every healthy player with a game starts in a legal Yahoo spot; on a crowded day the order is `opts.valOf` = Basketball Monster
  category values per game summed over the categories you play for (season.js). Gone: own category odds, Monte Carlo, spread
  calibration (`CTX.calibrate`, `trackCal`, `calib:`, `sdMul`), the 0.4% keep-Yahoo rule, ratio protection, streams (`streamOpts`),
  the "This matchup estimate" timing line, opponent-games guesses, `leagueFit`, `h2hfc`/`lgfc` logging, "Your opponents against their
  projections". The pickup is still Find Free Agents' pick; the plan places it on his first day with a game. `p.cats`/`p.Ecats` are
  Matchup Monster's chances; Track record compares Matchup Monster's pre-week expected categories with the result (weeks before
  30 Nov were the old model). Bench rows on a crowded day show "Value X · lowest starter Y". Tests: t_decisions (crowded day, pickup
  day), t_lineup skips locked players (fixes the Franz Wagner mismatch); t_cal deleted. Still to retire: `h2h.js` board scaffold
  values (`B.mine` val, `B.swap`, `B.order`, `H2H.worth`) used by `logAdvice` and forced drops, the `STRAT.bands` snapshot code, and step 5.
  Step 3 done (29 Nov, not released): Yahoo fairness. The one-for-one rank filter (`tradeRankScreen(give, get, share)`, your
  Settings share, default 80%) stays as the owner's own filter but without the one-draft-round exception. Multi-player deals lose
  Sixth Man's Yahoo lineup estimate (`yahooNote` on `worthOf`): realistic = your bar + their loss limit; every player shows his Yahoo
  rank. The trade chip weak/strong verdict is now a plain "Ranks: Yahoo X · Basketball Monster Y" line. Swaps show both Yahoo ranks.
  The overnight multi-player shortlist in sync.js (`multiCands`, `worthOf`, `fairMin`) is untouched until step 5.
  Step 2 done (29 Nov, not released): anchors (`anchorDrops`, Yahoo trade-page warning), bands and the best-punt verdict on screen,
  Surplus/Value-in-lost/Anchor labels (Roster groups are now A free agent does more / Trade Monster has a swap / Keep, with each
  player's three best BBM category values as numbers), other teams' "needs" (`teamNeeds`, `M.needs`, `blockFits`, Yahoo trade-page card),
  the 20–80% in-play cut-off and +0.5 "fills" rule, and the top-half drop protection are gone. Who to drop without a Find Free Agents
  number goes by BBM rank. The bands (`STRAT.bands`, `strat:<lid>` snapshot, `STRAT.weights`) survive only inside the planner
  (streaming, `leagueFit`) until the lineup step. Older sections below about anchors, bands, needs and fit labels are history.
  Test: t_bbm_only (made-up league; replaces t_anchor).
  Step 1 done (29 Nov, not released): the combined week chance is gone (Matchup hero, live and next-week cards, Daily Brief live line);
  the planner's news-keyword scorer (`noteScore`, weight already 0) deleted. Item 2 (`h2h.js` board, forecast check, `h2hfc` logs) moves to
  the lineup step: the planner's streaming uses the board's own values (`BD.mine` val, `BD.swap`), so it can't go first.
  Owner (29 Nov): every step is committed locally and checked offline and on the phone page (it serves this folder); nothing is pushed or
  released until the whole series is done. Codex's reports: OneDrive\Documents\ChatGPT\Sixth Man\Codex pickup review.

## Owner's UI asks (30 Nov, not released)
- The panel always opens on Matchup (`uiTab` is in memory only, never stored).
- Swiping the expected-categories card (`.hero`) left shows next week, right this week (the same switch as the week bar).
- Saved results (`nativeResultsHtml`) are for checking, not for the owner: only in Settings → Diagnostics. "Since your last visit" (`briefChanges`, `briefSeen:`) is gone.
- Pickups: Free agents and Who to drop share one spot, switched by a sub-tab (`pickupTile`, `paTab`); over Yahoo's limit it opens on Who to drop.
- Last Sixth Man judgments gone (owner: "Remove all"): the live card's category labels (85/60/40/15% cut-offs), next week's "stronger in" line and four-game free agents, punted categories in "Best in", and the Yahoo trade page's ±0.5 strong/weak lines (now his three best Basketball Monster category values, punts left out). `h2h.js` only adds up Yahoo's live totals.
- Trade block deal builder (30 Nov): "Expand this deal" on every swap opens a Get / Give sheet (`xpHtml`, Yahoo trade-page `.tcs` look) as tick lists (`.xpl`/`.xpr0`, six per side, then "Show N more"), each row with Basketball Monster's rest-of-season value (`ros.lv`, its own number) on the right; one more player a side; getting more than you give needs your drop. "Ask Trade Monster" runs Analyze Trade on exactly that deal (`anaOn`, `bbmAnalyze` with `drop` = Trade Monster's own Drop setting), shown by `CTX.tmVerdict`.
- Asks from the phone page: the phone queues the deal on the PC's phone server (`POST /ask`, same site only, ids checked, in memory an hour); Firefox's background (bg.js, every 5 s, nothing loaded when the queue is empty) collects it (`GET /asks`, add-on only), asks Trade Monster and posts the answer (`POST /answer`); the phone polls `/ask?id=` for up to 2 minutes. Firefox must be open on the PC. Test: t_phone.
- Phone asks need the phone server to send `access-control-allow-origin` to the add-on: it has no host permission for 127.0.0.1, so without it Firefox took each ask and dropped the reply (fixed 1 Dec on the server only). Checked live 1 Dec: answers in 8 to 12 s, and Trade Monster's Drop setting changes the score (Tatum for Reaves + Cunningham: no drop +2, drop Clingan −6, drop Robinson +3).
- One Trade Monster reading per swap (owner, 1 Dec): every Analyze Trade answer is saved (`tmx:<lid>`, key `give>get[-drop]`, 3 days; `bbmAnalyze` in sync.js, so asks from the PC panel and the phone both count). `tmDeals` (season.js) and `o1` (context.js) use it in place of the Find Trades number when it is newer than that player's Find Trades read; each swap line names the read and its age. Test: t_one_reading.
- Phone page: coming back to it after a minute re-reads the PC's copy (`phone-refresh`); settings changed on the phone (`sset:`, `activeLeague`) are kept in the phone's localStorage and laid over every copy (shim.js). Before this, an iPhone home-screen page kept a days-old copy (it showed Castle for White at an old +5 / 0).
- Full lineups (owner, 1 Dec, 8.9.2): a spot Basketball Monster's starters leave free (one of them out or on the injured list on Yahoo, or none fits the spot) goes to a benched player with a game, healthy before questionable, highest Basketball Monster rest-of-season value (`ros.lv`) first (`resolveDay`, `fill`). Replaces step 7's "Sixth Man doesn't fill it". Found when Basketball Monster had Jalen Duren (Yahoo injured list) active on Wed 2 Dec and the page benched Stephon Castle with a spot empty. Test: t_lineup sections 3 and 4.

## Stitch redesign 2.1.0 "iOS 26 Liquid Glass" (owner, 7 Dec 2026, released as 9.0.1: Mozilla kept 9.0.0 after its approval outran the 15-minute wait, now 45)
Supersedes the 7.54.0 brand colours and type. The owner's rule: the appearance stays exactly as the Stitch upload (the export in
`stitch/` in the main folder); a workaround that looks different gets reverted.
- Type: Inter (bundled `fonts/inter-latin-var.woff2`), Barlow Condensed for the wordmark and LET'S PLAY, Graduate for the 6. Icons:
  Material Symbols Outlined subset (`fonts/material-symbols-outlined-subset.woff2`, `.ms` class with ligatures; add a glyph = regenerate the subset).
- Colours: orange #F26414, glow #FDA73F, cream page, dark #080E18 with obsidian gradients. Glass, lens and tile tokens are in the
  "Liquid Glass" block at the end of `theme.css` (`--glass`, `--lens`, `--tile(-good/-bad)`, `--page`, `--court`).
- Owner rule 6: no source names or ages next to numbers ("From Basketball Monster's …", "read N h ago", "Retrieved …"). Sources are
  assumed current. Failure notices (sync status, health line, Diagnostics) stay. Abbreviations are allowed.
- Header: wordmark badge = Home, league dropdown (`#lgSel`), sync and settings orbs, "Updated N min ago" caption. Floating 5-tab dock.
- Matchup: Do this today (one lead move, then Next), the expected-categories hero with a segment bar and category tiles.
- Trade block: an expanded deal compacts the block card and shows the deal as its own card (`dealCard`, `dealOf`); Trade Monster's
  answer is a tile (`tmVerdict(..., { noSides: true })`).
- Season: sub-tabs Standings / Build / How it works. Standings = the table (tabs Current, Still to win, Projected), then under
  Current "Your punt build" (teams beaten per category, Analysis Monster; punted tiles red, no other colouring: no cut-offs of ours)
  and League so far; under Projected, Your schedule and the playoff tiles (most games highlighted). Build = punt chips, Compare
  punts (top 3, then Show all), Try a different build.
- Settings: sheet under the top bar; League and Advice fold; bar numbers next to the words; the Yahoo override inputs are gone (an
  old override still shows with "Use Yahoo's").
- Yahoo-page cards: fonts and colours only.
- Renders: `capture.js`/`shoot.js` in the session scratchpad compared with Stitch's own screenshots, light and dark, 390 px.

## Owner's review, 7 Dec 2026 (released as 9.1.0)
- **Yahoo ranks:** always the team page's "Average Stats" view (`yLeague` reads it for every team, one extra Yahoo page per team per
  roster read). The default view's Current rank is on season totals, so missed games pulled players down; it is never used. No
  Average Stats rank = no rank. `lgscan.rk = 'avg'` marks these copies; older ones are ignored. Every Yahoo rank shows a BBM rank beside
  it (`M.brank` in context.js: rest-of-season value order with no punt, the same order as the Trades cards; BBM's own Rank column follows
  its site's punts). Free agents have no Yahoo rank (not on team pages).
- **Trade bar as tiers, not a filter** (after a logic review): the realistic swaps that clear the bar are the headline (5, then "Show N
  more"); clean swaps from +1 up to the bar sit in "Small gains, under your bar · within normal noise" (`tmDeals` `small`, `tgtSmall`,
  open when nothing clears the bar); swaps that clear the bar but fail a check (they lose more than your limit, Yahoo rank share) sit in
  "Clear your bar, unlikely to be accepted", never in the headline (the review's example: Giannis for Duncan Robinson, +5 / −10). Nothing
  clears the bar: the block says so, names the best swap found, that Find Trades only pairs players of about equal value, and Analysis
  Monster's win rate. Small gains are display only: Roster labels, Do next and the block verdict still need the bar. Finder: a folded
  "Small gains · under your bar" card. Test: t_render (outside Small gains every block swap clears +3; none costs you).
- **Pickup horizon** (owner's screenshots, 7 Dec: Trade Monster's "Rest of Season" box, unticked, gives a future date range with
  start/end dates): `bbmFAsRange` in sync.js reads Find Free Agents over the next 7, 14 and 21 days (`bbmfaH:<lid>`, each re-read after
  12 hours, one horizon per sync pass, owner OK'd the ~100 extra Basketball Monster loads a day per league). The box is ticked again after
  every read, and `bbmOpen(TM)` ticks it if any read left it off. A page that doesn't keep the dates we set is a failure, never filed under
  a horizon. Pickups has a switch (7 days / 14 days / 21 days / Rest of season, `S(lg).hz`, `faFor`): every page reads that list (Pickups,
  Do this today, Lineup, Who to drop, roster labels); a horizon not read yet falls back to rest of season and says so. Open roster spot
  plain adds are still scored on rest of season. Not yet seen live: the box and date fields are found by their words and values (no saved
  markup); the first live sync's status line shows it. Test: t_horizon (fake Trade Monster).
- **Top half is never a suggested drop** (owner, 7 Dec): top half of every rostered player on Basketball Monster's rest-of-season value,
  no punt (`b.top` in `boardFor`), whatever the horizon, unless the free agent coming in ranks higher on that value. Who to drop lists them
  as "Top half of the league", never chosen for you; the roster's "A free agent does more" follows the same rule. "1 add left" grammar.
- **Header and dock** (item 4): the league picker is a "Select league" button opening a list of the leagues with a tick on the
  active one (`#lgBtn`/`#lgMenu`, `lgopt`; closes on a tap outside or Escape). Under 400 px its label sits on two lines so it never
  covers the sync orb. The dock is bigger (60 px buttons, 13 px labels, 26 px icons) and near-solid (`--panel` 96%).
- **Names never split by a pill** (owner rule): a player's name and its number share the first line; every pill (injury status,
  "One add reserved for injuries", Recent add, You +N · them −N when it can't fit) goes underneath (theme.css block "pills never
  share a line"). Names are never cut with "…", and a name inside a sentence (`.ln b`) stays on one line.
- **Trades, player-first** (item 5): Trades = Your players / Finder. Roster and Trade block are one list (`STAB 'players'`; old
  'roster'/'block' map to it, a block link opens it filtered). Each row: his read chip, injury and analyst tags, "On the block", and
  his best Find Trades swap ("Swap +N": green when it clears your bar, grey for a small gain, none when unread). Tapping a row opens
  his sheet (`details.tpr`): block toggle, ranks, the read lines, the one verdict, Trade Monster's swaps in tiers with Expand this
  deal (the deal builder opens inside the sheet), then Projections. "All / On the block" is a filter (`S(lg).trf`). The Matchup
  line reads "Trade swap for X" and opens X's sheet. No separate "create a trade" page yet.
- **Create a trade** (owner, 7 Dec): Trades = Your players / Create a trade / Finder. Pick any team (the list folds to one line with
  Change team), tick up to three players a side (`CT_MAX`), each list in Basketball Monster's rest-of-season value order, six then
  Show more. Getting one more than you give needs a drop (Trade Monster takes one drop, so two more is refused with a note). Ask
  Trade Monster sends exactly that deal, once, through `anaOn` / `bbmAnalyze` (phone: the PC's queue); the answer is `tmVerdict`.
  Nothing is suggested by Sixth Man. "Create a trade with him" on a player's sheet starts it with him on your side. State `ct` is in
  memory only. The phone server accepts up to three a side (was two). Test: t_create (made-up league, Trade Monster stubbed).

## Desktop dashboard (owner, 8 Dec 2026, released as 9.2.0)
- A new desktop UI, not a stretched phone: the page the owner opens INSTEAD of Yahoo, snapped to half the screen beside it. First
  screen is always Today: the matchup plus a to-do list. Same logic and numbers as the phone; the phone layout (under ~700 px) stays.
- It runs inside the add-on (a toolbar button opening its own window), not a Claude artifact: only Firefox has the Yahoo and
  Basketball Monster sign-ins.
- Actions: one click to Yahoo's own confirm page with the players filled in ("Do it on Yahoo"); Sixth Man still never changes the
  roster itself (Set lineup stays the one exception). Coming back re-reads Yahoo and ticks the task off.
- New automatic Yahoo reads approved: league transactions and trade offers every sync; live scores every few minutes only while
  your players are in a game.
- Design: Stitch from my brief (`stitch/desktop/BRIEF.md`), owner generates in Stitch, then it's built exactly.
- Built (8 Dec): `desk.html` loads the panel's scripts plus `desk.js`; season.js renders as usual and, with `body.desk`, hands the
  computed week to `DESKUI.page(tab, X)` (`window.SIXTH` exposes season.js functions, never copies). Tailwind classes from the Stitch
  export are compiled once into `desk-tw.css` by `node tools/desk/build-css.js` (needs Edge and the internet; rerun after adding
  classes to desk.js). Toolbar button (bg.js) opens it in its own window, left half of the screen. Light/dark button kept in
  localStorage (`desk-theme.js`).
- Pages: Matchup (to-do, tonight, scoreboard, league pulse, news), Lineup (week grid from `luLast` in lineupCard, side panel under it
  below 1280 px), Pickups (Find Free Agents list + detail, Who to drop), Trades (Your players / Build a trade / Finder / Offers), Season
  (standings tabs, league activity, your schedule). Build, How it works and Your players reuse the phone's cards. Player card on any name.
  Photos: Yahoo's own (sports.yahoo.com og image by Yahoo id), initials without one.
- Trade offers (8 Dec): `yOffers` in sync.js, every sync (~9 min): your team page's links to pending trades (found by what they
  are), then each offer page (players, other team, Accept/Reject = sent to you, Cancel/Withdraw = sent by you, expiry) -> `yoffers:<lid>`.
  Not yet seen against a live offer; the status line fails "Yahoo trade offers" when links are found but none read. Offers tab: sides
  from whose roster each player is on, Trade Monster's Analyze Trade once per deal (tmx, 3 days), Respond on Yahoo. A received offer
  is a to-do on Matchup. Test: t_offers.
- Not built yet: live scores every few minutes while your players are in a game.
- Owner's asks, 8 Dec (released as 9.2.0):
  - Matchup slate: arrows step through the days left in the week shown ("Tonight's", "Tomorrow's", then the weekday's slate).
  - Dark mode: a hovered player row is the same faint orange as a picked one (`desk.css`), never a full block of colour; today's
    lineup column too. Light mode keeps Stitch's colours.
  - Player card: Projection / 7 days / 14 days / 21 days / Season. The periods are Basketball Monster's Player Rankings, per game,
    all players (`bbmPast` in sync.js, `bbmpast`, twice a day at most for all leagues, page settings put back), with its Rank. A
    period that doesn't confirm its filter, or has more games than the season for over 5% of players, is dropped. Found on the way:
    the Weekly projections page's "Full season" view (`bx` `season`) is not season results (LeBron 2 games), so `historyPeriods`
    rejects both history views on every read; the card doesn't use them. Not yet seen live: the rankings page's per-game columns.
  - Pickups: Find Free Agents' scored list, then up to 60 rows with the other free agents in Basketball Monster's rest-of-season
    value order, marked "Not scored" (Yahoo's add page asks Trade Monster about the exact swap).
  - Every free agent scored (owner, 8 Dec, OK'd the extra Basketball Monster reads): `bbmFAsMore` in sync.js asks Analyze Add/Drop
    about the next 40 free agents past Find Free Agents' lists (rest-of-season value order, games left), each with the drop Find Free
    Agents most often pairs with its own picks (never an injured-list player or a keep), every 12 hours and after a league add/drop
    (`bbmfaX:<lid>`, about 42 page loads a league). `faMore` in season.js files the answers under that drop in `M.fa` while the roster
    signature (`tx`) matches, so every page reads them as Find Free Agents rows. Rest of season only: the 7/14/21-day horizons still
    show the rest as "not scored yet". Not yet seen live.
  - Pickups games column (owner, 8 Dec, released as 9.3.0): his team's games in the range picked, full health: 7/14/21 days from today to
    the range's end, Rest of season to the end of the regular season (not Basketball Monster's projected games played, which take
    off missed games). Days inside a week Matchup Monster has read come from its grid (`mmTeamDays`, `teamGames` in season.js), so
    NBA Cup knockout games count; other days from the schedule. Found because the shipped schedule has no 8–11 Dec games and NBA's
    file refuses plain downloads (the weekly refresh fails silently), so every 7-day count read 2.
  - Your players: "Free agents better than him" (his Find Free Agents list, the Pickups pool, top 5, Add on Yahoo), first for
    "A free agent does more" players, after the swaps otherwise.
  - Build a trade: player search (combobox, arrows/Enter/Escape); picking a player opens his team with him ticked (yours go on your side).
  - Offers = Yahoo's "Pending Transactions" box on your team page (`pendingTrades`: lines found by "proposed a trade", link "View
    Proposed Trade"); a line still shows when its offer page can't be read. Offers sub-tab counts received offers.
  - Your players and Finder from Stitch (`stitch/desktop/trades`): `yourPlayers`/`playerPanel` and `finder` in desk.js, reading
    `strategyState`, `readsFor`, `tmDeals` (exported in `SIXTH`). Finder tiers = the phone's (BBM rank 1–30, 31–75, 76–130, rest);
    Stitch's "Needs …" partner line is the team's standing instead (needs were retired). "Open in Build a trade" fills the builder.
  - Contrast: every desktop page passes 4.5:1 in both themes; light link #A84208 and green ink #0D6B3C (a shade darker than Stitch),
    the dark deal card #0F2A1F. Test: t_desk.
- League page and Season → Build / How it works (owner's Stitch zip 3, 8 Dec, released as 9.3.0; `stitch/desktop/zip3`):
  - League (`leaguePage`, desk-only tab key `lgpage`, first in the top bar; Matchup stays the opening page): Week N matchups with
    every pair's score (Yahoo matchup pages via `yWeekAll`, stored `lglive:<lid>`: every 30 min from noon to 2 am New York time,
    every 3 h otherwise, one Yahoo page per pair; a finished week from `lgweek:`), week arrows, Yahoo's standings table (GB, waiver
    order, moves as Yahoo shows them; Last = that team's categories won-lost-tied in last week's `lgweek:`), League movement from
    `tx:` with filters. Trades on Yahoo's transactions page are now kept in `tx.trades` (`parseTx`), never among `rows`.
  - Build (`buildPage`): punt chips (data-setp), your rank per category on Analysis Monster team values, Try a different build,
    Compare punts (top 4 plus your active build, Show all). How it works (`howPage`): the phone's words with your bars.
  - Contrast: dark category tiles #0F2A1F / #3A1518, light "Active" in link orange. Test: t_league.

## External logic review (GPT, owner's decisions 8 Dec 2026, released as 9.4.0)
Reply matrix: `handoff/gpt-review-matrix.md`. Supersedes older notes above where they differ.
- **Unit:** Basketball Monster's Win% change in points (owner: "switch to BBM's"), never "of 99". Find Free Agents `d` x 100, Find Trades
  `t1`/`t2` as given, Analyze Trade/Add answers (after - before) x 100 with `u: 'pp'`. Stored unrounded; compared unrounded with the bars;
  rounded to one decimal only on screen (`of99`/`o99`). Bars keep their numbers (+2 pickup, +3 trade, −1 them), now in points, half-point steps.
- **Protect, no top half (F01):** the top-half rule is gone everywhere. You protect players (Who to drop: Protect / Stop protecting,
  `data-protect`, `sset.protect`); a protected player is never a suggested drop, and protection no longer resets each week.
- **Recent drops shown (F21):** your drops in the last 14 days are free agents like any other, tagged "You dropped him <day>" (`B.dropped`).
- **Who to drop (F10):** each player's best tested free agent in his place (Find Free Agents, the range picked), highest first; players
  not read yet after, by Basketball Monster rank. No averages, no `1000 − rank` mixing.
- **Extra free agents (F04):** `bbmFAsMore` asks each of up to 40 free agents against the 3 drops Find Free Agents pairs most often
  (~120 Analyze Add/Drop asks a sweep, 12-hourly and after a league add/drop; owner OK'd). Rows are filed under their own drop, tagged
  `src: 'add'`, used while the rosters match and for a day; they never change the list's read time.
- **Ranges (F02/F03):** a 7/14/21-day range not read yet shows nothing (never rest of season in its place). A short-range pickup and a
  rest-of-season trade aren't compared for a player's label. Open-spot plain adds stay rest of season and say so.
- **Trades (F06/F07):** sorted by your gain, then theirs (no min(you, them)). Positive gains below your bar include flagged ones, with
  the flag ("within normal noise" removed). A missing Yahoo rank says the rank filter wasn't applied. A saved Analyze Trade answer is
  used only in the new unit, under 3 days old and while his team is unchanged (`tmx` `team`).
- **Answer check (F05, live pending):** `echoOk` in sync.js: after Analyze Trade / Add/Drop, the selects we set must still show our
  choice; a page keeping some and not others is refused. A page that resets them all is "unconfirmed" (`echo: null`), not refused, until
  seen live.
- **Labels (F09/F13/F17/F18/F19):** "Not read yet" instead of Keep when nothing is read; Ahead/Even/Behind replaced by "Above / Below half
  (4.5)" with no cut-off; desktop category tiles say they are player values; Finder shows projected games and the team's games, never
  clamped; standings footers say Analysis Monster's league-average pace, not a forecast.
- **Compare punts (F15):** a list in build order (no punt, singles, pairs) unless you press "Sort by your rank"; no recommendation;
  missing values named.
- **Gone:** "Wait until Monday"/timing to-dos (owner: noise); `h2h.js` odds model (live card = Yahoo's totals only).
- **Not changed (owner):** full-lineup fill (F11), the Yahoo rank filter (F07), draft panel (F14: an afterthought, GPT made no
  specific recommendation). Test: `t_review` (made-up league).

## GPT second review (N01–N12, 8 Dec 2026, released as 9.4.0)
Register: `handoff/completion-register.md` (every F and N item: status, functions, test, live status).
- **One validator for saved trade answers:** `CTX.tmxState(x, {listTs, tid, sigs})` (context.js), used by `o1` and `tmDeals`. Used only
  when in Win% points, under 3 days, newer than Find Trades, `echo === true`, with roster context (`ctx`: both rosters as `NAMES.key`
  lists from `lgscan`, their team id; `rosterCtx` in sync.js) and both rosters unchanged (`CTX.rosterSigs`). No context = unknown;
  changed team or rosters = historical. None of these is ever used in place of Find Trades.
- **echoOk:** all selections kept = confirmed; some kept, some changed = refused (throws); partial or reset = unconfirmed (`echo: null`).
  Unconfirmed trade answers show "Not confirmed for this deal" with no tone; unconfirmed extra free agent rows (`v !== true`) are
  counted (`M.fa.unconfirmed`) and never listed or ranked. Live behaviour of the answer page is still unseen.
- **Who to drop:** only the range picked (no rest-of-season fallback); heading "Best tested replacement gain"; each row shows BBM
  and Yahoo rank, injury, injured list and protection (phone and desktop).
- **IL card:** no "cheaper to lose"; it points to Who to drop. Rest-of-season plain adds (open spot) never rank a 7/14/21-day list (`b.rosOnly`).
- **Compare punts:** a build keeping a category with a missing value is "Not ranked", never counted as 0 (`bestBuilds` rank null, `of`).
- **Labels:** no Likely win / Toss-up / Likely loss (Matchup Monster's percent only); `evenLean` compares unrounded ("At half" only
  when exact); `readsFor` reports Find Free Agents and Find Trades reads separately (`faRead`, `tmRead`).
- Test: t_review (N tests appended).

## GPT third review (8 Dec 2026, released as 9.4.0)
- `echoOk`: any other player select (DD0/DD1/DD2 + id) showing Trade, Drop or To Team 1/2 = refused (an extra player in the deal).
- `exactResult`: a changed input returns `{ changed }` with times and Check again only; `tmVerdict`/`addCard` say "No current answer";
  Diagnostics labels old numbers "Historical, not current".
- `bbmAnalyze` reads the rosters (`rosterCtx`) before opening the page and again after the answer; a change in between = `ctx.moved`,
  which `tmxState` treats as historical.
- Correction: round 1 removed the Do this today "Best pickup X: <add limit>" line with Wait until Monday; `bd.wait` is the add limit
  (no adds available), not timing, so the line is back. Wait until Monday stays removed.
- Register: `handoff/completion-register.md`. Logic review closed 8 Dec.
- Live check (8 Dec, Mad dogs, read-only, in the browser pane): Analyze Trade and Analyze Add/Drop both keep every selection we set
  (`echo: true`); untouched player selects default to an empty option. Confirmed answers enter the rankings. No defects found.

## Performance & Competitive Advantage (owner's roadmap, 9 Dec 2026, released as 9.5.0)
Register: `handoff/perf-completion-register.md` (P01–P20). A measurement layer only: nothing in the advice reads it (t_perf_isolation:
request calls exactly as 9.4.0, no advice file reads REPLAY/FORECAST/BENCH/PERFREPORT/JOURNAL).
- Evidence archive (`evidence.js`, IndexedDB `sixthman-evidence`, PC copy via the phone server `/evidence`); tidy only deletes what the
  archive verifiably holds. Decision journal (`journal.js`, `window.EVHOOK` statements in 4 places). Replay (`replay.js`, policy
  substitute-and-fill-v1, final Yahoo lineups, never box scores for starters), forecasts (`forecast.js`, Matchup Monster scored as given),
  benchmarks/audits/search (`bench.js`), report (`perfreport.js`, intervals only from 8 matchup periods, missing = missing, never 0).
- Season → Performance (`perfui.js`, report copy `perfrep`, rebuilt on the PC at most every 6 h); full page `perf.html`; Your input
  (weekly own pick, why each move) as owner events; Monday 9 am New York reminder (bg.js `remindOwnPick`).
- Offline: `node tools/perf/report.js <store> [--redact]`, `tools/perf/audit.js`, `tools/perf/review-export.js` → the private Claude artifact
  "Sixth Man Performance Review" (refreshed weekly by a scheduled task). Impact register: `firefox/perfregister.js`.
- Owner (9 Dec): data collection is the objective; no effect target; baseline 9.4.0.

## Horizon integrity (9 Dec 2026, released as 9.6.0)
Plan and audit: `handoff/core-capability-plan.md`. Basketball Monster's Rest of Season runs to the end of the NBA regular season (58 games
left in early December; the unticked box shows 11 Apr), not the end of the fantasy playoffs: the owner's live test had one add/drop at
−3.0 on Rest of Season and +1.0 to the fantasy playoff end. Never relabel or swap periods.
- `tmPeriod(page)` / `rosKept(page)` (sync.js): every rest-of-season Trade Monster read (Find Free Agents, Find Trades, extra free agents,
  Analyze Trade, Analyze Add/Drop) checks the answer page is still on Rest of Season; otherwise it's refused and traced, never filed.
- Every answer and list carries `period` (`{ mode: 'ros', asked }`). `tmxState`, `faMore` and the open-spot plain add use nothing without
  a confirmed rest-of-season period (9.5.0's saved answers have none: they age out). Diagnostics shows each answer's period.
- Checked live 9 Dec (Mad dogs, read-only): Analyze Add/Drop, Find Free Agents, Find Trades and Analyze Trade answer pages all carry the
  Rest of Season box (`FutureDateRangeROS`) ticked, with no date fields while ticked.
- Tests: t_period; t_review (period gating).

## Owner's decisions A–E (9 Dec 2026, released as 9.6.0)
Plan: `handoff/core-capability-plan.md`. Owner on page reads (9 Dec): "I do not care about page reads" as long as speed and usability don't
suffer. This supersedes every earlier "more automated requests need an owner decision" line: add reads in the background sync, never on page open.
- **A, playoff period (its own place):** today to the last day of your fantasy playoffs (`poEndOf`/`poRange` in sync.js, from Yahoo's
  "ends <date>"). Trade Monster on that date range through `onRange` (untick Rest of Season, send the dates with every ask, `kept` checks
  each answer kept them, the box ticked again after). Never shown in place of Rest of Season.
  - Pickups: "To end of playoffs" in the range switch (`HZ` 'po', `bbmfaH:<lid>.po`, read with the 7/14/21-day ranges, 12-hourly).
  - Trades: "Trades over" switch (`tpzSwitch`, `S(lg).tpz`, `tmFor`), Find Trades to end of playoffs daily (`bbmtmH:<lid>.po`). Asks from
    the deal builder and Create a trade go on the period picked (`bbmAnalyze(..., 'po')`; phone asks carry `pkey`). Yahoo's own pages and
    Offers stay Rest of Season (`anaOn(M, l, 'ros')`).
  - Saved answers: playoff keys end `@po` (`tmxKey`); `tmxState(x, { period: 'po', start })` needs the same start date as the list.
  - Roster labels compare a pickup and a swap only when both are on the same period (`readsFor` `mixed`).
- **C/D, pickup facts:** each pickup row shows his team's games in the range, legal starts and Basketball Monster's rest-of-season minutes
  (`pickFacts`, `factsLine`). A legal start = a game day with an active spot Basketball Monster's own lineup (`bbmlu:`) leaves free for his
  positions (the drop's spot counts as free); only the days that lineup covers, "to <day>" when the range runs past them.
- **E, revisions (a time reference is allowed):** `bx:<lid>.rev` keeps one copy a day of the rest-of-season view (top 300 by value: games,
  minutes, per-game stats) for 8 days. `revOf`/`revText`: "Basketball Monster since <day>: minutes 28.1 → 31.4 …"; games left only when they
  moved by more or less than his team's games since. Shown in the pickup detail, phone player sheet, desktop card and Lineup panel. Display only.
- Tests: t_horizon (playoff reads, copies), t_review (playoff trades, legal starts, revisions).

## 9.6.1 correction pass (9 Dec 2026, released as 9.6.1)
Supersedes the 9.6.0 notes above where they differ.
- **Playoff answers:** a saved playoff answer is reused only when both its start and end dates equal the playoff list's
  (`tmxState` needs `start` and `end`).
- **Date-range mode:** `onRange` asks nothing until the page explicitly shows date-range mode (`tmPeriod` = range, with both dates).
  Every answer must still show the Rest of Season box unticked, with our dates.
- **Cached playoff lists:** these count only while their end date equals Yahoo's current playoff end and they started yesterday or
  today (`faFor` 'po', `tmFor`). The sync re-reads them when Yahoo's end changes. The page names the mismatch.
- **"Possible starts", not "legal starts":**
  - a game day from tomorrow, with an active spot Basketball Monster's lineup leaves free;
  - Yahoo's roster decides who holds a spot: starters no longer on it, or in an injured-list spot, leave theirs free;
  - your players use Yahoo's eligibility, he uses Basketball Monster's positions.

  `yahooConfirmed` is always false, because Yahoo's positions for free agents aren't read (no saved page to test against). Today is
  never counted (locks, add timing). `STARTS_NOTE` says this once on each page.
- **One wording, phone and desktop:** `factsLine` always gives the span counted ("possible starts 2 (Thu, 10 Dec to Sun, 13 Dec)").
  Desktop calls the same function (`{ noGames: true }` beside its games column).
- **Minutes:** shown as "min a game, rest-of-season projection" beside a 7/14/21-day or playoff range.
- **Revisions:** Basketball Monster's raw games left are shown whenever they change, with "his team has played N since" beside them.
  They are never adjusted away.
- **Live check 9 Dec** (Mad dogs and friends, read-only): Find Free Agents, Find Trades, Analyze Add/Drop and Analyze Trade over
  9 Dec to 21 Mar.
  - All four kept the dates, with Rest of Season unticked. Selections echoed and results returned.
  - Add Barlow / drop Brown: +1.0 (0.505 → 0.515).
  - After unticking, Basketball Monster's own default range starts tomorrow and ends 11 Apr.
  - The box was ticked again afterwards, and the league stayed on Mad dogs and friends.
- **Performance stream:**
  - The first completed weekly report (week 6) matches Yahoo's own totals: 5-4-0 and 6-5-0.
  - Weeks 5–6 are "incomplete" because daily results start on 2 Dec and only pre-final lineup reads exist for some days.
  - Candidate snapshots and decision events are 0. The journal only records when a page draws in Firefox on the PC; phone views are
    never recorded. This is an open owner decision.
  - IR-001 now records 9.5.0 as released.
- **Tests:**
  - t_review: one block per correction (1, 3–7);
  - t_horizon: correction 2.

## 9.6.2 overnight review fixes (10 Dec 2026, released as 9.6.2)

Source: the overnight research handoff (C03, AU-003, CR-003). The research register is the owner's private ChatGPT page.

- **C03, each Find Trades list keeps its own window:**
  - Every player's list carries the period it was read on (`periodBy`; `samePeriod` and `periodOf` in sync.js).
  - When a re-read fails, his old list is kept only if its window is exactly this read's (a date range needs the same key, start and
    end). It keeps its original read time.
  - Otherwise the old list is dropped (`coverage.dropped`), and a date-range list with no window recorded is never kept.
  - `tmDeals` (playoff list only) hides a player whose window differs from the list's. No saved exact answer stands in for him, and
    `tmxState` gets his own dates.
  - Playoff lists saved before this have no windows: their swaps stay hidden until the next daily read.
  - Test: t_c03.
- **Background decision snapshots** (owner, 10 Dec: "move to background"):
  - After every PC sync, `EVHOOK('background')` → `JOURNAL.onBackground` records what Find Free Agents tested for each league
    (`storeModel`: stored lists, BBM rest-of-season values, protections; the free-agent pool comes from league rosters).
  - It is an `evaluated` event, never `displayed`, so it never counts as exposure. Same content = the same snapshot.
  - The isolation test now allows five write-only hook statements.
  - Test: t_perf_background.
- **AU-003, exposure timing** (`reconcile` in journal.js):
  - Yahoo's listed time is in an unknown time zone, so a transaction lies between its listed time at UTC+14 and the first sync that
    saw it.
  - Shown before that window, or before the owner's own click or Yahoo add-page selection = `pre-action` (the only kind
    `displayedBefore` counts). Shown inside the window = `timing-unresolved`. Shown after = `retrospective` (an association only).
  - A click after Yahoo already listed the move is never linked to it.
  - The report's D02 counts these.
- **CR-003, joint replay coverage** (`evaluateJoint`):
  - Every confirmed move handed in is either included or excluded with a reason (`coverage`).
  - One listed in the matchup (or the day before) with no known effective date makes the joint replay "incomplete", never complete
    without it. The report also passes undated moves listed in the matchup.
- **Real data, 10 Dec:**
  - Both leagues' one move (30 Nov) had no Sixth Man display, so the exposure split changes nothing there.
  - No joint replay yet: weeks 5–6 are incomplete; week 7 (7–13 Dec) is the first one that can be.
  - Background snapshots on the real store: 300 and 360 tested pairs, no errors.
- **Register:** IR-002.

## Desktop without Liquid Glass (owner, 10 Dec 2026, released as 9.6.3)
- The desktop window (desk.html) never shows the phone's Liquid Glass. The panel's own cards it reuses (the setup screen, Your players'
  "Trades over" switch, How it works, Performance, Settings) take the desktop Stitch look from the block at the end of `desk.css`: flat
  surfaces, 1px line, 14 px corners, no blur, glow or rim. Its colour tokens follow the desktop light/dark button (`html.dark`), not the
  system setting. The phone layout (theme.css) is unchanged. The faint court lines behind the desktop page are Stitch's desktop design.

## Finding every league on a fresh install (10 Dec 2026, released as 9.6.4)
- `leagues()` in sync.js re-reads Yahoo's fantasy home page (`findLeagues`) every 6 hours, or on Sync at most every 10 minutes, even
  when some leagues are already known. Before, one league seen first (from its Yahoo page) stopped the search, so a fresh install (the
  owner's Mac) never found the other league. bg.js syncs at once when `ymine` gains a league, not only when it first appears. Test: t_leagues.

## Approved trades show at once (owner, 10 Dec 2026, released as 9.7.0)
- Found when a Boomers vs Brits trade showed on his own roster only: the league rosters were re-read only when 6 hours old (Sync included),
  Find Trades daily, and the transactions page read listed no trade.
- `scanDue` (sync.js): the league rosters are re-read when your own roster or the league's newest move changes (`mySig`, `moveSig` on
  `lgscan:`), hourly otherwise, and on Sync once 10 minutes old. The transactions page is read before them.
- `listDue` / `markRoster`: Find Trades, Find Free Agents and every range are re-read when your roster changes (`sig`); asked again after an
  hour when Basketball Monster still had the old roster (`behind`) or the read failed (`trySig`).
- context.js, until the league is re-read: a player on your Yahoo roster is on no other team; one who left it without a drop on the
  transactions page is never a free agent.
- Yahoo's trade row has never been seen: `tx:<lid>.tradeSample` keeps up to two unread rows so the reader can be fixed from a real one
  (League page's trades depend on it). Test: t_trade_done.

## Out-of-date swaps, Roster page, sent trades (owner, 10 Dec 2026, released as 9.7.0)
- **Out-of-date swaps:** Find Trades was read daily, so Your players showed green swaps that Analyze Trade scored negative. Now:
  - both lists are re-read every 2.5 hours and after any league move (`tradesDue` in sync.js);
  - `CTX.tradeListNow` hides a list read before your roster changed (`stale`, `TM_STALE`) and swaps with a team whose roster changed (`teamSigs`);
  - a swap you asked about that turned out 0 or less is named with both numbers (`off` in `tmDeals`);
  - `postAt` refuses an answer for another league; bg.js syncs at once when `yr:` changes.
- **Roster** (was Lineup, key still `team`): sub-tabs This week's lineup and Build (moved from Season). Pickups is labelled **Free agents** (key `players`).
- **Build:** `catBoard` (season.js) = every team's win-loss in every category on Analysis Monster's totals; `catTable` shows it, sorted by the
  category tapped. `bestBuilds` ranks punts on the share of matchups won in the categories kept, with what each gives up. The old sum of
  values and "on kept categories" are gone.
- **Win% and punts:** Basketball Monster's Win% counts every category, punted or not (Analysis Monster 0.687 = all 11 categories; Trade Monster's
  "before" matches it). `lv` in the app is the no-punt value. Its own Value and Rank columns follow its site's punts.
- **Your players:** no Keep tag, "Trade Monster has a swap" is neutral, injury beside team and position, "On the block" orange.
- **Sent trades:** `offlog:<lid>` (`offerLog` in sync.js), every offer you send, under Trades → Offers on the desktop. Accepted = the players moved;
  Yahoo doesn't say why others ended.
- Tests: t_trade_done, t_league, t_offers.

## Transactions, one free agent list, Settings (owner, 10 Dec 2026, released as 9.8.0)
- **One decimal:** every gain goes through `sgn` (desk.js) or `of99`/`o99`. Never print a stored Win% raw.
- **Transactions** (desktop only; the phone keeps its dock): one tab for the keys `players` and `trades` (`txHead`, `data-txsec`). Free agents =
  Pickups / Who to drop; Trades = Your players / Build a trade / Finder / Offers. Both have the same ranges (`HZ`): `hz` for free agents, `tpz` for trades.
- **Trade ranges:** `RANGES` (sync.js): 7, 14, 21 days and end of playoffs in `bbmtmH:<lid>[k]`, the picked range first, two a pass. Saved answers end
  `@<range>` and need the list's exact dates (`tmxState`). Never shown in place of Rest of season.
- **One free agent list** (`pickups`): everything follows the range. Sortable columns; a row's gain is its plain add (open spot) or best drop. The
  player on your Yahoo add page is picked in the list; there is no separate card for him.
- **Season's moves:** `txall:<lid>` (`txHistory`, `txMerge`) follows Yahoo's older transactions pages. Completed trades are read from the real row
  layout (the trade icon spans one row per team, "Traded to"). The paging has not been seen live yet.
- **Offers:** `offlog:<lid>.seen` keeps when each offer was first seen. Results come only from Yahoo's plain statement on the closed offer's page (`offerEnd`);
  otherwise "Not accepted". Not yet seen live.
- **League:** standings, then matchups, with League movement beside them; the league's rules (`leagueRules`) at the bottom (phone: Season → Standings).
- **Roster:** the picked player's details under the grid are the player card's own (`bio`), plus his games this week.
- **Settings:** Display, What gets suggested, Notifications (`uiprefs.notify`, `notifyOk`), Accounts, Help. Desktop = a dialog over the blurred page.
  `uiprefs.start` is the page the desktop opens on (default Matchup).
- Tests: t_desk, t_offers.

## Ranks beside the names (owner, 10 Dec 2026, released as 9.9.0)
- Your players, Pickups and Who to drop show a Yahoo and a BBM rank per player, over the range picked (`ranksOf`, `rankHead` in season.js; the player
  card uses the same function). 7/14/21 days = the LAST 7/14/21 days: Basketball Monster's Player Rankings (`bbmpast`) and Yahoo's Average Stats rank.
  Yahoo has no 21 days: its 30 days show, headed "30 days". Playoffs and rest of season = Basketball Monster's projection and Yahoo's season average.
- `yrk:<lid>` (`yRanks` in sync.js): Yahoo's players list, `stat1=S_AL7 / S_AL14 / S_AL30 / S_AS_<year>`, rostered players plus the top 200 free agents, every
  8 hours, two periods a sync, the range on screen first. A page showing another period, or the season's ranks under a shorter name, is refused
  (`yrkCheck`): the column shows "–". Not yet seen live. Display only: the trade rank filter stays on the season average.
- Half-width windows hide Starts, Min and Value (they're in the detail). Tests: t_yahoo, t_desk.

## Injury details, your roster under a punt (owner, 10 Dec 2026, released as 9.9.0)
- **Injury tags:** every injury word carries `data-injid` (Basketball Monster id, or the name). Hover, press or keyboard focus opens `#injpop`
  (`injInfo` in season.js): games out as Basketball Monster's Inj column gives them ("INJ 21g"), its "Est. Return" date and wording (the cell's
  tooltip, `injd` in bbmx.js), practice status, and the games it still projects. No count but a return date: his team's games before that date,
  counted on the schedule and worded as that. Neither: "No estimate given". Never a guess of ours. The press listeners sit on window, so the row
  underneath never opens. New tags use `injA(id)`.
- **`viewG`:** games projected beside `teamLeft` always come from the Remaining Season view (end of the NBA season). `ros.g` can be the projections
  file, which stops at your league's final week (LaVine 35, not 53): the Finder and roster sheet used to mix the two.
- **Your roster under a punt** (`puntRoster`; Roster → Build, `#pvr`): no-punt value (its LeagV), value with the punt on screen (its PuntV), change,
  and rank among everyone with games left. The preview when one is open, else your build. PuntV = the average of the category values kept
  (checked live 10 Dec: 525 players, both leagues' punts, within rounding), so it follows every click without touching Basketball Monster's punt
  settings. For the punt set on Basketball Monster its own PuntV is shown as given. Not confirmed: that its category values stay the same
  when its own punt setting changes. Rest-of-season values are read every 3 hours (were daily).
- Test: t_injury_punt. Reader brief for outside reviews: `handoff/functionality-review/`.

## Phone in the editorial look (owner's Stitch mobile export, 13 Dec 2026, released as 9.10.0)
- The phone drops Liquid Glass for the flat "editorial" look of `stitch/mobile` (light and dark), the same language as the desktop:
  solid cream / navy surfaces, a 1px line round cards, tiles, pills, orbs and the dock, 24 px cards, 14 px tiles, no blur, glow or rim,
  the header the page colour at 90% with a line under it, segmented controls a soft track with the picked one a surface pill, orange
  buttons without glow, player names in the lead lines and lists in link orange. Landing (home.html) the same: flat status card, faint court.
- Owner's rule: the screens teach the design language only. Where things live and the page layouts stay as they are (Roster = lineup and
  Build, Free agents, Trades = Your players / Create a trade / Finder, Season = Standings / How it works / Performance); nothing moved to
  match the screens. The screens' light/dark button and trophy button were not added (the phone follows the system setting).
- Done in CSS only: the "Editorial" block at the end of `theme.css`, scoped to `body:not(.desk)` (redefines the glass, lens and tile tokens,
  then adds the lines). The desktop window is unchanged.
- Player photos on the phone (owner, 13 Dec, released as 9.10.1): `face(name)` in season.js, the desktop's source (Yahoo's picture by Yahoo id via
  `yidOf`: `yidmap`, league rosters, trends), initials without one; a broken picture is removed by one capture-phase error listener. On the lineup
  rows (`lnm`), Free agents, Who to drop, Your players and Finder. Full-length phone screens for the outside UI review: `handoff/mobile-ui-review/`.

## Phone redesign 2 (owner's second Stitch mobile export, 14 Dec 2026, released as 9.11.0)
Brief and the owner's decisions: `handoff/mobile-redesign/BRIEF.md`; Stitch screens in `stitch/mobile2/`. Stitch is the look, the repo
the function: nothing removed, nothing invented, the app's own numbers. Phone only (`!DESK`, `body:not(.desk)`); the desktop is unchanged.
- **Sheets** (`sheetify`): a player's or category's details (`details.pr`, `details.shx-d`) open as a bottom sheet in place (same
  element, handlers and `data-k`); title from `summary[data-sht]` or the first `b`, subtitle `data-shs` (`pSheetSub`: team, positions,
  Yahoo and BBM rank). Backdrop tap, the close button, Escape or a drag down closes it; a drag up makes it full height.
- **Matchup** (`mobMatch`, `mobPriority`): Projected outcome card (Matchup Monster's expected categories, the segment bar, "playoff
  week" in the playoffs, Yahoo's live score once games are played), Today's priority (the lead move, "All N steps" sheet with each
  step's page), Category outlook (each category opens a sheet: chance, projected totals, right now). No Favourable / Toss-up / Trailing
  tiles. Not on the phone since this release (owner released without them): the next-week preview's games per side and the opponent's
  Yahoo results so far, and swiping the card to change week (the listener looks for `.hero`; the phone card is `.mhero`).
- **Roster:** lineup tiles (Playing, Active spots, Must sit), each row opens the player's sheet (`luSheets`, `pSheetBody`).
- **Free agents:** Best pickup card, 5 rows then More, possible starts / minutes / "Where you trail" in the sheet, the starts note at the foot.
- **Trades → Your players:** groups (A free agent does more, Trade Monster has a swap, Everyone else, Not read yet), "+ Block" on each
  row (`data-block`), the On the block filter shows full trade block cards (`.tbc`). Finder rows: your gain pill, details in the sheet.
- **Season:** Standings / League / How it works / Performance. League (`leagueSub`): this week's matchups (`ysched`, `lglive`, `ylive`)
  and League movement (`SYNC.txMerge(txall, tx)`, filters All / Adds / Drops / Trades / Waivers). No new reads.
- **Top bar:** the right orb is League home (`#lgHome`, opens Season → League); syncing is the pull down from the top of any page
  (presses the hidden `#syncNow`, so its state and the "Syncing…" line are unchanged). Dock icons `MOB_IC`.

## Matchup Monster never blank (owner, 14 Dec 2026, released as 9.11.1)
Found when Mad dogs' Matchup page had no numbers: Matchup Monster's Team 1 menu read your team (11) but its results came back for team 9
(Tall White and chopped) v your opponent, so `matchupChecks` refused the week ("did not switch you") and the page said "hasn't given its
chances yet". Owner: "the read should never fail".
- `bbmWeek` (sync.js): both teams re-checked after the dates (`teamsRight`); a read for the wrong teams forces Team 1 (posted even when
  the menu claims it), processes and reads again, then once more from a fresh page load (league, dates, teams, import, process).
- Last good copy on the page: `mm()` keeps a same-week Matchup Monster read as `syn.lastGood` when the newest read is over 24 hours old;
  `bbmView` uses it. A line above the numbers (`mmOldOf`, phone and desktop `X.mmOld`) gives the failure and the read's date (a failure
  notice, so a date is allowed). No read of the week at all: the card names the sync's failure (`mmErrOf`, `X.mmErr`), never "not yet".
- Not yet seen live (Basketball Monster isn't signed in on the in-app browser). Test: t_mm_team (fake Matchup Monster that switches the
  processed team on a date change; both pages with a 3-day-old read).

## "A free agent does more" only on the best drop (owner, 15 Dec 2026, released as 9.11.2)
- Found on Boomers: Coward, Dybantsa and Powell were marked because Thybulle or Paul Reed reached +2 or +3 in their place, though every
  free agent over the bar did more in place of Grayson Allen (Barlow +6 for Allen).
- `readsFor` (season.js): a player is "A free agent does more" only when he is that free agent's best drop on Find Free Agents (ties
  count; keeps never count as a drop), and only ABOVE the pickup bar: Basketball Monster gives Win% in whole points, so a gain level
  with the bar is within its rounding. A player whose free agent does more elsewhere says "but he does more in place of X (+N)"
  (`elsewhere`; phone sheet, block verdict, desktop "Free agents better than him"); one level with the bar says so.
- The label follows the range picked under Free agents. Seen on Mad dogs (range 14 days): Jayson Tatum (Yahoo O) is marked, LaRavia +4 in his
  place over 14 days, but −10.1 on Rest of season, −5.1 over 7 and 21 days and to the playoff end. A short-range answer, not a season drop.
  Test: t_fa_label (made-up league).

## Validation pass (owner, 15 Dec 2026, released as 9.12.0)
Register and the R15 diagnosis: `handoff/validation-register-15dec.md`. The owner chose the slimmed scope: R15, then checks of WP01–03.
- **Comma totals:** Yahoo writes 1,000 and up as "1,019". `parseLive` (sync.js, `numY`) reads it. Before this, every total of 1,000 or
  more was dropped: points in the two-week week 7 (League page, report, live totals).
- **Week dates:** `ywk:<lid>` logs Yahoo's week number from the team page every day. A week starts the day after a day logged as the
  week before (`SYNC.weekSpan`). A matchup still on after 7 days moves on a week at a time, so Matchup Monster and the live totals
  cover its second week. The replay takes dates from the log when both ends are bounded, and never uses a Matchup Monster week the
  log contradicts. The report says "dates assumed Monday to Sunday" otherwise. The first half of a two-week matchup is still assumed
  to be 7 days.
- **Report score:** a score worked out from totals with a category missing is never shown as Yahoo's; Yahoo's own score stands in, labelled.
- **Estimated attempts:** made ÷ percentage is marked `est`. Yahoo's shown percentage decides, it isn't reconciled, and a replayed
  change on top of it is marked `reconstructed`.
- **PC evidence copy:** `put` and `setMeta` (evidence.js) take turns, and `mirror` sends everything again once a day (`mirrorFull`); overlapping
  writes had rolled the sequence number back. (The "stopped on 11 Dec" copy was Claude's own outdated
  view: the Claude app sees a private copy of %LOCALAPPDATA%. Read the store from http://127.0.0.1:8770/store.json, never that file.)
- **R15:** Boomers' projection is 0.717 of categories (2nd) on Basketball Monster's rates and games, 0.404 (7th) on this season's own, 0.377 actual.
- Test: t_weeks.

## Performance repair, decision list, own pick, PC checks (owner, 16 Dec 2026, released as 9.12.0)
Mobile is tabled (owner). Nothing here feeds the advice.
- **Results reader** (`bbmRange`, `rangeTable` in sync.js): Basketball Monster shows the columns of the league last picked on its page, so with
  an 11-category league picked there is no ft% or fta and the whole read was thrown away. It now tries your other leagues, then puts yours
  back. A column none shows is null, never 0. Names come from the player's link (the "fouls" mark was read as part of the name). No table at
  all = a day without games, kept as `by: {}` only when none of your players had one.
- **Catching up:** `finishedLineupDates` and `dailyResultDates` go back 42 days, untried days first, 12 h between tries, a few per hour. A
  finished week with a category total missing is read again, at most 3 times (`weekGaps`, `reread`).
- **Replay:** week dates also from `legacyadvice` and roster days; an unassigned calendar week goes to the matchup with clearly more games
  league-wide, else undated. PHO/PHX and NOR/NOP share a schedule. A day he has a result on counts as a game day (NBA Cup).
  Week 7 of both leagues then matches Yahoo's totals exactly in every category that was read.
- **Journal:** Yahoo's add page with no drop chosen yet isn't a second choice. Archive: `txall` fills in moves the short list had lost.
- **Decision list** (Season → Performance, desktop): `decisionLog` in perfreport.js = every Yahoo move with the best tested swap on record
  just before it and scored / waiting / blocked with the reason (`plain`). `BENCH.weekly` = one row a week: Sixth Man's pick (highest
  rest-of-season gain at or over your bar), your own pick, what you did, all in that week's matchup.
- **Own pick** (perfui.js `autoAsk`, `ask`): one question a week over the desktop page, both leagues, before any pick shows. Saving records the
  pick and the reveal; what you did comes from Yahoo. Entered after that week's picks were on screen = `blind: false`, never compared.
- **PC checks** (`tools/checks.js`): the phone server runs the full suite, every page on the real store, the data's age and (weekly) the
  backtest, performance tables and projection check from 7 am. Results in `handoff/checks/` (left out of git). The add-on gets the summary with
  its 5-minute copy (`pcchecks`) and warns on a failure or 36 h without one. Claude's scheduled tasks only read these files: a command in a
  scheduled run stops at a permission question with nobody there.

## Test in Trade Monster (owner, 17 Dec 2026, released as 9.13.0)
- Each offer on Trades → Offers (desktop) has "Test in Trade Monster": the click stores that one deal (`tmopen`, `data-tmopen` in desk.js) and opens
  Basketball Monster's own page, where `tmopen.js` fills it in over a few page loads (league, Rest of Season, other team, players, Analyze Trade), the sync's
  own order. Once per click, dropped after 10 minutes; a player or team it can't find is said on the page. Not yet seen live.
- The Sync button always re-reads trade offers (it skipped them when read in the last 9 minutes). Received offers were first seen live on 17 Dec: two read
  correctly, sides included. Test: t_offers.

## Out tags and later days (owner, 17 Dec 2026, released as 9.13.0; supersedes "HARD_OUT never starts" for days after today)
- What happened: Tatum was tagged O on 14 Dec. "Set lineups" at 00:54 ET on 15 Dec benched him on 16, 18 and 20 Dec too. He was healthy by 15 Dec, but Yahoo
  kept that lineup, and the 16 Dec alert (Isaiah Joe out) named Duncan Robinson, the first on the bench. Tatum sat with 36 points. Owner: never again.
- Yahoo's out tag decides today only. On a later day Basketball Monster's own lineup for that day (`bbmlu:`, `bbmStarts`) decides; with no lineup for the
  day, the tag stands. `assign(..., later)` lets Yahoo's page take him on a later day.
- Alerts (`newsCheck`): the replacement is Basketball Monster's starter first, then its highest rest-of-season value. New: a healthy player it starts
  today who is on your bench while a spot can still change ("…is on your bench"), once per day.
- Do this today names later days Yahoo has wrong (`lineupTodo`, `lulater`); an alert goes once dealt with or locked; a Sync that leaves lineups unset says so.
- Test: t_outtag.

## Automatic lineups (owner, 17 Dec 2026: "progress to develop automatic lineups", released as 9.14.0)
Supersedes "lineups are never pushed without the click". Still never an add, a drop or an injured-list move.
- `autolu.js` (background): `AUTOLU.check()` every 5 minutes, after every sync and before the news alerts. Re-reads today's Yahoo lineup while a game can still change,
  then sets today and the later days Basketball Monster has given (its lineup under 24 h old). Both leagues, one after the other.
- `decide` = the Roster page's rule (`resolveDay`); `t_autolu <store>` checks they agree on real data. When locked spots leave too few, the highest rest-of-season
  value stays in (both places). An out player nobody can replace is left where he is.
- Your own change on Yahoo stands for that day (`autolu:<lid>.days[date].man`): only an out player is replaced, until someone who was out when you changed it is cleared. Pressing
  Set lineups ends it. A second computer's change counts as yours, so two computers never undo each other.
- Sent through `yCmd` like the button (a background Yahoo tab, or a minimised window when no normal one is open). `yWeek.auto` marks it; the evidence archive keeps it as automatic.
- Notifications: each change once; a refusal or a roster over its limit always shows (even with lineup notices off). Retries after 5, 10, 20, 40, then 60 minutes.
- Settings → Lineups → "Set my lineups automatically" (`uiprefs.autolu`, per computer, on by default). Roster says it's on, the last change and days you changed.
- Basketball Monster's lineup is read hourly and at once after a new or cleared injury tag (`bbmlu.tags`).
- Limits: Firefox must be open and signed in on a computer that's awake. Not yet seen live. Test: t_autolu.

## Yahoo replacement (owner, 17 Dec 2026: "remove the 'sixth man doesn't do moves itself' rule entirely", step 1 released as 9.15.0)
Supersedes every older line saying Sixth Man never adds, drops, trades or moves injured-list players. Goal: the owner runs their Yahoo leagues
from Sixth Man without opening Yahoo; other fantasy sites later. Stays a Firefox add-on (it has the Yahoo and Basketball Monster sign-ins).
- **Who decides:** an add, drop, waiver claim, trade or injured-list move is sent only when the owner presses Confirm on that exact move. Never
  automatic, never from a suggestion by itself. Automatic lineups stay automatic.
- **How a move is sent:** once. Before it: re-read the roster and Yahoo's own page (he is still free, the drop is still yours, adds left). After it:
  re-read the roster; only that says "done". An unclear result says "check Yahoo" and is never sent again by itself.
- **Order:** 1 add and drop, 2 waiver claims (place, cancel), 3 injured list, 4 trades (send, accept, reject, cancel), 5 what is still only on Yahoo
  (player search and news, league messages, settings), 6 other sites: put everything Yahoo-specific behind one interface first.
- Built from Yahoo's real pages, never from guessed forms. Yahoo's developer service supports all of these, but its apps need approval:
  the owner's app (`yapi.js`) was refused for that in November; use it once approved.
- Sign-in data: `yapi` (the owner's Yahoo app codes and tokens) is now left out of the phone copy, the test-data download and the evidence archive.
- **Step 1 (17 Dec, released as 9.15.0): add with a drop, and an add into an open spot** (`ymove.js`, test `t_move`). Desktop only. Every add button
  (`addBtn` in desk.js) opens one window: Yahoo's own review of the move, the drop (changeable, with its Win%), then Confirm.
  - Yahoo's add form, read live 17 Dec: `POST /nba/<lid>/<tid>/addplayer`, `stage=2` + `dpid` returns a review (`stage=3`, its wording, the date it
    takes effect, adds used) and changes nothing; posting `stage=3` makes the move. "Don't drop anyone" posts `stage=3` straight away.
  - The background opens its own Yahoo tab for each step. State is `yMove`, written before sending; history `ymoves:<lid>`. Done only when the roster
    for that date shows it; otherwise refused (Yahoo's words) or "Check Yahoo". Never sent twice; a different wording or a review over 10 minutes old is not sent.
  - Waiver claims, drops, the injured list and trades came next (below).
  - Seen live 17 Dec in the practice league (run with the add-on's own `ymove.js` in the browser pane): add with a drop, add into an open spot, double
    Confirm sent once, player taken between review and Confirm refused with nothing sent, waiver player never confirmable. Yahoo answers with
    `Alert-confirmation` "You have successfully added …". Not yet seen in Firefox itself.
  - Not released yet: `&mid=<tid>` on the add page and a check that Yahoo opened it for your team (someone with two teams in a league got a
    "select manager" page instead).
- **Practice league "Sixth Man Test"** (Yahoo 294444, owner's account, owner OK'd test moves there, never in the real leagues): 4 teams, all the
  owner's (tid 1–4), no add/trade limits, no trade review, 1-day waivers, offline draft entered 17 Dec, scoring from 21 Dec. Can't be deleted now it's
  drafted. Basketball Monster doesn't have it.
- **Steps 2 to 4 (18 Dec, released as 9.16.0): waiver claims, drops, the injured list and trades**, all through the same Confirm window on the desktop.
  - `ymove.js` `kind`: add (a waiver player makes it a claim), drop, unclaim, il (`on` / `off` together, so a swap works with a full roster), offer,
    accept, reject, cancel. Each reads Yahoo's page again before sending and posts once. Claims and trades are checked on Yahoo's Pending Transactions
    box (`YPARSE(...).pend`, kept on `yr:<lid>`), everything else on the roster.
  - A trade that leaves you over the roster limit returns `needdrop`: the window lists who Yahoo lets you drop; nothing is sent or accepted until you pick.
  - Where: Drop and injured list on the player card and Roster (`ilCard`), Drop on Who to drop, "Your waiver claims" with Cancel on Free agents and Offers
    (`claimsCard`), "Send this offer" in Build a trade, Accept / Reject / Counter / Cancel on Offers. Counter opens Build a trade; it doesn't answer theirs.
  - Still on Yahoo: waiver bids (neither league uses them), the order of several claims, the phone.
  - Found on the way: the Offers line was cut when Yahoo puts the wording inside the link (it does, read live); the page didn't redraw when offers changed.
- **Yahoo's pages, read live 18 Dec:** drop = `GET /<tid>/dropplayer?dpid=`, post the same form. Claim = the add form's stage 3; id `<tid>_<add>_<drop, 0 for none>`;
  cancel = `viewwaiver?claim_id=` → `/editwaiver`. Offer = `proposetrade?stage=1&mid2=` → 3 → (4, drops `dpids[]`) → 5. Answer = `viewtrade?trid=` →
  `/accepttrade`, `/rejecttrade`, `/canceltrade`; accept when over asks for `dpids2[]`. Trades give no message, so the pending list decides. Injured list =
  the team page's `editroster` form for a date; a change carries forward to later days. Error #160 = over the roster size, #245 = claiming a player you dropped.
- **Tests:** `t_dash_moves [rounds]` clicks the real desktop page through every move and failure against a pretend Yahoo (`fixtures/fake_yahoo.js`) and checks that
  Yahoo's own state. Each step was also made by hand on real Yahoo in the practice league.
- **Live run, 18 Dec (practice league, the finished `ymove.js` loaded into the Yahoo page in the browser pane, owner at the PC):** plain adds, add with a drop
  (Confirm pressed five times at once, posted once), drop, injured list on (two at once), off refused when full (Yahoo's own words), the on/off swap, a waiver
  claim, the same claim again refused unsent, cancel claim, cancelling an already cancelled claim refused; offers sent with a message, cancelled, rejected,
  accepted; an uneven offer that asked who to drop before sending; accepting when over the limit stopped at "who goes" and accepted only with the drop.
  Found: in this league a player dropped before scoring starts goes straight to free agents, and Sixth Man made it a plain add as it should.
  Not yet done: the same moves started from the dashboard window inside Firefox.

## iPhone widget "Matchup Tally" (owner, 18 Dec 2026, not released)
- A Claude iPhone widget (private artifact "Matchup Tally"; source in `tools/phone/ios-widget/`, built with the iphone-widget-builder skill): this week's
  category score in each league, each category won / tied / lost on Yahoo's live totals, Matchup Monster's expected categories, a link to Yahoo's matchup.
- Tailscale is off for good (owner, 18 Dec: "I don't want it running"), so the phone page is dead. The scores reach the widget through one secret
  GitHub gist: the phone server builds the feed (`tools/phone/widget.js`, also `GET /widget` locally) from each 5-minute copy and sends it when the
  scores change (`tools/phone/gist.js`), through the PC's own GitHub CLI sign-in (`gh api`; Sixth Man never holds that token) or a key typed by the
  owner on http://127.0.0.1:8770/widget-setup (this PC only). State in `%LOCALAPPDATA%\fantasy-copilot\gist.json` (the real one, not the Claude app's copy).
- Never type a GitHub key for the owner. The gist is unlisted, readable by anyone with its address: scores, team names, category totals only.
- Restart the phone server from the owner's own terminal (`wscript` on the Startup .vbs): one started inside the Claude app reads the app's private
  %LOCALAPPDATA% copy (seen 18 Dec: a 10 Dec store). Test: t_gist.

## Your own lineup change is protected (owner, 19 Dec 2026, released as 9.16.1)
Supersedes "until someone who was out when you changed it is cleared" in the automatic lineups section.
- **The bug (G01):** `track` in autolu.js dropped the protection whenever the roster list changed, so an idle bench player joining or leaving undid
  the owner's choice.
- **The rule (owner):** a starter you put in stands until you press Set lineups and it reaches Yahoo for that day, his injury status gets worse,
  the player you took out for him is cleared, he can't legally start, or he leaves your roster. Locked players are never moved. Kept by Yahoo
  id: `autolu:<lid>.days[date]` = `{ map, man: { in, solo, off, tags, gap } }`; a 9.16.0 copy (names) is converted, protection kept.
  Others stay automatic around him: an out starter is replaced, and a spot left by someone who went is filled.
- **Lineup commands that reached Yahoo** are kept per league and day in `lurun:<lid>` (written before the post, confirmed after the re-read). Only
  these tell a Set or an automatic change from yours; a failed Set, or one for another league or day, releases nothing.
- **One change at a time (G03):** `yWeek` / `yCmd` are one slot for both leagues, so runs could overwrite each other. Now a run stops when a newer
  command exists, never writes over its result, and checks right before it starts and before each post. `yRun` (`YTURN` in yroster.js) is a turn
  taken by each lineup day and by a roster move's final step. The automatic run sends nothing if the lineup on Yahoo isn't the one it looked at
  (`was`), and lineups are only posted on a page showing the right league, team and date.
- **Roster page against automatic lineup (G02):** same starters and slots on 4,000 made-up days. Intended differences: an out starter nobody can
  replace stays put automatically (Set benches him); your own change is held automatically (Set replaces it). Not intended, not changed: on a later
  day the page uses the newest roster's injury tags, the automatic run that day's own copy (up to 2 hours old) (KNOWN-1); a name the two
  sites spell so differently that only the saved id map joins them is found by the page only (KNOWN-2).
- `t_stand` fails on both cases, on 9.16.0 too: it looks for headings the 9.0.1 redesign changed. The table itself draws. Not fixed.
- Found by the release check (21 Dec): a Set pressed while an automatic command was being picked up could be lost, since the older claim's lock
  landed on top of the Set's and both gave up. `claimWeek` (yroster.js) now has the newer command try again (up to 5 times).
- Not yet seen live. Tests: t_autolu_manual_guard, t_lineup_policy_parity, t_yahoo_action_interleave (shared pretend Yahoo: `fixtures/lineup_world.js`).

## Faster sync (owner, 21 Dec 2026, released as 9.17.0)
Found: a Mad dogs sync took 15 minutes (120 Analyze Add/Drop asks 7 min, Find Trades ranges 4, Trade Monster 2, Find Free Agents 1; everything
the owner looks at after Sync under 1). The button spun the whole time with only a step name. Owner: "this cannot be this slow", Find Free Agents
is the section used most.
- **Two parts** (`auto`, `runDeep` in sync.js): the quick part (Yahoo, lineups, Matchup Monster, Team Lineup Schedule, Analysis Monster,
  league reads) runs for every league and the Sync button finishes there. The Basketball Monster lists are queued as tasks (`deep`, built in
  `syncLeague`) and run after it, in order: Find Free Agents, the free-agent range (the one picked on Free agents first), more free agents,
  Trade Monster, Find Trades ranges. Each task checks again when it runs whether it's due, by the old rules. Their trace is `syncDeep:<lid>`.
- **A newer sync** (Sync pressed, a roster change, `now`) pauses the slow part between asks (`DEEP.stop`): the task in hand stores nothing and
  runs again later. A scheduled sync waits for it instead (`skipped: 'busy'`).
- **Side by side** (`each`): every ask of a list posts from the same page copy, so they don't depend on each other. The first list of a session
  measures one ask alone, then four at once; four at once is kept only when it takes under twice one (`PAR`, `bbmPar`, re-measured every 6 h),
  else one at a time as before. Find Free Agents answers (rest of season and ranges) now also pass `echoOk`. Not yet seen live: whether
  Basketball Monster answers side by side (Basketball Monster isn't signed in on the in-app browser).
- **Progress:** `syncProgress` = `{ deep, msg, left }` while the slow part runs ("Updating Free agents · Mad dogs and friends · 37 of 120 · about
  4 min left"), shown in the status line; `left` = this list's pace, plus how long each waiting task took last time (`deepTimes`).
- **Leagues Basketball Monster doesn't have** (owner: the practice league should never slow the others or show): `bbmOpen` saves its league
  menu (`bbmLeagues`); `leagues()`, the page's league list, automatic lineups and the roster-change trigger skip any league not on it. One found
  on Yahoo is read once (team page only), then left alone for a day (`notBbm`). The practice league wasn't being synced on 21 Dec.
- Test: t_sync_speed.

## Recent games on the player card (owner, 22 Dec 2026, released as 9.17.1)
- The desktop player card shows "Recent games" under the stat tiles: the last 10 game days, newest first, in the league's categories
  (`gameLog` in season.js, drawn in desk.js `card`). Source: Basketball Monster's daily box scores the sync already keeps (`pjday:`, every
  player who played, from 22 Nov, kept 42 days). No new reads. No opponent or minutes: those pages don't give them.
- His team played (schedule or Matchup Monster's grid) and the day's read has no line for him = "Did not play"; a run of them is one row
  ("Did not play · 10 games"). His team's game day not read yet = "Not read yet". FG%/FT% from makes and attempts; "–" when the page gave
  no attempts. The phone sheet doesn't have it. Test: t_gamelog.

## Free agents: every drop pickable (owner, 22 Dec 2026, released as 9.17.1)
- The desktop Free agents side panel's "Gain with each drop" lists your whole roster: each player's Win% change for that free agent
  (Find Free Agents / Analyze Add/Drop, as stored), "Not tested" when it has none, tested ones by gain first; protected and injured-list
  players say so. With an open spot, "Don't drop anyone" is first (its plain add).
- Clicking a drop (`data-fadrop`, `SEL.fadrop`, per free agent) picks it: the gain at the top, "Category values against <him>" and the Add
  button follow it. The button opens the Confirm window with that drop chosen (ymove.js); nothing is sent until Confirm. Test: t_fadrop.

## Records, exact proof of moves, whole trades, one lineup rule (owner "do it all", 22 Dec 2026, released as 9.18.0)
Five fixes from the 22 Dec assessment. No new advice, numbers or settings.
- **Finished lineups** (sync.js `settled`, `settleDays`): nothing had been kept since 16 Dec. Yahoo moves to the next day at about 3 am New York, before the
  4 am re-read. Now the last copy counts as final once it was taken after midnight New York, every game is over and every starter with a game is
  locked. Copies already kept are promoted the same way (34 days on the real store). A gap in the last 7 days shows in the status line and one
  notification ("finished lineups", "daily player results").
- **Free throw attempts:** `bbmRange` returns `{ by, missing }`. After picking another league it sets this season, dates, all players and totals again,
  uses the numbers only when they were kept, and puts both leagues' views back. Days kept without the column are read again (at most 5 times),
  never replaced by a worse read. Not yet seen live.
- **Part-checked:** a week whose totals Yahoo didn't show (or that were worked out) is `part-checked`, never `exact`. `trackFix` fills a past result's
  missing category from Yahoo's final totals only.
- **"Done" is proof** (ymove.js `snap`, `where`, `look`): your roster and pending list are written down before sending (unreadable = nothing sent).
  Done needs the same league, team and day, exactly these players in and out, and nobody else moved.
  - Offer: one new offer whose own page lists exactly these players and that team.
  - Reject, cancel, cancel claim: it was listed, now isn't, the rest of the list is there, the roster is untouched and its own page no longer offers it.
  - Accept: the roster shows the trade and any drops, or Yahoo's page for it says it's waiting on the league. Anything else: "Check Yahoo".
  - An unclear move is looked up again before the same move can be confirmed (blocked if it went through, a warning if not). Never sent again by itself.
- **A trade is scored whole or not at all** (`tradeCard`): a player not matched, matched twice or on nobody's roster = no score, and he's named.
- **League roster scan** (`completeRosterScan`): it asked for exactly the full roster size, so it never once passed. Now every player must be in that
  page's roster table, on one team only, with every starting spot shown and nobody over the league's size; your own team must match your roster form.
- **One lineup rule:** the automatic run now uses the newest roster's tags for later days (`current`) and the saved id map for names (`joined`), as the
  Roster page does. The page sends Yahoo's name for such a player (before, Set lineups couldn't find him). KNOWN-1 and KNOWN-2 are closed.
- **Release check:** `all.js` runs side by side (up to six; the click-through test in four parts). Same tests.
- **Open:** from week 9 (21 Dec) Yahoo's matchup page has no category table Sixth Man recognises, so live scores are missing in both leagues.
  Needs a look at the real page.
- Tests: t_records, t_move_exact_readback, t_move_once_restart, t_trade_whole, t_yahoo, t_lineup_policy_parity. Practice league checks still to
  do, each with the owner's OK: `handoff/practice-league-checklist.md`.

## The weekly forecast log (owner "fix it", 22 Dec 2026, released as 9.18.1)
Found by the research thread (F-001). Measurement only: no advice reads it.
- `pjlog:` kept a Basketball Monster row only when the spelling matched Yahoo's exactly, so 12 to 18 rostered players a week were dropped (Jokić, Dončić,
  Şengün, Anunoby). `pairProj` (sync.js) matches by names.js and files both sites' rows under Basketball Monster's name, as the results are. A Yahoo player
  it can't place is listed in `miss`, never guessed. On the real store all 177 of 177 (and every other week) are placed. Weeks already logged stay as they are.
- Yahoo's "Next 7 Days" starts on Yahoo's own today: `yhFrom` / `yhTo` give its days. Its game count is never the Monday-to-Sunday week's; per-game rates compare as before.
- A week's results (`pjact:`) are read only once the Sunday's games are over (4 am New York); a copy taken earlier is read again, up to 5 times, and
  never replaced by a clearly shorter read or one missing more columns.
- Test: t_projlog.

## The desktop window and updates (owner, 22 Dec 2026, released as 9.18.2)
- The Sixth Man window was a Firefox pop-up (`type: 'popup'`): Windows' maximise button is off on those, so no snap layouts, and it always opened at the top left
  of the main screen. Now a normal Firefox window (`deskwin.js`), so it has Firefox's tab and address bar. Never go back to a pop-up.
- `deskpos` (this computer) keeps its place, maximised too; the first time it takes the left half of its screen. Firefox counts places in units of the screen
  the window is on, so `scale` is kept (the owner has a 100% screen above a 150% one); `fit` keeps all of it on the screen.
- Being a normal window, it would catch Yahoo tabs: links and the background Yahoo pages (lineups, moves) go to another Firefox window (`DESKWIN.other` / `out`).
- Updates: Firefox has no `runtime.requestUpdateCheck`; it looks once a day (`extensions.update.interval`, 86400) and then installs at once. The add-on can't
  ask sooner. An update restarts the add-on; the window comes back by itself if it was open.
- Checked in real Firefox on both screens. Test: t_deskwin.

## The Finder never leads with your injured star (owner, 23 Dec 2026, released as 9.19.0)
- What happened: 21 of Mad dogs' 24 Finder swaps gave up Haliburton (injured list, back about 20 Jan) for rotation players. Basketball Monster's value takes off
  the games he misses, so Find Trades pairs him with them, and any healthy player in his place looks like a gain (a free agent did +5.1).
- `finderDeals` (season.js) is the one list for the Finder (phone and desktop), the Matchup page's trade line and the count in Settings. Basketball Monster's
  numbers are unchanged; `tmDeals` still holds every swap, and a player's own sheet still shows his.
  - Your injured-list players are left out, with "Include your injured-list players" (`S(lg).find.il`).
  - A swap must beat his best free agent on Find Free Agents over the same range (level isn't better), compared to one decimal. Not read: nothing is
    hidden, and the page says so. A hidden swap gives way to your next player's.
  - "You give up the better Yahoo rank (14 for 182)" (`giveUp`, the same share as the Yahoo rank filter): information only, it never hides a swap.
  - Giving: one of your players only (in memory).
- Test: t_finder.

## One add, one drop, a test (owner, 28 Dec 2026, released as 9.19.0)
- What happened on Mad dogs: every suggested pickup named Jalen Smith, Banchero or Haliburton as the drop. The injured list was full with another injured player waiting,
  which switched on a rule letting its players be drops, and over 14 days an injured player has no games to lose, so replacing him always "gained" most. With an open roster spot
  no plain add had been scored for the range picked, so the list fell back to naming a drop.
- **An injured player is never a suggested drop:** anyone on the injured list or with an injury tag on Yahoo (`boardKeep` `hurt`), on every page, the over-the-limit card included. Picking him by hand still works.
- **The drop is a season decision:** one player (`dropRows` `pick`, `B.drop`): the healthy, unprotected player whose best free agent adds most over the rest of the season, whatever range is
  picked. Who to drop and "A free agent does more" read the same list. The add follows the range picked, scored against that one drop.
- **Free agents (desktop):** the card on top (`#swapCard`) is one Add beside one Drop with Win% over the range and over the season; the list and the roster under it change either side. "Test this move"
  (`testPair`) asks Trade Monster about exactly that move on both periods. Unconfirmed answers are never shown as numbers.
- **An open roster spot:** nobody is dropped. The first background task (`fap`, `bbmPlain`) asks 24 plain adds over the range picked and the rest of the season (`bbmfaP:<lid>`, this roster only,
  every 2.5 hours). Do this today says "Fill your open roster spot". `bbmFAsMore` pairs its free agents with the season's likeliest drops, never an injured player.
- **Player card:** Recent games (with minutes, the 13th number in `pjday:`, null on days read before; those are read again) / Upcoming schedule (`nextGames`: opponents for this week and next from Matchup Monster's grid, dates only after).
- Not yet seen live: plain adds, the Test button over a range, and minutes from Basketball Monster's per-game view. Tests: t_swap, t_gamelog, t_horizon.

## Pickups and drops put right (owner, 28 Dec 2026, released as 9.20.0; supersedes "one drop for the whole list" and "the drop is a season decision" above)
- 9.19.0 scored every free agent against one drop. Owner: not what was asked. Each free agent has his own Win% over the range picked and his own best drop again, sorted by it.
- **Who may be a suggested drop:** your streaming spots (`SYNC.streamSpots`, one copy for the page and the sync). Healthy, unprotected players judged on their BEST Basketball Monster rank of three (rest of
  season, last 21 days, season so far): the bottom 4, plus your recent adds in the bottom half. Never a star who's cold or was hurt. Anyone else healthy only when the free agent outranks him over the last 14 days
  AND the rest of the season, and the gain beats the best spot's by your pickup bar (`pairsOf`, `b.behind`). Injured or protected: never. Pickups, roster labels, Do this today and the extra free agents read this rule.
- **Who to drop has no tab on the desktop:** the side panel lists the whole roster with the Win% for the picked free agent (streaming spots first, injured greyed last), Protect beside each, "Test this move" and Add on top. Its
  table shows only over Yahoo's limit or from a "Who to drop" link (`setPa('drop')`).
- **For your matchup** (`weekPicks`, `weekFit`; this week / next week): Matchup Monster's projected totals with one player in and one out, plain arithmetic on its per-game numbers and the days each could start. Order: categories
  turned your way less any given away, then the share of the gaps closed; extra in a category already won, and punted ones, count for nothing. No chances of our own. A swap that costs Win% over the range is left out.
- **Matchup Monster scores your full lineup again:** `plan:<league>` was written only while the page was open (Mad dogs' was from 23 Dec), so benched players' games (Duncan Robinson, Isaiah Joe, Sheppard, Diabaté) were
  missing from your projected totals and chances. The sync now works the lineup out itself (`AUTOLU.weekPlan`, the automatic lineups' rule; a day you set yourself keeps your players). Next week stays as imported from Yahoo on both sides.
- **After an add or a drop, Yahoo copies one day's lineup over every later day.** Seen 28 Dec: Thybulle dropped and Sheppard added about 9 pm, and by the next read all six later days in both leagues had the same ten starters.
  `track` took the copies for the owner's own change, so automatic lineups left them (Robinson and Isaiah Joe benched beside idle starters). `copied` (autolu.js): a later day with exactly the day before's starters in the same spots is
  a copy, never yours, and is set again. A day you changed differs from the day before, so it still stands. A real choice the copy overwrote on Yahoo is gone.
- Not yet seen live: the sync's own lineup being ticked, and copied days being set again. Tests: t_swap, t_fa_label, t_review, t_autolu_copied.

## Desktop rebuilt to the final Claude Design package (owner, 31 Dec 2026, every page built, released as 9.21.0)
Supersedes the older notes on how the desktop looks (Stitch, Tailwind classes). The phone layout (`theme.css`, `season.html`) is unchanged.
- The design decides how it looks; the app decides how it works. No number, advice, lineup or move changed: every page was compared with 9.20.0 on the same data, both leagues. The package stays outside the repo and is never committed.
- `firefox/design.css` (loaded last on `desk.html`, `perf.html` and `home.html`): `--x-` tokens, `x-` classes, light and dark (`html.dark`; the landing page follows Firefox's setting). Under 1280 px = the 960 layout, from 1280 px = the
  1440 one. Use its shared classes for anything new; one class name = one thing (`x-ct` meant two things once and broke Build). `desk-tw.css` stays for its page reset only: don't add Tailwind classes.
- **Inbox** (bell in the header, `INBOX` in desk.js) replaces the Do this today card: lineup alerts and unset days, players back from injury, open or overfull roster, trade offers. Never the best pickup (owner).
- **Player notes** (`yNotes` in sync.js, `ynotes:<lid>`): Yahoo's newest note on each player on your roster, never the older ones; a failed read keeps the last good one. The page icon on the slate = Yahoo's own "new" mark.
  Later: combine it with Basketball Monster's news (owner wants this looked at first).
- "Who to drop" links jump to the Who to drop card. A drop without an add is on Roster and the player card. The header stays fixed; the Add / Drop bar sticks 12 px under it.
- Landing (`home.html`): the new ball and name; theme.css's phone rules also load there, so its own classes must not reuse a phone class name. The Draft room helper (`panel.html`) keeps its old look until the owner says otherwise.
- Test: t_notes. Tests that looked for the old layout or wording were changed to the new one: t_dash_moves, t_desk, t_fadrop, t_gamelog, t_offers, t_perf_isolation, t_perf_report.

## Player news, missed lineup days, the owner's design answers (owner, 31 Dec 2026, released as 9.21.0)
- **Player news is official updates only:** `parseNews` (sync.js) keeps a Basketball Monster news card only with a status and a source link, and reads the page signed out. Signed in, the page adds users'
  comments, and those were all that had ever been stored (424 of 424); they are dropped on the next read. Items carry `official: true`; every reader needs it. A lineup alert comes from a player's newest update only,
  and only for today's game. Yahoo's notes are now read through the real request (it returned nothing before).
- **A day nobody could read again** (24 and 25 Dec, computer off): `rebuilt` in sync.js takes the last copy (from no more than 30 h before the day) as final, marked `rebuilt`, only when everyone with a game was already
  starting and the next finished day (within 3) has the same roster. The replay still checks the week against Yahoo's totals (Mad dogs' week 9: exact).
- **Design answers:** the opponent's adds aren't in the inbox; no "/ 99" on How it works; the narrow panel's header has the new logo; the Draft helper, minutes, upcoming schedule, Performance's extras and ticking a name in Build a trade stay.
- Test: t_news.

## Matchup Monster fed from Yahoo's lineups, read with Save Selections (owner, 2 Jan 2027, released as 9.21.1)
- From 31 Dec every matchup read failed in both leagues. Cause, seen live: Basketball Monster's Import Provider Selections ticks no games (any league, any week), and its Process drops ticks that aren't saved.
- The sync ticks the games itself (`tickLineups`): both teams' starters for each day from their Yahoo pages (`weekLineups`, `dayStarters`; a page must show the date asked), kept in `oplu:<lid>` (a past day for good, today
  10 minutes, later days 2 hours). A finished game with no stats isn't ticked. Same as the old import on all 241 games of 21-27 Dec. Basketball Monster's import is only the way back when Yahoo can't be read.
- `score` presses Save Selections (the owner found it) in place of Process, also after the planned lineup is ticked. It replaces selections saved by hand on that page.
- Every remaining game ticked but none already played is never used as the week (the last good copy stays).
- Checked live 2 Jan in both leagues, this week and next (the steps run in the browser pane, not yet by the Firefox sync). Tests: t_mm_save, t_mm_yahoo_ticks.

## For your matchup: only what's up for grabs (owner, 2 Jan 2027, released as 9.22.0)
Supersedes the order in "For your matchup" under Pickups and drops put right. Found on Boomers: 3-pointers (0% chance, not punted in the app) were being chased while narrow leads earned nothing.
- **Order** (`weekFit`): each category's change x how close it is, added up. Close = Matchup Monster's own chance, 4p(1−p): 50% counts in full, 0% and 100% not at all. A narrow lead that grows counts, one that shrinks is taken off.
- **Scale** (`unit`): how big a gap is in each category is read off Matchup Monster itself (its margin and its chance), so a steal and a point compare. Too level or too one-sided to read: the other categories' typical scale x how much players differ in it. Sorting only; never shown as a chance.
- **Punted categories** are ignored, except when that one move takes it from behind to ahead and it isn't hopeless (owner's exception).
- The card reads "Up for grabs: PTS 55%, …" (25 to 75%, punts left out), not "Behind in …". A swap that costs Win% over the range is still left out.
- The punt toast's Undo was an empty white box on the desktop (white text on the button's own background): `.toast .lnk.tact`.
- Test: t_swap.

## The desktop's top bar (owner, 2 Jan 2027, released as 9.22.0)
- Right side: league name, sync, inbox, settings. No light and dark button: it follows the screen; Settings → Display can fix it to light or dark. A choice made with the old button no longer counts (`deskTheme2`).
- The sync words are never in the bar. They're in a small pop-up under the sync icon (`#syncbar`, `syncPop`). A press opens it, and starts a sync unless one is running, the longer lists are updating or something is late; then it has its own "Sync now".
- The icon says the rest: orange and spinning = syncing; green and turning slowly = the longer lists; red = the last sync failed; an orange dot = something is late. Test: t_syncpop.

## Live scores, and easier pages to read (owner, 2 Jan 2027, released as 9.23.0)
- **Live scores:** while games are on, Yahoo's matchup page opens on its Live tab, which scripts fill in after it loads, so no score table was read since week 9. `yLive` and `yWeekAll` ask for `&date=totals` (checked live, both leagues; a finished week reads the same).
  Starred values and headings (`.467*`, `FGA*`) are read; before, Boomers' attempts were worked out, which left its Performance weeks "part checked". Finished weeks with worked-out attempts are read again (`weekGaps`, at most 3 times).
- **For your matchup:** one category a line, best first: takes the lead, lead grows, closer, lead shrinks, further behind, loses the lead (`W`, `vsRow` in desk.js; the side panel uses the same rows). Up to six a player; the card may grow.
- **Page buttons** (`.x-pages`): real buttons, the open page filled. Never heading text alone.
- **Season is the standings:** Current / Still to win / Projected final sit inside the Standings card. How it works and Performance are about the app: Settings → About Sixth Man opens them under their own heading (`data-about`). The phone layout keeps its tabs.
- Tests: t_weeks, t_league, t_perf_view, t_swap.
