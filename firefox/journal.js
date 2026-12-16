// Sixth Man decision journal (Performance phase, Stage 2). Records, without changing anything the owner sees:
//   candidates  an immutable snapshot of what Sixth Man had evaluated (Basketball Monster's tested add/drop pairs) when it showed them
//   displayed   which of those it put on screen, where (a repeated render of the same thing is one record)
//   clicked     the owner followed an "Add on Yahoo" link (NOT an execution)
//   selected    Yahoo's own add page showed that add with that drop chosen (still not an execution)
//   owner       optional, explicit answers on the Performance page: considered, rejected, no move, influence, intent
// Executions come only from Yahoo's transactions list (reconcile). Silence is never a rejection; a click is never an execution.
// Measurement only: the live recommendation code never reads anything written here (tools/test/t_perf_isolation.js).
(function (root) {
const EV = root.EVID || require('./evidence.js');
const INFLUENCE = ['discovered', 'changed', 'confirmed', 'independent', 'unknown'];
const OWNER_KINDS = ['considered', 'rejected', 'modified', 'nomove', 'influence', 'intent', 'link', 'unaided', 'manualbbm', 'reveal', 'assisted', 'searchaudit']; // the last five: the owner's audits (bench.js)

// ---- the candidate snapshot (pure): exactly what was evaluated, with its native numbers unrounded, and its limits ----
function candidateSnapshot(d) {
  const M = d.M || {}, B = d.B || {}, P = M.P || {}; const F = (B.hz && B.hz.F) || d.F || null; const used = (B.hz && B.hz.used) || d.used || 'ros';
  const mine = (B.mine || []).map(x => x.id); const keep = [...(B.keep || [])].map(String).sort(); const pool = B.pool ? [...B.pool].map(String).sort() : [];
  const evaluated = []; const seen = new Set();
  if (F && F.by) Object.entries(F.by).forEach(([drop, rows]) => (rows || []).forEach(r => { if (!r || !Number.isFinite(r.d)) return; const k = r.id + '>' + drop; if (seen.has(k)) return; seen.add(k);
    evaluated.push([String(drop), String(r.id), r.d, r.src || 'ffa', r.v === undefined ? null : r.v]); }));
  evaluated.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  const ids = new Set(mine.concat(evaluated.flatMap(e => [e[0], e[1]]))); (d.displayed || []).forEach(x => { if (x.id) ids.add(String(x.id)); if (x.drop) ids.add(String(x.drop)); });
  // contemporaneous simple benchmarks, chosen by their own rule (no Sixth Man ranking): Basketball Monster's highest rest-of-season
  // value free agent with games left, and Yahoo's most added free agent today. Each with its best tested drop and, separately, the drop
  // the headline suggestion used (a same-drop comparison is labelled as such).
  const best = {}; evaluated.forEach(([drop, add, dd]) => { if (!best[add] || dd > best[add].d) best[add] = { drop, d: dd }; });
  const inPool = id => !pool.length || pool.includes(String(id));
  const lv = id => { const r = (P[id] || {}).ros; return r && r.lv != null && r.g > 0 ? r.lv : null; };
  const fas = pool.filter(id => !mine.includes(id) && inPool(id)); // the free-agent pool as Pickups had it; no pool = no benchmark
  const bbmTop = fas.filter(id => lv(id) != null).sort((a, b) => lv(b) - lv(a))[0] || null;
  const trend = id => { try { return M.trend ? M.trend((P[id] || {}).n) : null; } catch (e) { return null; } };
  const hot = fas.map(id => ({ id, t: trend(id) })).filter(x => x.t && (x.t.net || 0) > 0).sort((a, b) => b.t.net - a.t.net)[0] || null;
  const head = (d.displayed || [])[0] || null;
  const bench = (id, rule, metric) => id ? { add: String(id), rule, metric, bestDrop: best[id] ? best[id].drop : null, bestD: best[id] ? best[id].d : null, sameDrop: head && head.drop ? String(head.drop) : null,
    sameDropD: head && head.drop ? (evaluated.find(e => e[1] === String(id) && e[0] === String(head.drop)) || [])[2] ?? null : null } : null;
  ids.add(bbmTop); if (hot) ids.add(hot.id); ids.delete(null);
  // name, NBA team, Yahoo id, Basketball Monster positions (Yahoo's eligibility for a free agent is not on any page we read)
  const players = {}; [...ids].sort().forEach(id => { const p = P[id] || {}; players[id] = [p.n || null, p.t || null, (M.yid && M.yid(id)) || null, p.pos || null]; });
  const drops = Object.keys((F && F.by) || {}); const cov = B.coverage || (F && F.coverage) || null;
  const incomplete = []; if (!F) incomplete.push('no-native-list'); if (cov && cov.pending && cov.pending.length) incomplete.push('drop-lists-pending');
  mine.filter(id => !keep.includes(id) && !drops.includes(id)).length && incomplete.push('some-drops-not-tested');
  incomplete.push('free-agents-limited-to-native-top-lists'); // Find Free Agents lists its top 20 per drop: never the whole pool
  return { lid: d.lid, surfaceKind: 'pickup', horizon: { used, start: (F && F.start) || null, end: (F && F.end) || null, readTs: (F && F.ts) || null },
    unit: 'bbm-win-pct-change (fraction; x100 = points)', roster: mine.slice().sort(), protect: keep, open: B.open || 0, pool, evaluated,
    displayed: (d.displayed || []).map(x => [String(x.id), x.drop ? String(x.drop) : null]), players,
    owner: { pickBar: d.bar != null ? d.bar : null, protect: (d.sset && d.sset.protect) || [], exclude: (d.sset && d.sset.exclude) || [], pickSetting: (d.sset && d.sset.pick) || null },
    yahoo: { adds: (d.y && d.y.adds) || null, il: (d.y && d.y.il) || null, illegal: (d.y && d.y.illegal) || null, rosterDate: (d.y && d.y.date) || null },
    benchmarks: { bbmTop: bench(bbmTop, 'highest BBM rest-of-season value free agent with games left', bbmTop ? lv(bbmTop) : null), yahooHot: hot ? bench(hot.id, 'most added on Yahoo today (net adds)', hot.t.net) : null },
    coverage: { evaluatedPairs: evaluated.length, dropsTested: drops.length, rosterSize: mine.length, protected: keep.length, incomplete } };
}

// ---- runtime (add-on pages and the background): fire-and-forget, never throws into the caller ----
let AR = null, now = () => Date.now(); const mem = {}, lastSnap = {}; let chain = Promise.resolve(); let errors = 0;
function bind(archive, clock) { AR = archive; if (clock) now = clock; return J; }
const q = fn => { chain = chain.then(fn).catch(() => { errors++; }); return chain; };
const lidOf = d => d.lid || (d.y && d.y.lid) || null;
function onShown(d) { const lid = lidOf(d); if (!lid || !d.B || !d.B.bbm) return;
  const sig = (d.displayed || []).map(x => x.id + '>' + (x.drop || '')).join(','); const mk = lid + '|' + d.surface; const m = mem[mk];
  if (m && m.B === d.B && m.sig === sig) return; mem[mk] = { B: d.B, sig };
  const snap = candidateSnapshot(Object.assign({}, d, { lid })); const h = EV.hash(snap); const at = now(); lastSnap[lid] = { h, at, displayed: snap.displayed };
  return q(() => AR.put([
    { type: 'candidates', lid, key: h, source: 'bbm-find-free-agents', observedAt: at, effectiveAt: null, completeness: snap.coverage.incomplete.length > 1 ? 'partial' : 'complete', reason: snap.coverage.incomplete.join(',') || null, payload: snap },
    { type: 'event', lid, key: 'displayed|' + d.surface + '|' + EV.hash([h, sig]), source: 'sixthman-ui', observedAt: at, payload: { kind: 'displayed', surface: d.surface, snapshot: h, displayed: snap.displayed, n: snap.displayed.length } }])); }
function onClick(lid, link) { const at = now(); const s = lastSnap[lid] || null;
  const bucket = Math.floor(at / 5000); // a double click is one click
  return q(() => AR.put([{ type: 'event', lid, key: 'clicked|' + link.apid + '|' + bucket, source: 'sixthman-ui', observedAt: at,
    payload: { kind: 'clicked', apid: String(link.apid), name: link.name || null, surface: link.surface || null, snapshot: s ? s.h : null, snapshotAgeMs: s ? at - s.at : null } }])); }
function onYahooPage(yp) { if (!yp || yp.kind !== 'add' || !yp.apid || !yp.lid) return; const at = now();
  return q(() => AR.put([{ type: 'event', lid: yp.lid, key: 'selected|' + yp.apid + '|' + (yp.dpid || 'none') + '|' + (yp.stage || '') + '|' + Math.floor(at / 600e3), source: 'yahoo-add-page', observedAt: at,
    payload: { kind: 'selected', apid: String(yp.apid), dpid: yp.dpid ? String(yp.dpid) : null, stage: yp.stage || '', dropChoices: (yp.dropChoices || []).length } }])); }
// optional owner answers (Performance page only). Influence is one of INFLUENCE; nothing is assumed when it's absent.
function ownerEvent(lid, kind, data) { if (!OWNER_KINDS.includes(kind)) throw new Error('unknown owner event'); if (!AR) { const L = EV.local && EV.local(); if (!L) throw new Error('no evidence archive on this device'); AR = L; } if (kind === 'influence' && !INFLUENCE.includes(data.value)) throw new Error('unknown influence');
  const at = now(); return q(() => AR.put([{ type: 'event', lid, key: 'owner|' + kind + '|' + (data.decisionId || '') + '|' + at, source: 'owner', observedAt: at, payload: Object.assign({ kind: 'owner-' + kind }, data) }])); }
// lineup Set (Stage 6): what was on Yahoo before the press and what was asked for (the result arrives as a 'lineupresult' record)
function onLineupSet(d) { const at = now(); return q(() => AR.put([{ type: 'event', lid: d.lid, key: 'lineupset|' + d.id, source: 'sixthman-ui', observedAt: at,
  payload: { kind: 'lineup-set', runId: String(d.id), days: (d.days || []).map(x => ({ date: x.date, start: x.start || [], bench: x.bench || [], before: (x.before || []).map(r => ({ pid: r.pid || null, name: r.name, slot: r.slot, locked: !!r.locked, hasGame: !!r.hasGame, inj: r.inj || '', elig: r.elig || [] })) })) } }])); }
function hook(kind, d) { try { if (!AR) { const L = EV.local && EV.local(); if (!L) return; AR = L; }
    if (kind === 'shown') return onShown(d); if (kind === 'lineupSet') return onLineupSet(d); if (kind === 'yahooPage') return onYahooPage(d); if (kind === 'background') return onBackground(d.all, d.lid);
  } catch (e) { errors++; } }
// ---- background snapshots (owner, 10 Dec: "move to background"): after each sync on the PC, what Find Free Agents tested is recorded
// from the stored lists, whether or not a page was opened (phone views were never recorded). It is NOT an exposure: the event is
// 'evaluated', never 'displayed', so nothing here can count as advice the owner saw. Same content = the same snapshot (hash). ----
function storeModel(all, lid) { const F = all['bbmfa:' + lid]; const V = ((all['bx:' + lid] || {}).views || {}).ros; if (!F || !F.by || !V) return null;
  const key = (root.NAMES && root.NAMES.key) || (s => String(s || '').toLowerCase()); const byName = {}; const P = {};
  Object.entries(V).forEach(([id, v]) => { P[id] = { n: v.n, t: v.t, pos: v.pos, ros: { lv: v.lv, g: v.g } }; if (v.n) byName[key(v.n)] = id; });
  const find = n => byName[key(n)] || null; const y = all['yr:' + lid] || {}; const sc = all['lgscan:' + lid] || {}; const tr = (all['ytrend:' + lid] || {}).players || {};
  const yidOf = {}; (sc.teams || []).forEach(t => Object.entries(t.yids || {}).forEach(([n, yy]) => { const id = find(n); if (id) yidOf[id] = yy; }));
  Object.entries(all.yidmap || {}).forEach(([yy, id]) => { if (!yidOf[id]) yidOf[id] = yy; }); Object.entries(tr).forEach(([n, v]) => { const id = v && v.yid && find(n); if (id && !yidOf[id]) yidOf[id] = v.yid; });
  (y.rows || []).forEach(r => { const id = find(r.name); if (id && r.pid && !yidOf[id]) yidOf[id] = String(r.pid); });
  const mine = [...new Set((y.rows || []).map(r => find(r.name)).filter(Boolean).concat(Object.keys(F.by)))];
  const sset = all['sset:' + y.league] || {}; const keep = new Set((sset.protect || []).map(find).filter(Boolean));
  const rostered = new Set(); (sc.teams || []).forEach(t => (t.players || []).forEach(n => rostered.add(key(n)))); (y.rows || []).forEach(r => rostered.add(key(r.name)));
  const pool = new Set(Object.keys(V).filter(id => !rostered.has(key(V[id].n))));
  const M = { P, yid: id => yidOf[id] || null, trend: n => { const t = Object.entries(tr).find(([m]) => key(m) === key(n)); return t ? t[1] : null; } };
  const B = { bbm: true, mine: mine.map(id => ({ id })), keep, pool, open: 0, coverage: F.coverage || null, hz: { used: 'ros', F } };
  return { lid, M, B, y, sset, bar: sset.pick99 != null ? +sset.pick99 : null, displayed: [] }; }
function onBackground(all, lid) { try { if (!AR) { const L = EV.local && EV.local(); if (!L) return null; AR = L; } const d = storeModel(all, lid); if (!d) return null;
    const snap = candidateSnapshot(d); snap.surfaceKind = 'pickup-background'; snap.coverage.incomplete.push('pool-from-league-rosters');
    const h = EV.hash(snap); const at = now();
    return q(() => AR.put([
      { type: 'candidates', lid, key: h, source: 'bbm-find-free-agents', observedAt: at, effectiveAt: null, completeness: 'partial', reason: snap.coverage.incomplete.join(','), payload: snap },
      { type: 'event', lid, key: 'evaluated|background|' + h, source: 'sixthman-background', observedAt: at, payload: { kind: 'evaluated', surface: 'background', snapshot: h, readTs: (d.B.hz.F || {}).ts || null, pairs: snap.evaluated.length } }])); }
  catch (e) { errors++; return null; } }
// clicks on any Yahoo add link in an add-on page (phone page has no archive, so nothing happens there)
function listen(doc) { if (!doc || !doc.addEventListener) return; doc.addEventListener('click', e => { try {
  const a = e.target && e.target.closest && e.target.closest('a[href*="/addplayer"]'); if (!a) return; const m = (a.getAttribute('href') || '').match(/\/nba\/(\d+)\/addplayer\?(?:.*&)?apid=(\d+)/); if (!m) return;
  if (!AR) { const L = EV.local && EV.local(); if (!L) return; AR = L; }
  onClick(m[1], { apid: m[2], name: a.dataset ? a.dataset.yadd || null : null, surface: a.closest('[data-surface]') ? a.closest('[data-surface]').getAttribute('data-surface') : null }); } catch (x) { errors++; } }, true); }

// ---- reconciliation (pure): Yahoo's transactions -> executions, matched to clicks/selections by league, team, player ids, date ----
const dayOf = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ts));
const dd = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
function reconcile(docs, opt) { opt = opt || {}; const latest = d => d.revs[d.revs.length - 1]; const out = { decisions: [], ambiguous: [], unmatchedClicks: [] };
  const leagues = [...new Set(docs.filter(d => d.lid).map(d => d.lid))];
  leagues.forEach(lid => { const of = t => docs.filter(d => d.type === t && d.lid === lid);
    const tid = (of('roster').map(d => latest(d).payload.tid).filter(Boolean)[0]) || (opt.tid && opt.tid[lid]) || null; if (!tid) return;
    // one Yahoo transaction = the add and drop rows with the same team, date and minute
    const groups = {}; of('transaction').forEach(d => { const p = latest(d).payload; if (String(p.tid) !== String(tid)) return; const g = p.listedDate + '|' + p.mins; (groups[g] = groups[g] || { listedDate: p.listedDate, mins: p.mins, adds: [], drops: [], keys: [], seen: Infinity }); groups[g].keys.push(d.key); groups[g].seen = Math.min(groups[g].seen, d.revs[0].observedAt || Infinity);
      if (p.kind === 'add') groups[g].adds.push(p); else if (p.kind === 'drop') groups[g].drops.push(p); });
    const ev = of('event').map(d => ({ key: d.key, at: latest(d).observedAt, p: latest(d).payload }));
    const clicks = ev.filter(e => e.p.kind === 'clicked'), sel = ev.filter(e => e.p.kind === 'selected'), shown = ev.filter(e => e.p.kind === 'displayed');
    const snaps = Object.fromEntries(of('candidates').map(d => [d.key, latest(d).payload]));
    const yidsShown = e => { const s = snaps[e.p.snapshot]; if (!s) return []; return e.p.displayed.map(([a, dr]) => [(s.players[a] || [])[2], dr ? (s.players[dr] || [])[2] : null]); };
    const lineups = of('lineup').map(d => latest(d).payload).sort((a, b) => a.date < b.date ? -1 : 1);
    const used = new Set();
    Object.values(groups).sort((a, b) => a.listedDate < b.listedDate ? -1 : 1).forEach(g => {
      if (!g.adds.length) { out.decisions.push({ lid, kind: 'drop-only', status: 'executed', origin: 'yahoo', tx: g, effectiveDate: null }); return; }
      if (g.adds.length > 1) { out.ambiguous.push({ lid, reason: 'several adds in one transaction', tx: g }); return; }
      const add = g.adds[0], drop = g.drops.length === 1 ? g.drops[0] : null; if (g.drops.length > 1) { out.ambiguous.push({ lid, reason: 'several drops in one transaction', tx: g }); return; }
      // the date Yahoo lists (time zone of the page unknown): a click or selection counts if it came no later than that day and within 3 days before
      // when it happened (AU-003, 10 Dec): Yahoo lists a date and a time of day in a time zone we don't know, so the transaction lies
      // between that time at UTC+14 (earliest) and the first sync that saw it on Yahoo's transactions page (latest; or that time at UTC−12)
      const t0 = Date.parse(g.listedDate + 'T00:00:00Z'), earliest = t0 + (Number.isFinite(g.mins) ? g.mins : 0) * 60e3 - 14 * 3600e3;
      const latest = Math.min(Number.isFinite(g.seen) ? g.seen : Infinity, t0 + (Number.isFinite(g.mins) ? g.mins : 1439) * 60e3 + 12 * 3600e3 + 60e3);
      const near = e => { const d0 = dayOf(e.at); const gap = dd(g.listedDate, d0); return gap >= -1 && gap <= 3 && e.at <= latest; }; // never a click after Yahoo already listed it
      const cand = clicks.filter(e => e.p.apid === String(add.pid) && near(e) && !used.has(e.key));
      const sels = sel.filter(e => e.p.apid === String(add.pid) && near(e));
      // Yahoo's add page first shows no drop, then the one you choose: the empty step isn't a second choice (16 Dec: every pickup made
      // with a drop was set aside as unclear). Several real drops shown: the one Yahoo confirmed settles it, else it stays unclear.
      const picked = [...new Set(sels.map(e => e.p.dpid).filter(Boolean).map(String))];
      const selConf = !sels.length ? null : !picked.length ? (drop ? null : 'none') : picked.length === 1 ? picked[0] : drop && picked.includes(String(drop.pid)) ? String(drop.pid) : 'several';
      const eff = (lineups.find(l => l.date >= g.listedDate && l.rows.some(r => String(r.pid) === String(add.pid))) || {}).date || null;
      // pre-action exposure only when shown before the earliest moment it can have happened; shown after the latest = retrospective
      // (an association in the journal, never influence); in between = timing unresolved
      const showings = shown.filter(e => yidsShown(e).some(([a]) => String(a) === String(add.pid))).map(e => e.at);
      // the owner's own steps also order things: a Sixth Man link click or Yahoo's add page for this add (both before Yahoo listed it)
      // comes before the transaction, so a showing before the first of them is pre-action too
      const steps = cand.concat(sels).map(e => e.at);
      const before = at => at < earliest || (steps.length && at < Math.min(...steps));
      const exposure = showings.some(before) ? 'pre-action' : showings.some(at => at <= latest) ? 'timing-unresolved' : showings.length ? 'retrospective' : 'none';
      const displayedBefore = exposure === 'pre-action';
      const base = { lid, kind: drop ? 'add-drop' : 'add', add: { pid: String(add.pid), name: add.name }, drop: drop ? { pid: String(drop.pid), name: drop.name } : null, tx: { keys: g.keys, listedDate: g.listedDate, mins: g.mins, how: add.how },
        effectiveDate: eff, effectiveSource: eff ? 'first-lineup-with-player' : 'unknown', displayedBefore, exposure, window: { earliest, latest } };
      if (!cand.length && !sels.length) { out.decisions.push(Object.assign(base, { status: 'executed', origin: displayedBefore ? 'owner-not-via-link (was displayed)' : exposure === 'timing-unresolved' ? 'owner-not-via-link (display timing unresolved)' : 'owner-not-via-app', confidence: 'exact-transaction' })); return; }
      if (selConf === 'several') { out.ambiguous.push(Object.assign(base, { reason: 'Yahoo add page showed several drops for this add', status: 'unknown' })); return; }
      cand.forEach(e => used.add(e.key)); const c = cand[cand.length - 1] || null;
      const dropAgrees = selConf == null ? null : (selConf === 'none' ? !drop : !!drop && selConf === String(drop.pid));
      out.decisions.push(Object.assign(base, { status: 'executed', origin: c ? 'via-sixthman-link' : 'selected-on-yahoo', confidence: dropAgrees === false ? 'add-matched-drop-differs' : 'exact',
        clicked: c ? { at: c.at, snapshot: c.p.snapshot, surface: c.p.surface } : null, modified: dropAgrees === false })); });
    clicks.filter(e => !used.has(e.key)).forEach(e => out.unmatchedClicks.push({ lid, apid: e.p.apid, at: e.at, status: 'no-confirmed-transaction' })); });
  return out; }

