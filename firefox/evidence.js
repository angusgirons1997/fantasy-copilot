// Sixth Man evidence archive (Performance phase, Stage 1). A private, append-only record of what Sixth Man saw: Yahoo's league
// facts, Basketball Monster's native answers and the owner's settings, each with when it was observed. It is a MEASUREMENT layer:
// nothing in the live recommendation code reads it (tools/test/t_perf_isolation.js enforces that), and it makes no network request
// to Yahoo or Basketball Monster. It only copies data the existing sync already read.
//
// Storage: IndexedDB 'sixthman-evidence' in the add-on (never browser.storage.local, so the live store and the phone copy stay small),
// optionally mirrored to a private file on this PC through the local phone server (tools/phone/server.js, 127.0.0.1 only).
// Layout: one key per logical record, 'ev:<type>:<league>:<natural key>' -> { type, lid, key, revs: [envelope, ...] }. A new
// revision is appended only when the content hash changes; old revisions are never edited. Unknown stays unknown: nothing here
// fills a gap.
(function (root) {
const SCHEMA = 1;
const P = 'ev:';
const META = 'evmeta';

// ---- stable content hash (FNV-1a 32 x2 over key-sorted JSON): equal content -> equal hash, whatever the key order ----
function stable(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
}
function hash(v) {
  const s = typeof v === 'string' ? v : stable(v); let a = 0x811c9dc5, b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ (c + i), 2246822519) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
// NBA season of a date: Oct-Jun belongs to the season that started in October ('2026-27')
function seasonOf(date) { const y = +String(date || '').slice(0, 4), m = +String(date || '').slice(5, 7); if (!y) return null; const s = m >= 8 ? y : y - 1; return s + '-' + String((s + 1) % 100).padStart(2, '0'); }
const SECRET = /auth|pass|token|secret|cookie|cred|^yapi/i;
const keyOf = (type, lid, key) => P + type + ':' + (lid || '*') + ':' + key;

// ---- what a record holds (02-DATA-AND-REPLAY.md, evidence envelope) ----
function envelope(r, ctx, prev) {
  const payload = r.payload; const h = hash(payload);
  return { schemaVersion: SCHEMA, recordId: r.type + '|' + (r.lid || '*') + '|' + r.key + '|' + h, type: r.type, leagueId: r.lid || null,
    seasonId: r.seasonId || seasonOf(r.effectiveAt || (r.observedAt ? new Date(r.observedAt).toISOString() : '')) || null,
    source: r.source, sourceRecordId: r.sourceRecordId || null, observedAt: r.observedAt || null, effectiveAt: r.effectiveAt || null,
    ingestedAt: ctx.now, appVersion: ctx.appVersion || null, buildId: ctx.buildId || null, provenance: r.provenance || 'sixthman-sync',
    completeness: r.completeness || 'complete', reason: r.reason || null, revisionOf: prev ? prev.recordId : null, seq: null, hash: h, payload };
}

// ---- extractors: the live store (browser.storage.local, or an export of it) -> logical records. Pure; whitelisted fields only ----
const luRow = x => ({ pid: x.pid || null, name: x.name, slot: x.slot, elig: x.elig || [], team: x.team || '', inj: x.inj || '', locked: !!x.locked, hasGame: !!x.hasGame, game: x.game || '' });
function leagueIndex(all) { // league name <-> Yahoo league id, from the roster reads
  const byName = {}; Object.keys(all).filter(k => k.startsWith('yr:')).forEach(k => { const y = all[k]; if (y && y.league) byName[y.league] = k.slice(3); });
  return byName;
}
// Matchup Monster's team ids are Basketball Monster's own: Yahoo's ids come from the same league's team scan, by exact team name
// (a name matching no team, or more than one, gives no id)
function yahooIds(all, league, v) { const sc = Object.keys(all).filter(k => /^lgscan:/.test(k)).map(k => all[k]).find(x => x && x.league === league);
  const id = t => { const nm = t && (t.name || t); const hit = ((sc && sc.teams) || []).filter(x => x.name === nm); return hit.length === 1 ? String(hit[0].tid) : null; };
  return { t1: id(v.t1 || v.me), t2: id(v.t2 || v.opp) }; }
function extract(all) {
  const out = []; const byName = leagueIndex(all); const push = r => { if (r && r.payload !== undefined) out.push(r); };
  Object.keys(all).forEach(k => { const v = all[k]; if (v == null || SECRET.test(k)) return; let m;
    // daily Yahoo lineups: every read of a day is kept as a revision; 'final' = read after the day ended
    if ((m = k.match(/^ylu:(\d+)$/))) Object.entries(v).forEach(([date, d]) => { if (!d || !d.rows) return;
      push({ type: 'lineup', lid: m[1], key: date, source: 'yahoo-team-page', observedAt: d.ts || null, effectiveAt: date,
        completeness: d.final ? 'complete' : 'partial', reason: d.rebuilt ? 'rebuilt-from-the-last-copy' : d.final ? null : 'not-final', payload: { date, final: !!d.final, rows: d.rows.map(luRow), empty: d.empty || [] } }); });
    // one day's actual player totals (Basketball Monster player rankings for that date, all players): a no-game player is absent
    else if ((m = k.match(/^pjday:(\d{4}-\d\d-\d\d)$/)) && v.by) push({ type: 'daystats', lid: null, key: m[1], source: 'bbm-player-rankings-daterange', observedAt: v.ts || null, effectiveAt: m[1], payload: { date: m[1], by: v.by, cols: 'g,p,3,r,a,s,b,fg,fga,ft,fta,to,min' } });
    else if ((m = k.match(/^pjact:(\d{4}-\d\d-\d\d)$/)) && v.by) push({ type: 'weekstats', lid: null, key: m[1], source: 'bbm-player-rankings-daterange', observedAt: v.ts || null, effectiveAt: m[1], payload: { start: v.start || m[1], by: v.by, cols: 'g,p,3,r,a,s,b,fg,fga,ft,fta,to,min' } });
    // a completed (or in-progress) Yahoo matchup period: every team's official category totals
    else if ((m = k.match(/^lgweek:(\d+):(\d+)$/)) && v.teams) { const done = Object.values(v.teams).every(t => t && t.games && t.games.remaining === 0);
      push({ type: 'matchup', lid: m[1], key: m[2], source: 'yahoo-matchup-pages', observedAt: v.ts || null, completeness: done ? 'complete' : 'partial', reason: done ? null : 'games-remaining',
        payload: { week: +m[2], teams: Object.fromEntries(Object.entries(v.teams).map(([t, x]) => [t, { st: x.st || null, score: x.score != null ? x.score : null, games: x.games || null, opp: x.opp != null ? String(x.opp) : null }])) } }); }
    // Matchup Monster's native category win probabilities for a week: minimum necessary only (no player grid)
    else if ((m = k.match(/^mmw:(.+):(\d{4}-\d\d-\d\d)$/)) && v.bbmWin) { const lid = byName[m[1]] || null;
      push({ type: 'mmforecast', lid, key: m[2], source: 'bbm-matchup-monster', observedAt: v.ts || null, effectiveAt: v.start || m[2], completeness: lid ? 'complete' : 'partial', reason: lid ? null : 'league-unmatched',
        payload: { start: v.start, end: v.end, t1: v.t1 || null, t2: v.t2 || null, me: v.me || null, opp: v.opp || null, cats: v.cats || [], bbmWin: v.bbmWin, totals: v.totals || null,
          sides: [0, 1].map(sd => (v.players || []).filter(p => p.side === sd && p.type !== 'fa').map(p => p.name).sort()), // roster signature per Matchup Monster side (which is yours: t1/t2)
          yahoo: yahooIds(all, m[1], v), planned: v.planned ? { ts: v.planned.ts || null, changed: v.planned.changed != null ? v.planned.changed : null } : null, src: v.src || null } }); }
    // the old Sixth Man week model's forecasts (retired 29 Nov): kept, labelled legacy, never a native forecast
    else if ((m = k.match(/^lgfc:(\d+):(\d{4}-\d\d-\d\d)$/))) push({ type: 'legacyforecast', lid: m[1], key: m[2], source: 'sixthman-legacy-model', provenance: 'legacy', observedAt: v.ts || null, effectiveAt: m[2], completeness: 'partial', reason: 'legacy-model', payload: v });
    else if ((m = k.match(/^pjlog:(\d+):(\d{4}-\d\d-\d\d)$/))) push({ type: 'projlog', lid: m[1], key: m[2], source: 'bbm-next-and-yahoo-next7', observedAt: v.ts || null, effectiveAt: m[2], payload: v });
    // the legacy advice log (first record a day): imported as legacy/partial, never given decision-time fields it never had
    else if ((m = k.match(/^advlog:(\d+)$/))) ((v.log) || []).forEach((e, i) => push({ type: 'legacyadvice', lid: m[1], key: e.day + '#' + i, source: 'sixthman-advlog-v' + (v.v || 1), provenance: 'legacy',
      observedAt: null, effectiveAt: e.day, completeness: 'partial', reason: 'legacy-no-decision-time-snapshot', payload: e }));
    // roster as Yahoo shows it (one per day, a revision per change)
    else if ((m = k.match(/^yr:(\d+)$/)) && v.rows) push({ type: 'roster', lid: m[1], key: v.date || 'undated', source: 'yahoo-team-page', observedAt: null, effectiveAt: v.date || null,
      payload: { date: v.date || null, tid: v.tid || null, week: v.week != null ? v.week : null, weekStart: v.weekStart || null, weekEnd: v.weekEnd || null, oppTid: v.oppTid || null,
        rows: v.rows.map(luRow), empty: v.empty || [], adds: v.adds || null, il: v.il || null, illegal: v.illegal || null } });
    else if ((m = k.match(/^ywk:(\d+)$/)) && v.days) push({ type: 'weeklog', lid: m[1], key: 'days', source: 'yahoo-team-page-week', observedAt: v.ts || null, payload: { days: v.days } });
    else if ((m = k.match(/^ysetp:(\d+)$/))) { const p = Object.assign({}, v); delete p.ts; push({ type: 'rules', lid: m[1], key: 'settings', source: 'yahoo-league-settings', observedAt: v.ts || null, payload: p }); }
    else if ((m = k.match(/^sset:(.+)$/))) { const lid = byName[m[1]] || null; push({ type: 'ownersettings', lid, key: lid ? 'sset' : 'sset:' + m[1], source: 'owner', observedAt: null, completeness: lid ? 'complete' : 'partial', reason: lid ? null : 'league-unmatched', payload: v }); }
    // the NBA schedule (bundled or refreshed): which teams play which days, known before any lineup locks
    else if (k === 'nbasched' && v.by) push({ type: 'nbaschedule', lid: null, key: v.season || 'season', source: v.src === 'nba' ? 'nba-schedule' : 'bundled-schedule', observedAt: v.ts || null, payload: { season: v.season || null, by: v.by } });
    // Basketball Monster's free-agent lists as read (which free agents it listed, per drop): when a player was first seen available
    else if ((m = k.match(/^bbmfa:(\d+)$/)) && v.by) push({ type: 'fapool', lid: m[1], key: 'ros', source: 'bbm-find-free-agents', observedAt: v.ts || null,
      payload: { adds: [...new Set(Object.values(v.by).flat().filter(Boolean).map(r => String(r.id)))].sort(), drops: Object.keys(v.by).sort() } });
    else if ((m = k.match(/^ysched:(\d+)$/)) && v.weeks) push({ type: 'schedule', lid: m[1], key: 'pairs', source: 'yahoo-schedule', observedAt: v.ts || null, payload: { weeks: v.weeks } });
    // transactions: each row is its own record. Yahoo's 'when' text has no year or time zone: kept raw, the parsed date marked as such
    // (txall, the whole season's list, fills in moves the short list had already dropped: only from your first recorded lineup on, 16 Dec)
    else if ((m = k.match(/^tx(?:all)?:(\d+)$/))) { const from = k.startsWith('txall') ? Object.keys(all['ylu:' + m[1]] || {}).sort()[0] || '9999' : ''; (v.rows || []).filter(r => !from || String(r.date) >= from).forEach(r => { const id = [r.tid, r.pid || r.players[0], r.add ? 'add' : r.drop ? 'drop' : 'other', r.date, r.mins].join('/');
        push({ type: 'transaction', lid: m[1], key: id, source: 'yahoo-transactions-page', sourceRecordId: null, observedAt: v.ts || null, effectiveAt: null,
          completeness: 'partial', reason: 'effective-date-from-roster-history', payload: { tid: r.tid, pid: r.pid || null, name: (r.players || [])[0] || null, kind: r.add ? 'add' : r.drop ? 'drop' : 'other', listedDate: r.date, mins: r.mins, when: r.when, how: r.src || '' } }); });
      (v.trades || []).filter(t => !from || String(t.date) >= from).forEach(t => push({ type: 'trade', lid: m[1], key: [t.date, t.mins, (t.players || []).map(p => p.pid).join('+')].join('/'), source: 'yahoo-transactions-page', observedAt: v.ts || null,
        completeness: 'partial', reason: 'effective-date-from-roster-history', payload: { tids: t.tids || [], players: t.players || [], listedDate: t.date, mins: t.mins, when: t.when } })); }
    else if ((m = k.match(/^yoffers:(\d+)$/))) ((v.rows) || []).forEach(o => push({ type: 'offer', lid: m[1], key: String(o.trid || o.id || hash(o)), source: 'yahoo-trade-offer-page', observedAt: v.ts || null, payload: o }));
    // Basketball Monster's Analyze Trade answers (Trade Monster), as saved by the sync
    else if ((m = k.match(/^tmx:(\d+)$/)) && v && typeof v === 'object') Object.entries(v).forEach(([q, a]) => { if (a && typeof a === 'object' && a.ts) push({ type: 'tradeanswer', lid: m[1], key: q, source: 'bbm-analyze-trade', observedAt: a.ts, payload: a }); });
    else if ((m = k.match(/^plan:(.+)$/)) && v.days) { const lid = byName[m[1]] || null; push({ type: 'plan', lid, key: (v.days[0] || {}).date || 'undated', source: 'sixthman-plan', observedAt: v.ts || null, completeness: lid ? 'complete' : 'partial', payload: { days: v.days, moves: v.moves || [] } }); }
    // a lineup Set run: what was asked and what Yahoo confirmed (auto: the automatic lineup, not you)
    else if (k === 'yWeek' && v.id && v.done) push({ type: 'lineupresult', lid: v.lid || null, key: String(v.id), source: 'sixthman-set-lineups', observedAt: v.id, payload: { days: v.days || [], results: v.results || [], err: v.err || null, retry: !!v.retry && !v.auto, auto: !!v.auto } });
  });
  return out;
}
// which logical records a live store key feeds (mmw/sset/plan need the roster reads to find their league id); used by the cleanup gate
function recordKeysFor(storeKey, value, all) {
  const ctx = Object.fromEntries(Object.entries(all || {}).filter(([k]) => k.startsWith('yr:') && k !== storeKey));
  return extract(Object.assign(ctx, { [storeKey]: value })).filter(r => storeKey.startsWith('yr:') || r.type !== 'roster')
    .map(r => ({ k: keyOf(r.type, r.lid, r.key), h: hash(r.payload), effectiveAt: r.effectiveAt }));
}

// ---- storage adapters: IndexedDB in the add-on, memory for tests and the offline report ----
function memAdapter(seed, opt) { const M = new Map(Object.entries(seed || {})); opt = opt || {};
  return { kind: 'memory', M, async get(keys) { const o = {}; (Array.isArray(keys) ? keys : [keys]).forEach(k => { if (M.has(k)) o[k] = JSON.parse(JSON.stringify(M.get(k))); }); return o; },
    async set(obj) { if (opt.failSet && opt.failSet(obj)) throw new Error('QuotaExceededError: simulated'); Object.entries(obj).forEach(([k, v]) => M.set(k, JSON.parse(JSON.stringify(v)))); },
    async remove(keys) { [].concat(keys).forEach(k => M.delete(k)); },
    async keys(prefix) { return [...M.keys()].filter(k => k.startsWith(prefix || '')).sort(); },
    async bytes() { let n = 0; M.forEach((v, k) => { n += k.length + JSON.stringify(v).length; }); return n; } };
}
function idbAdapter(name) { name = name || 'sixthman-evidence'; let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = (mode, fn) => db().then(d => new Promise((res, rej) => { let t; try { t = d.transaction('kv', mode, { durability: 'strict' }); } catch (e) { t = d.transaction('kv', mode); }
    const s = t.objectStore('kv'); const out = fn(s); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('archive write aborted')); }));
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return { kind: 'indexeddb',
    async get(keys) { const L = [].concat(keys); const o = {}; await run('readonly', s => L.forEach(k => { const r = s.get(k); r.onsuccess = () => { if (r.result !== undefined) o[k] = r.result; }; })); return o; },
    async set(obj) { await run('readwrite', s => Object.entries(obj).forEach(([k, v]) => s.put(v, k))); },
    async remove(keys) { await run('readwrite', s => [].concat(keys).forEach(k => s.delete(k))); },
    async keys(prefix) { const d = await db(); const t = d.transaction('kv', 'readonly'); const s = t.objectStore('kv'); prefix = prefix || '';
      return req(prefix ? s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '￿')) : s.getAllKeys()); },
    async bytes() { const ks = await this.keys(''); let n = 0; for (let i = 0; i < ks.length; i += 200) { const o = await this.get(ks.slice(i, i + 200)); Object.entries(o).forEach(([k, v]) => { n += k.length + JSON.stringify(v).length; }); } return n; } };
}

