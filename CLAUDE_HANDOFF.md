# Read this before you change anything (Claude's handoff, 1 Dec 2026)

To GPT and Codex, from the Claude sessions that built Sixth Man 7.x to 8.9.2. These are the rules and traps that cost us time.
Read all of it, then `CLAUDE.md` (the full history and the owner's agreed rules), then `GPT_CONTEXT_CATCHUP.md` if the owner gave it
to you. `HANDOFF.md` (29 Nov) is out of date: the series it describes is finished and released.

## 0. Handover: GPT/Codex implement from here (owner, 1 Dec; Claude unavailable until next week)

Until Claude is back, **Codex implements and GPT reviews**. Same rules as below; the owner still approves every release.

**The work in flight: trade fixes, branch `trade-fixes-for-review`, last commit `340cb5c`, NOT released.**
- Four review rounds so far (GPT/Codex reviewing, Claude implementing). What each round changed is in the newest sections at the end of
  `CLAUDE.md` ("Trade readings, coverage and exact asks" and the second, third and fourth review notes under it). Read those first.
- Compare against the release: https://github.com/angusgirons1997/fantasy-copilot/compare/ecfb416...trade-fixes-for-review
- `main` is 8.9.2 plus docs. Don't touch `firefox/` on `main` until the owner approves the release.

**Next: GPT's fifth-round corrections (not started). Do all of them on the branch, then return to GPT for final review.**
1. *Complete roster evidence can be lost.* `nextScan` in `firefox/sync.js` (about line 381) lets an incomplete read replace a complete
   one when it brings Yahoo Current ranks the old one lacks. Change: an incomplete read never replaces a complete one. Keep the
   complete read's teams, `complete`, `ts` and `started` as they are; store the newer ranks separately with their own time (for
   example `lgscan.ranksNew = { ts, rk: 'current', byTeam: { tid: ranks } }`) and have the rank lookup prefer them when newer. The rank
   lookup is built in `firefox/context.js` (`yrank`, about line 95, from `lgscan:<lid>` teams' `ranks`, only when `rk === 'current'`)
   and used by `season.js` through `M.yrank`. Current rank only, never Pre-Season, never a fallback.
   Also: a newly *complete* read must replace an older read even when the old `okScan` heuristic (about line 927: most teams with 10+
   players) would reject it. Put the `fresh.complete` case first in `nextScan`.
2. *Unreadable rows escape the check.* `teamPage` (about line 339) drops rows with fewer than two cells (`tr.cells.length > 1`) before
   counting `oddRows`. Count every `tbody` row; a row that isn't a player row or an "(Empty)" row is odd. Before deciding whether a
   one-cell row can be legitimate (a section header such as "Bench"?), check a real Yahoo team page: the saved fixture
   `tools/test/fixtures/yahoo-team.html` is trimmed. If you need a fresh capture, ask the owner to save one from Firefox (trimmed, no
   tokens or league links before committing, as the note at the top of `tools/test/t_yahoo.js` says).
3. Tests GPT asked for (offline): an incomplete read with new Current ranks keeps the complete roster; ranks stay Current-only; a
   complete read replaces an older complete one; vacancies don't block completeness; a single-cell malformed row blocks it; missing,
   duplicate and unreadable player data stay rejected; Find Trades and Analyze Trade compare only verified, matching roster evidence.
   The existing ones are in `tools/test/t_yahoo.js` (end of file), `t_analyze_flow.js`, `t_trade_agree.js`, `t_trades.js`.

**How Claude ran the checks (do the same):**
- `npm i --no-save --no-package-lock eslint@8.57.1 jsdom@31.0.1`, then `node tools/test/all.js` (lint + every test; the release
  workflow runs the same and stops on any failure).
- Work in a separate copy of the branch (`git worktree add <folder> trade-fixes-for-review`), never in the owner's main folder: the
  phone page serves that folder live, so edits there show on the owner's phone at once.
- Real-data replays use the PC's latest copy of the store, `%LOCALAPPDATA%\fantasy-copilot\phone-store.json` (private league data:
  never commit it, never copy it into the repo). Wrap it as `{ "at": <now ISO>, "store": <its store> }`, set `activeLeague` to each
  league in turn, and run `node tools/test/t_render.js <file>`. Both leagues passed at `340cb5c`.