// exposure counts (A05): one per distinct snapshot + surface + displayed list, however often it rendered
function exposures(docs) { return docs.filter(d => d.type === 'event' && d.revs[d.revs.length - 1].payload.kind === 'displayed').length; }

const J = { candidateSnapshot, storeModel, onBackground, bind, hook, listen, ownerEvent, onClick, onShown, onYahooPage, onLineupSet, reconcile, exposures, INFLUENCE, OWNER_KINDS, flush: () => chain, errors: () => errors };
if (typeof module !== 'undefined' && module.exports) module.exports = J;
root.JOURNAL = J;
// the single entry point the live code may call (statement only; its return value is never used)
root.EVHOOK = (kind, d) => { hook(kind, d); };
if (typeof document !== 'undefined' && typeof location !== 'undefined' && location.protocol === 'moz-extension:') listen(document);
// background page: Yahoo's add page reports the chosen add and drop through ypage (an existing read); record it as a selection
if (typeof location !== 'undefined' && location.protocol === 'moz-extension:' && root.browser && root.browser.storage && root.browser.storage.onChanged && /_generated_background|background/.test(location.pathname || '') )
  root.browser.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.ypage && ch.ypage.newValue) hook('yahooPage', ch.ypage.newValue); });
})(typeof window !== 'undefined' ? window : globalThis);