// ---- the archive ----
function Archive(adapter, ctx0) {
  const ctx = () => Object.assign({ now: Date.now(), appVersion: null, buildId: null }, typeof ctx0 === 'function' ? ctx0() : ctx0 || {});
  async function meta() { const o = await adapter.get(META); return o[META] || { schemaVersion: SCHEMA, created: Date.now(), seq: 0, migrations: [], mirrorSeq: 0 }; }
  // append records; same content = no new revision (idempotent). Returns what changed, verified by reading back.
  async function putNow(records) {
    if (!records.length) return { added: [], same: 0, verified: true };
    const c = ctx(); const m = await meta(); const keys = [...new Set(records.map(r => keyOf(r.type, r.lid, r.key)))];
    const cur = {}; for (let i = 0; i < keys.length; i += 300) Object.assign(cur, await adapter.get(keys.slice(i, i + 300)));
    const changed = {}; const added = []; let same = 0;
    records.forEach(r => { const k = keyOf(r.type, r.lid, r.key); const doc = changed[k] || cur[k] || { type: r.type, lid: r.lid || null, key: r.key, revs: [] };
      const last = doc.revs[doc.revs.length - 1]; const h = hash(r.payload);
      if (last && last.hash === h) { same++; return; } // unchanged since the newest revision: nothing new (idempotent)
      const e = envelope(r, c, last); e.seq = ++m.seq; doc.revs = doc.revs.concat([e]); changed[k] = doc; added.push({ k, e }); });
    if (!added.length) return { added, same, verified: true };
    await adapter.set(Object.assign({}, changed, { [META]: m }));
    // durable-write check: read back and compare the newest hash of every changed record
    const back = {}; const ck = Object.keys(changed); for (let i = 0; i < ck.length; i += 300) Object.assign(back, await adapter.get(ck.slice(i, i + 300)));
    const verified = ck.every(k => { const d = back[k]; const want = changed[k].revs[changed[k].revs.length - 1].hash; return d && d.revs && d.revs[d.revs.length - 1].hash === want; });
    if (!verified) throw new Error('archive read-back did not match');
    return { added, same, verified };
  }
  async function ingest(all) { const recs = extract(all); return put(recs); }
  // the cleanup gate: before tidy removes an operational copy, the archive must already hold identical content for it
  async function covers(storeKey, value, all) {
    const want = recordKeysFor(storeKey, value, all); if (!want.length) return false;
    const got = await adapter.get([...new Set(want.map(w => w.k))]);
    return want.every(w => { const d = got[w.k]; return !!(d && d.revs.some(x => x.hash === w.h)); });
  }
  async function coversLineupDate(lid, date, day) { const k = keyOf('lineup', lid, date); const d = (await adapter.get(k))[k]; if (!d) return false;
    const h = hash({ date, final: !!day.final, rows: (day.rows || []).map(luRow), empty: day.empty || [] }); return d.revs.some(x => x.hash === h); }
  async function all(type, lid) { const ks = await adapter.keys(P + (type ? type + ':' + (lid === undefined ? '' : (lid || '*') + ':') : '')); const out = [];
    for (let i = 0; i < ks.length; i += 200) { const o = await adapter.get(ks.slice(i, i + 200)); ks.slice(i, i + 200).forEach(k => o[k] && out.push(o[k])); } return out; }
  const latest = d => d.revs[d.revs.length - 1];
  // schema migrations: v0 (a bare envelope stored without a revs list, from early builds/tests) -> v1
  async function migrate() { const m = await meta(); const ks = await adapter.keys(P); let n = 0;
    for (let i = 0; i < ks.length; i += 200) { const o = await adapter.get(ks.slice(i, i + 200)); const up = {};
      Object.entries(o).forEach(([k, d]) => { if (d && !d.revs && d.payload !== undefined) { const e = Object.assign({ schemaVersion: 1, revisionOf: null, seq: null, hash: hash(d.payload) }, d); e.schemaVersion = 1; up[k] = { type: e.type, lid: e.leagueId || null, key: k.split(':').slice(3).join(':'), revs: [e] }; n++; } });
      if (Object.keys(up).length) await adapter.set(up); }
    if (n) { m.migrations = (m.migrations || []).concat([{ from: 0, to: 1, at: Date.now(), records: n }]); await adapter.set({ [META]: m }); }
    return n; }
  // export / restore: records only (no sign-ins, no raw browser storage), original timestamps and revision lineage kept
  async function exportAll() { const m = await meta(); return { format: 'sixthman-evidence', schemaVersion: SCHEMA, exportedAt: new Date().toISOString(), meta: { created: m.created, seq: m.seq, migrations: m.migrations }, records: await all() }; }
  async function importAll(data) { if (!data || data.format !== 'sixthman-evidence' || !Array.isArray(data.records)) throw new Error('not a Sixth Man evidence export');
    const m = await meta(); let added = 0, same = 0; const docs = data.records.filter(d => d && d.type && Array.isArray(d.revs) && !SECRET.test(d.type));
    for (let i = 0; i < docs.length; i += 200) { const part = docs.slice(i, i + 200); const ks = part.map(d => keyOf(d.type, d.lid, d.key)); const cur = await adapter.get(ks); const up = {};
      part.forEach((d, j) => { const k = ks[j]; const doc = up[k] || cur[k] || { type: d.type, lid: d.lid || null, key: d.key, revs: [] }; const have = new Set(doc.revs.map(x => x.recordId));
        d.revs.forEach(e => { if (have.has(e.recordId)) { same++; return; } const e2 = Object.assign({}, e, { seq: ++m.seq }); doc.revs = doc.revs.concat([e2]).sort((a, b) => (a.ingestedAt || 0) - (b.ingestedAt || 0)); have.add(e.recordId); added++; });
        up[k] = doc; });
      await adapter.set(Object.assign(up, { [META]: m })); }
    return { added, same }; }
  // revisions not yet copied to the PC file (mirror), oldest first
  async function since(seq) { const out = []; (await all()).forEach(d => d.revs.forEach(e => { if ((e.seq || 0) > seq) out.push({ type: d.type, lid: d.lid, key: d.key, e }); })); return out.sort((a, b) => a.e.seq - b.e.seq); }
  async function setMetaNow(patch) { const m = await meta(); await adapter.set({ [META]: Object.assign(m, patch) }); return m; }
  // one write at a time: a save and the PC copy overlapping rolled the sequence number back, and later records were never copied (15 Dec)
  let turn = Promise.resolve(); const inTurn = fn => (...a) => { const p = turn.then(() => fn(...a)); turn = p.catch(() => {}); return p; };
  const put = inTurn(putNow), setMeta = inTurn(setMetaNow);
  return { put, ingest, covers, coversLineupDate, all, latest, meta, setMeta, migrate, exportAll, importAll, since, adapter };
}