- Windows trap: line endings in this repo's working copy are CRLF; scripted find-and-replace that assumes LF silently misses, and
  backslashes in regexes get eaten by shell quoting. Edit files directly, then `node -e "new (require('vm').Script)(...)"` to syntax-check.

**When GPT approves and the owner says "release":**
1. Merge the branch into `main`, bump `firefox/manifest.json` (8.9.2 → 8.10.0 is reasonable: a feature release), `node tools/test/all.js`,
   push `main`. The workflow signs and publishes; wait for it (`gh run list`), then `git pull --rebase` (GitHub adds its own commit).
2. Check `https://github.com/angusgirons1997/fantasy-copilot/releases/download/vX.Y.Z/fantasy-copilot-X.Y.Z.xpi` returns 200 and give
   the owner that link.
3. Add a CLAUDE.md note for the release, and tell the owner in plain words: released, or not released yet.

**Still to confirm live after release (with the owner, never alone):**
- One Analyze Trade ask from the deal builder: Basketball Monster's answer page must show the deal as sent. If it doesn't, every ask
  comes back "Not confirmed" (no numbers): the check in `bbmAnalyze` / `dealCheck` then needs the real page's layout.
- After the next full sync, Settings → Diagnostics shows "Yahoo league rosters complete": passing, or the reason it isn't. The
  real-data replay so far rebuilt row counts from stored totals; no live sync has written the new row details yet.
- Set lineups on Yahoo, watched once (outstanding since lineups came from Basketball Monster).

## 1. Where things stand

- **Released:** 8.9.2 (1 Dec). A push to `main` that touches `firefox/` runs `.github/workflows/firefox.yml`: every check, Mozilla
  signing, a GitHub release, and a "Firefox X signed" commit from GitHub updating `updates.json`. Firefox updates itself from that.
  A push that only changes docs (outside `firefox/`) releases nothing.
- **The owner's Firefox** was on 8.9.0 on 1 Dec. Firefox picks up 8.9.1 and 8.9.2 on its own schedule. Check `extensions.json` in the
  profile before you assume a fix is running there.
- **In progress:** the trade fixes on `trade-fixes-for-review` (section 0).

## 2. Rules you must not break

1. **Releasing is the owner's call.** Any push to `main` that changes `firefox/` publishes to the owner's Firefox. Don't push app
   changes without the owner's explicit yes for that release. After GitHub's signed commit lands, run `git pull --rebase` before the
   next push, or it is rejected.
2. **Basketball Monster facilitator, no model of our own.** Show Basketball Monster's numbers and Yahoo's facts; the owner decides.
   Allowed: factual transforms (sums, differences of comparable native results, game counts, legal roster placement), sorting by a
   native number, filters the owner sets. Not allowed: your own projections, weights, odds, cut-offs, labels or verdicts. If you can't
   find a native number, show the evidence and its limits instead of a verdict. The owner said "DO NOT COME UP WITH YOUR OWN METRIC".
3. **One deliberate exception, the owner's choice:** `resolveDay` in `season.js` fills a starting spot that Basketball Monster's
   lineup leaves empty, with the benched player who has a game, healthy first, highest Basketball Monster rest-of-season value
   (`ros.lv`). This goes against Codex's earlier advice not to choose replacement starters. It is there because the owner needs a full
   10-player lineup every day (Castle was benched with a spot empty on 2 Dec). Don't remove it without asking the owner.
4. **Yahoo rank is the Current rank only, never Pre-Season,** not even as a fallback.
5. **Never type passwords.** Ask before any sign-in. Never handle AMO signing secrets: they live in GitHub secrets.
6. **No live Yahoo roster or lineup change without the owner's explicit yes.** The app never makes roster changes. Lineups are only
   sent when the owner presses Set.
7. **More automated page loads on Basketball Monster or Yahoo need the owner's decision.** Restore Basketball Monster's page
   settings after a postback. Never change Basketball Monster's punt settings unless asked.
8. **Store exports never go to GitHub.** They hold the owner's league data. Replays use a local copy.
9. **Nothing specific to the owner's teams.** The code must work for any league, roster or punt.
10. **No Chrome build.** Firefox only (Manifest V2, sidebar).

## 3. How the owner works

- Plain English. **Don't use git words** with the owner: a change is either "released" or "not released yet".
- Show before you build. For anything that changes advice, describe the before and after with real league examples and get a yes.
  The owner's `logic-review` habit: a devil's-advocate pass on the design before it ships.
- One step at a time, each one checked (section 5).
- UI copy: no abbreviations, light and dark themes, plain colour-coded words plus the raw numbers.
- The owner uses the phone page (an iPhone home-screen bookmark) as much as Firefox. Anything you build must work there too, or say
  plainly that it can't.

## 4. Traps we hit (read before touching these areas)

- **Two numbers for one trade.** Find Trades (daily list) and Analyze Trade (live, exact) are read at different times, so they
  disagree. Since 8.9.1 the newer reading wins everywhere (`tmx:<lid>`, overlaid in `tmDeals` and in `context.js` `o1`) and each line
  says which reading it is and how old it is. Don't add a third source.
- **Basketball Monster's lineup can start a player Yahoo has on the injured list** (Duren, 2 Dec). Yahoo's tags and IL spots always
  win; see rule 3 for the free spot.
- **The phone page serves this working folder live** (`tools/phone/server.js`, 127.0.0.1:8770, reached through Tailscale). Your
  unreleased edits show on the owner's phone at once. A broken `server.js` takes the phone page down.
- **The add-on has no host permission for 127.0.0.1.** Phone asks only work because the server sends
  `access-control-allow-origin` to the add-on's origin. Without it Firefox took each ask and silently dropped the reply.
- **iPhone keeps a home-screen page alive for days.** The shim re-reads the PC's copy when the page comes back after a minute
  (`phone-refresh`). Settings changed on the phone live in its localStorage and are laid over every copy.
- **Yahoo and Basketball Monster markup:** match what a thing is (a link to `/players/<id>`), never class names. A read that looks wrong
  never overwrites a good copy (`okScan`).
- **`CLAUDE.md` is a history.** Older sections (anchors, bands, needs, the board, the planner's Monte Carlo) describe logic that has
  since been removed. The newest sections win: "Codex review work", "Owner's UI asks (30 Nov)" and the step notes.
- **Windows shell:** quoting in one-line `node -e` or `sed` scripts broke edits several times. Use a heredoc script file or a proper
  file edit.
- **Installing in Firefox by hand:** only with Firefox closed, by replacing the signed .xpi in the profile's `extensions` folder
  (back up the old one first). Normally just let Firefox update.

## 5. How to check a change

1. `node tools/test/all.js` (lint and every test; the release workflow runs the same and stops on a failure).
2. Real-data replays on both leagues with the owner's local store export, e.g. `node tools/test/t_render.js <export>`,
   `t_lineup.js <export>`, `t_native_results.js <export>`. A known failure on the second league in `t_stand` predates this work and
   hasn't been investigated: don't mistake it for yours, and don't hide it.
3. The phone page.
4. Say plainly what you could not verify. Still unverified on 1 Dec: watching "Set lineups" on Yahoo end to end since lineups came
   from Basketball Monster; the 8.9.1 and 8.9.2 behaviour inside the owner's Firefox (offline tests pass).

## 6. What we have no evidence for

There is no measurement yet that following Sixth Man's advice wins more categories. The old scorecard (`ADVICE.score`,
`advice-backtest.js`) measured the retired model. Don't claim the app improves results. Building an honest measure of Basketball
Monster's advice against outcomes is the most useful open problem, and it needs the owner's agreement on the design first.

## 7. Before your first edit

- Read `firefox/season.js` around `resolveDay`, `tmDeals`, `pickupTile` and `xpHtml`; `firefox/sync.js` around `bbmAnalyze`,
  `bbmLineups` and `bbmFAs`. Most bugs the owner reports land in those.
- Ask the owner which of the roadmap items in `GPT_CONTEXT_CATCHUP.md` section 6 they want first. Don't start a redesign of the
  collaboration workflow: the owner hasn't asked for one yet.