// ---- evidence health: expected vs observed per league / date / type, with missing reasons. Unknown denominator = unknown ----
const addDay = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
function coverage(docs, opt) { opt = opt || {}; const today = opt.today; const byType = {}; docs.forEach(d => { (byType[d.type] = byType[d.type] || []).push(d); });
  const latest = d => d.revs[d.revs.length - 1];
  const leagues = [...new Set(docs.map(d => d.lid).filter(Boolean))].sort();
  const dayStats = new Set((byType.daystats || []).map(d => d.key));
  const seasonStart = opt.seasonStart || null; const out = { asOf: today, seasonStart, leagues: {}, global: {} };
  const dates = (a, b) => { const L = []; if (!a || !b) return L; for (let d = a; d <= b; d = addDay(d, 1)) L.push(d); return L; };
  const yesterday = today ? addDay(today, -1) : null;
  out.global.daystats = (() => { const exp = dates(seasonStart, yesterday); const obs = exp.filter(d => dayStats.has(d));
    return { expected: seasonStart ? exp.length : null, observed: obs.length, firstObserved: [...dayStats].sort()[0] || null,
      missing: exp.filter(d => !dayStats.has(d)).map(d => ({ date: d, reason: [...dayStats].sort()[0] && d < [...dayStats].sort()[0] ? 'before-first-capture-or-deleted-by-retention' : 'not-captured' })) }; })();
  leagues.forEach(lid => { const L = {}; const of = t => (byType[t] || []).filter(d => d.lid === lid);
    const lu = of('lineup'); const luFinal = new Set(lu.filter(d => latest(d).payload.final).map(d => d.key)); const luAny = new Set(lu.map(d => d.key));
    const first = [...luAny].sort()[0] || null; const exp = dates(seasonStart, yesterday);
    L.finalLineups = { expected: seasonStart ? exp.length : null, observed: exp.filter(d => luFinal.has(d)).length, firstObserved: first,
      missing: exp.filter(d => !luFinal.has(d)).map(d => ({ date: d, reason: luAny.has(d) ? 'only-pre-final-read' : first && d < first ? 'before-first-capture-or-deleted-by-retention' : 'not-captured' })) };
    const mu = of('matchup'); const curWeek = opt.currentWeek && opt.currentWeek[lid];
    const doneWeeks = mu.filter(d => latest(d).completeness === 'complete').map(d => +d.key);
    L.matchups = { expected: curWeek ? curWeek - 1 : null, observed: doneWeeks.length, weeks: doneWeeks.sort((a, b) => a - b),
      missing: curWeek ? Array.from({ length: curWeek - 1 }, (_, i) => i + 1).filter(w => !doneWeeks.includes(w)).map(w => ({ week: w, reason: mu.some(d => +d.key === w) ? 'incomplete' : 'not-captured' })) : [],
      lateCorrections: mu.filter(d => d.revs.length > 1 && d.revs.slice(0, -1).some(e => e.completeness === 'complete')).map(d => +d.key) };
    const fc = of('mmforecast'); L.forecasts = { expected: curWeek || null, observedWeeks: fc.map(d => d.key).sort(), snapshots: fc.reduce((n, d) => n + d.revs.length, 0),
      note: 'Matchup Monster weeks before the first capture were removed by the 14-day retention before the archive existed' };
    L.transactions = { expected: null, observed: of('transaction').length, note: 'Yahoo lists recent moves only: the denominator is unknown' };
    L.trades = { observed: of('trade').length }; L.offers = { observed: of('offer').length };
    L.rosters = { observed: of('roster').reduce((n, d) => n + d.revs.length, 0) };
    L.legacyAdvice = { observed: of('legacyadvice').length, note: 'legacy, partial: no decision-time candidate snapshot' };
    L.candidateSnapshots = { observed: of('candidates').reduce((n, d) => n + d.revs.length, 0) };
    L.decisionEvents = { observed: of('event').length };
    out.leagues[lid] = L; });
  out.global.archive = { records: docs.length, revisions: docs.reduce((n, d) => n + d.revs.length, 0) };
  return out;
}

// ---- the add-on's own archive (background page and add-on pages only; the phone page and node tests have none) ----
let LOCAL = null;
function local() {
  if (LOCAL) return LOCAL;
  if (typeof indexedDB === 'undefined' || typeof location === 'undefined' || location.protocol !== 'moz-extension:' || !(root.browser && root.browser.runtime)) return null;
  LOCAL = Archive(idbAdapter(), () => ({ appVersion: root.browser.runtime.getManifest().version })); return LOCAL;
}
// after every sync (background): copy what the sync read into the archive. Never throws, never blocks the sync's own work.
async function afterSync(all, put, AR) { AR = AR || local(); if (!AR) return null; const t0 = Date.now(); let h;
  try { const r = await AR.ingest(all); h = { ts: Date.now(), ok: true, added: r.added.length, ms: Date.now() - t0 }; }
  catch (e) { h = { ts: Date.now(), ok: false, err: String((e && e.message) || e) }; }
  try { await put({ evhealth: h }); } catch (e) { /* the archive keeps its own state */ }
  return h; }
// a private second copy on this PC: new revisions go to the local phone server (127.0.0.1, tools/phone/server.js), which appends
// them to %LOCALAPPDATA%\fantasy-copilot\evidence\evidence.jsonl. Nothing listening = nothing happens; the cursor waits.
async function mirror(AR, post) { AR = AR || local(); if (!AR) return null; const m = await AR.meta();
  // once a day everything is sent again: the server skips what it has, so a gap (two add-on pages writing at once) never lasts
  const full = Date.now() - (m.mirrorFull || 0) > 864e5; if (!full && (m.seq || 0) <= (m.mirrorSeq || 0)) return { sent: 0 };
  const L = await AR.since(full ? 0 : m.mirrorSeq || 0); let sent = 0;
  const send = post || (body => fetch('http://127.0.0.1:8770/evidence', { method: 'POST', body }).then(r => r.ok, () => false));
  for (let i = 0; i < L.length; i += 400) { const part = L.slice(i, i + 400);
    if (!(await send(JSON.stringify({ revs: part })))) break; sent += part.length; await AR.setMeta({ mirrorSeq: part[part.length - 1].e.seq, mirrorTs: Date.now() }); }
  if (full && sent === L.length) await AR.setMeta({ mirrorFull: Date.now() });
  return { sent }; }
// the PC file (one revision per line) -> an export the archive can import
function fromLines(text) { const docs = {}; String(text || '').split('\n').forEach(line => { if (!line.trim()) return; let x; try { x = JSON.parse(line); } catch (e) { return; }
  if (!x || !x.e || !x.type) return; const k = keyOf(x.type, x.lid, x.key); (docs[k] = docs[k] || { type: x.type, lid: x.lid || null, key: x.key, revs: [] }).revs.push(x.e); });
  return { format: 'sixthman-evidence', schemaVersion: SCHEMA, exportedAt: new Date().toISOString(), records: Object.values(docs) }; }

const EVID = { local, afterSync, mirror, fromLines, SCHEMA, stable, hash, seasonOf, extract, recordKeysFor, keyOf, memAdapter, idbAdapter, Archive, coverage, addDay, SECRET };
if (typeof module !== 'undefined' && module.exports) module.exports = EVID;
root.EVID = EVID;
})(typeof window !== 'undefined' ? window : globalThis);
