import { TEAMS, team, chooseTeam, schedule, merge, leagueSlug, table, details, scoreboard, asItStands, findVideo, searchUrl, leaders, teamRecord, players, seasonStats, competitive, inPlay, liveFeed, matchStats, lineups, venue, espnNews, joinNews, mightSpoil, seasonYear, seasonLabel } from './logic.js?v=4';

const API = 'https://site.api.espn.com/apis', SOCCER = API + '/site/v2/sports/soccer/all';
const TABS = [['results', 'Results'], ['fixtures', 'Fixtures'], ['table', 'Table'], ['stats', 'Stats'], ['news', 'News']];
const WORDS = { W: 'Won', D: 'Drew', L: 'Lost' };
const $ = id => document.getElementById(id);

/** Builds an element. Text always goes in as text, never as markup. */
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}

// Saved on this phone only.
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
chooseTeam(read('norwich-team').key);
// Each club keeps its own list. A new club starts with the other's settings, and a match opened under one club counts as seen for both.
const others = Object.keys(TEAMS).filter(k => k !== team.key).map(read), own = read(team.key), saved = { ...Object.fromEntries(['hide', 'tip', 'view'].map(k => [k, others.find(o => k in o)?.[k]])), ...own };
const state = { hide: saved.hide ?? true, viewed: new Set([own, ...others].flatMap(o => o.viewed || [])), started: !!saved.started, tip: saved.tip ?? true, follow: saved.follow || [], view: saved.view || 'key' };
const save = () => { try { localStorage.setItem(team.key, JSON.stringify({ ...state, viewed: [...state.viewed] })); } catch { /* private browsing */ } };

let tab = 'results', year = seasonYear(), checked = null, ticket = 0;
const now = seasonYear(), memory = new Map();

async function get(url, keepMs) {
  const old = memory.get(url);
  if (old && Date.now() - old.at < keepMs) return old.data;
  const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json(); memory.set(url, { at: Date.now(), data }); return data;
}
const MIN = 6e4;
/** The copy saved by the hourly job, for when ESPN won't answer directly. */
const copy = () => get(team.dir + 'data.json', 10 * MIN);
let live = true;
async function direct(url, keepMs) {
  if (!live) throw new Error('using the saved copy');
  try { return await get(url, keepMs); } catch (e) { if (navigator.onLine) live = false; throw e; }
}
async function games(y) {
  if (y !== now) { const past = (await copy().catch(() => null))?.games[y]; if (past) return past; }
  const urls = y === now ? [`${SOCCER}/teams/${team.id}/schedule`, `${SOCCER}/teams/${team.id}/schedule?fixture=true`] : [`${SOCCER}/teams/${team.id}/schedule?season=${y}`];
  let all;
  const playing = async () => (await copy().catch(() => null))?.games[y]?.filter(g => inPlay(g)) || [];
  try { all = merge(await playing(), ...(await Promise.all(urls.map(u => direct(u, y === now ? 5 * MIN : 1e9)))).map(schedule)); checked = Date.now(); }
  catch (e) {
    all = (await copy()).games[y]; if (!all) throw e;
    checked = await get(team.dir + 'checked.json', 10 * MIN).catch(() => null);
  }
  if (y === now) {
    if (!state.started) { // First visit: only the newest result starts out as unseen.
      all.filter(g => g.done).slice(0, -1).forEach(g => state.viewed.add(g.id)); state.started = true; save();
    }
  }
  return all;
}
const videos = () => get(team.dir + 'videos.json', 10 * MIN).catch(() => []);

const fmt = o => t => new Intl.DateTimeFormat('en-GB', o).format(t);
const full = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), month = fmt({ month: 'long', year: 'numeric' }), clock = fmt({ hour: '2-digit', minute: '2-digit' });
function ago(t) {
  const d = x => { x = new Date(x); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()); }, n = Math.round((d(t) - d(Date.now())) / 864e5);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${n} days` : `${-n} days ago`;
}
const hidden = g => state.hide && g.done && seasonYear(new Date(g.time)) === now && !state.viewed.has(g.id);
const title = g => `${g.home} v ${g.away}`, result = g => `${g.home} ${g.hs}–${g.as} ${g.away}`;
const dots = (...a) => a.filter(Boolean).join('  ·  ');

const watching = g => !state.hide || state.follow.includes(g.id) || state.viewed.has(g.id);
function card(g) {
  const cup = g.cup ? ' cup' : '', name = h('span', { className: 'comp' }, dots(g.league, g.round)), line = (...a) => h('p', { className: 'dim' }, name, ...a.filter(Boolean).map(x => '  ·  ' + x));
  if (inPlay(g)) return h('button', { className: 'card new' + cup, onclick: () => { location.hash = `match-${now}-${g.id}`; } },
    h('div', { className: 'row' }, h('span', { className: 'date' }, `Kick-off ${clock(g.time)}`), h('span', { className: 'pill L' }, g.time > Date.now() ? 'Starting soon' : 'Live')),
    h('h3', {}, title(g)), line('Tap to follow live'));
  const past = seasonYear(new Date(g.time)) !== now;
  if (g.done) {
    const hid = hidden(g);
    return h('button', { className: 'card' + (hid ? ' new' : '') + cup, onclick: () => { location.hash = `match-${year}-${g.id}`; } },
      h('div', { className: 'row' }, h('span', { className: 'date' }, full(g.time)), h('span', { className: 'pill ' + (hid ? 'NEW' : g.outcome) }, hid ? 'New' : WORDS[g.outcome])),
      h('h3', {}, hid ? title(g) : result(g)),
      line(!past && ago(g.time), hid ? 'Tap to see the result' : !past && state.viewed.has(g.id) && '✓ Viewed'));
  }
  const when = g.off ? 'Postponed' : g.time < Date.now() ? 'Waiting for the result' : g.timeKnown ? `${clock(g.time)} your time` : 'Time to be confirmed';
  return h('div', { className: 'card' + cup },
    h('div', { className: 'row' }, h('span', { className: 'date' }, full(g.time)), h('span', { className: 'pill ' + (g.atHome ? 'Home' : '') }, g.atHome ? 'Home' : 'Away')),
    h('h3', {}, title(g)), line(when, ago(g.time)));
}
function byMonth(list) {
  let m; return list.flatMap(g => { const x = month(g.time), head = x !== m; m = x; return head ? [h('h2', {}, x), card(g)] : [card(g)]; });
}

const picker = () => h('label', { className: 'row' }, h('span', { className: 'dim' }, 'Season'),
  h('select', { id: 'season', onchange: e => { year = +e.target.value; render(); } },
    [0, 1, 2, 3, 4].map(n => h('option', { value: now - n, selected: now - n === year }, seasonLabel(now - n) + (n ? '' : ' (current)')))));

/** Shown in place of anything that would give away a result that hasn't been opened yet. */
function spoiler(all, what) {
  const unseen = all.filter(hidden), many = unseen.length > 1;
  return unseen.length ? [h('div', { className: 'card' }, h('h3', {}, 'Hidden to avoid a spoiler'),
    h('p', { className: 'dim' }, `You have ${unseen.length} result${many ? 's' : ''} you haven't looked at yet, and the ${what} would give ${many ? 'them' : 'it'} away.`),
    h('button', { className: 'btn', onclick: () => { unseen.forEach(g => state.viewed.add(g.id)); save(); render(); } }, 'Show anyway and mark as viewed'))] : null;
}
const BOARDS = [['Goals', p => p[2]], ['Assists', p => p[3]], ['Goals and assists', p => p[2] + p[3]], ['Appearances', p => p[1]], ['Shots on target', p => p[4]], ['Yellow cards', p => p[5]], ['Red cards', p => p[6]], ['Goalkeeper saves', p => p[7]]];
/** The saved totals, plus any newer matches read straight from ESPN, since the saved copy can be hours old. */
async function stats(all) {
  const base = (await copy()).stats?.[year]; if (!base?.ids || year !== now) return base;
  const have = new Set(base.ids), sheets = {};
  const missing = all.filter(g => competitive(g) && !have.has(g.id)).slice(-8);
  await Promise.all(missing.map(async g => { try { sheets[g.id] = players(await direct(`${SOCCER}/summary?event=${g.id}`, 5 * MIN)); } catch (e) { console.warn(e); } }));
  return seasonStats(missing, sheets, base);
}
function board([name, value], list) {
  const rows = leaders(list, value), top = rows[0]?.n || 1, box = h('div');
  const show = all => box.replaceChildren(...rows.slice(0, all ? undefined : 5).map(r => h('div', { className: 'stat' + (r.place === 1 ? ' first' : '') },
    h('span', { className: 'dim' }, String(r.place)), h('span', {}, r.name, h('i', { style: `width:${Math.round(r.n / top * 100)}%` })), h('b', {}, String(r.n)))),
    ...(rows.length > 5 ? [h('button', { className: 'link', onclick: () => show(!all) }, all ? 'Show top 5' : `Show all ${rows.length}`)] : []));
  show(false);
  return rows.length ? h('section', { className: 'card' }, h('h3', {}, name), box) : null;
}

const VIEWS = {
  async results() {
    const all = await games(year), list = all.filter(g => g.done).reverse(), current = year === now;
    return [
      ...(current ? all.filter(g => inPlay(g)).map(card) : []),
      current && h('div', { className: 'row' }, h('span', { className: 'dim' }, checked ? `Updated ${ago(checked).toLowerCase()} at ${clock(checked)}` : 'Showing saved results'), h('button', { className: 'link', onclick: () => { memory.clear(); live = true; render(); } }, 'Check now')),
      current && h('label', { className: 'row' }, 'Hide new scores until I open them',
        h('input', { type: 'checkbox', id: 'hide', checked: state.hide, onchange: e => { state.hide = e.target.checked; save(); render(); } })),
      ...(list.length ? byMonth(list) : [h('p', { className: 'dim' }, 'No results yet this season.')])];
  },
  async fixtures() {
    const all = await games(now), list = all.filter(g => !g.done && g.time > Date.now() - 4 * 36e5), cups = all.filter(g => g.cup && g.done).reverse();
    return [h('p', { className: 'key' }, h('span', {}, 'League'), h('span', { className: 'cup' }, 'Cup')),
      ...(list.length ? byMonth(list) : [h('p', { className: 'dim' }, 'No upcoming games listed.')]),
      list.length && !list.some(g => g.cup) && h('p', { className: 'dim' }, 'No cup games are scheduled at the moment. They will appear here in blue.'),
      ...(cups.length ? [h('h2', { className: 'cup' }, 'Cup games played this season'), ...cups.map(card)] : [])];
  },
  async table() {
    const all = await games(year), hide = spoiler(all, 'table'); if (hide) return hide;
    if (!peek && all.some(g => inPlay(g) && !watching(g))) return [h('div', { className: 'card' }, h('h3', {}, `${team.short} are playing now`),
      h('p', { className: 'dim' }, 'The table may move during the match and give the score away.'), h('button', { className: 'btn', onclick: () => { peek = true; render(); } }, 'Show the table anyway'))];
    const slug = leagueSlug(all), url = `${API}/v2/sports/soccer/${slug}/standings?season=${year}`, league = all.find(g => g.slug === slug)?.league;
    const named = t => t.length === 1 && league ? [{ ...t[0], name: `${league} ${seasonLabel(year)}` }] : t;
    const saved = async () => (await copy()).tables[year], fresh = async () => table(await direct(url, 5 * MIN));
    if (year === now) return liveTable(all, slug, named, await fresh().catch(saved));
    const t = await saved().catch(() => null) || await fresh(); if (!t) throw new Error('no table');
    return named(t).map(tableCard);
  },
  async news() {
    const all = await games(now), jobs = [get(team.dir + 'news.json', 10 * MIN), direct(`${SOCCER}/news?team=${team.id}&limit=30`, 10 * MIN).then(espnNews)];
    const got = await Promise.allSettled(jobs), stories = joinNews(...got.filter(r => r.status === 'fulfilled').map(r => r.value));
    if (got.every(r => r.status === 'rejected')) throw got[0].reason;
    const unseen = all.filter(g => hidden(g) || (inPlay(g) && !watching(g))), risky = newsPeek ? [] : stories.filter(s => mightSpoil(s, unseen)), list = stories.filter(s => !risky.includes(s)).slice(0, 40);
    let day; const at = await get(team.dir + 'checked.json', 10 * MIN).catch(() => null);
    return [h('p', { className: 'dim' }, 'From BBC Sport and ESPN. Stories open on their websites.', at && ` BBC stories last collected ${ago(at).toLowerCase()} at ${clock(at)}.`),
      risky.length && h('div', { className: 'card new' }, h('h3', {}, `${risky.length} newer ${risky.length > 1 ? 'stories' : 'story'} hidden`), h('p', { className: 'dim' }, "Headlines could give away a match you haven't opened yet."),
        h('button', { className: 'btn', onclick: () => { newsPeek = true; render(); } }, 'Show them anyway')),
      ...list.flatMap(s => { const d = full(s.time), head = d !== day; day = d; return [head && h('h2', {}, dots(d, ago(s.time))),
        h('a', { className: 'card story', href: s.url, target: '_blank', rel: 'noopener' }, h('h3', {}, s.title), s.text && h('p', {}, s.text), h('p', { className: 'dim' }, dots(s.source, clock(s.time))))]; }),
      !stories.length && h('p', { className: 'dim' }, 'No news to show right now.')];
  },
  async stats() {
    const all = await games(year), hide = spoiler(all, 'stats'); if (hide) return hide;
    const t = teamRecord(all), s = await stats(all), thin = /^eng\.[45]$/.test(leagueSlug(all)); // ESPN only has goals and appearances that far down
    const fact = (n, label) => h('div', {}, h('b', {}, String(n)), h('span', { className: 'dim' }, label));
    return [h('p', { className: 'dim' }, `${team.title} only, league and cups`),
      h('div', { className: 'card facts' }, fact(t.played, 'Played'), fact(t.W, 'Won'), fact(t.D, 'Drawn'), fact(t.L, 'Lost'), fact(t.scored, 'Scored'), fact(t.conceded, 'Conceded'), fact(t.clean, 'Clean sheets')),
      ...(s?.players.length ? BOARDS.filter(b => !thin || b[0] === 'Goals' || b[0] === 'Appearances').map(b => board(b, s.players)) : [h('p', { className: 'dim' }, 'No player stats for this season yet.')]),
      year !== now && h('p', { className: 'dim' }, thin ? `Only goals and appearances were recorded for most of this ${all.find(g => g.slug === leagueSlug(all)).league} season.` : 'A few older cup matches have no assist or shot numbers.'),
      s && s.matches < t.played && h('p', { className: 'dim' }, `Player stats cover ${s.matches} of ${t.played} matches so far. The rest should follow soon.`)];
  },
};

let peek = false, newsPeek = false, tick = null;
const ICONS = { goal: '⚽', red: '🟥', yellow: '🟨', sub: '🔁', var: '📺', penalty: '❗', break: '⏱' }, EVERY = 30;
/** Home on the left, away on the right, with the chosen club highlighted. */
function statRows(rows, home) {
  const ours = home === team.name;
  return h('div', { className: 'card' }, rows.map(r => {
    const sum = r.home + r.away, left = sum ? r.home / sum * 100 : 50, v = n => n + r.unit;
    return h('div', { className: 'versus' }, h('div', { className: 'row' }, h('b', { className: ours ? 'us' : '' }, v(r.home)), h('span', {}, r.label), h('b', { className: ours ? '' : 'us' }, v(r.away))),
      h('div', { className: 'split', 'aria-hidden': 'true' }, h('i', { className: ours && sum ? 'us' : '', style: `width:${left}%` }), h('i', { className: !ours && sum ? 'us' : '', style: `width:${100 - left}%` })));
  }));
}
function lineupCards(json) {
  const marks = p => [p.goals ? '⚽'.repeat(p.goals) : '', p.yellow && '🟨', p.red && '🟥'].filter(Boolean).join(' ');
  const row = p => h('div', { className: 'player' }, h('b', {}, p.number), h('span', {}, p.name, marks(p) && ` ${marks(p)}`,
    p.on && h('small', {}, `On ${p.on.time}${p.on.for ? ` for ${p.on.for}` : ''}`)), p.off && h('small', {}, `Off ${p.off.time}`));
  const pitch = t => h('div', { className: 'pitch' + (t.us ? ' ours' : '') }, t.pitch.map(({ player: p, x, y }) => h('div', { className: 'spot' + (p.place === 1 ? ' keeper' : ''), style: `left:${x}%;bottom:${3 + y * .82}%` },
    h('b', { className: 'shirt' }, p.number), h('span', { className: (p.label || p.short).length > 9 ? 'long' : '' }, p.label || p.short), h('small', {}, [marks(p), p.off && `↓${p.off.time}`].filter(Boolean).join(' ')))));
  return lineups(json).map(t => h('section', { className: 'card' }, h('div', { className: 'row' }, h('h3', { className: t.us ? 'us' : '' }, t.team), t.formation && h('span', { className: 'pill' }, t.formation)),
    t.pitch ? pitch(t) : t.lines.map(l => [h('p', { className: 'group' }, l.name), ...l.players.map(row)]).flat(),
    t.used.length ? [h('p', { className: 'group' }, 'Substitutes used'), ...t.used.map(row)] : [],
    t.unused.length ? [h('p', { className: 'group' }, t.used.length ? 'Unused substitutes' : 'Substitutes'), h('p', { className: 'dim' }, t.unused.map(p => p.name).join(', '))] : []));
}
/** The Key moments / Everything / Stats / Line-ups buttons and whichever is chosen. Newest first while playing, in order afterwards. */
function matchViews(json, feed, view, choose) {
  const chip = (id, text) => h('button', { className: 'chip' + (view === id ? ' on' : ''), 'aria-pressed': String(view === id), onclick: () => choose(id) }, text);
  const chips = h('div', { className: 'chips' }, chip('key', 'Key moments'), chip('all', 'Everything'), chip('stats', 'Stats'), chip('teams', 'Line-ups'));
  if (view === 'teams') {
    const cards = lineupCards(json); return [chips, ...(cards.length ? cards : [h('p', { className: 'dim' }, feed.state === 'pre' ? 'Line-ups usually appear about an hour before kick-off.' : 'No line-ups available for this match.')])];
  }
  if (view === 'stats') {
    const rows = matchStats(json);
    return [chips, rows.length ? h('div', { className: 'row names' }, h('span', {}, feed.home), h('span', {}, feed.away)) : null,
      rows.length ? statRows(rows, feed.home) : h('p', { className: 'dim' }, feed.state === 'pre' ? 'Stats will appear here once the match starts.' : 'No stats available for this match.')].filter(Boolean);
  }
  const lines = feed.lines.filter(l => view === 'all' || l.kind); if (feed.finished) lines.reverse();
  return [chips, ...(lines.length ? lines.map(l => h('div', { className: 'line ' + l.kind + (l.us ? ' ours' : '') }, h('b', {}, l.time), h('span', {}, (ICONS[l.kind] ? ICONS[l.kind] + ' ' : '') + l.text)))
    : [h('p', { className: 'dim' }, feed.state === 'pre' ? 'Updates will appear here from kick-off.' : feed.finished ? 'No written updates for this match.' : 'No key moments yet.')])];
}
function tableCard({ name, rows }) {
  let zone = ''; const live = rows.some(r => r.game);
  return h('div', { className: 'card' }, h('div', { className: 'row' }, h('h3', {}, name), live && h('span', { className: 'pill L' }, 'As it stands')), h('table', {},
    h('thead', {}, h('tr', {}, ['', 'Team', 'P', 'W', 'D', 'L', 'GD', 'Pts'].map(x => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, rows.flatMap(r => {
      const line = r.zone.toLowerCase() !== zone && h('tr', { className: 'zone' }, h('td', { colSpan: 8 }, r.zone || 'Rest of the table')); zone = r.zone.toLowerCase();
      const up = live ? r.was - r.rank : 0, n = Math.abs(up), move = up !== 0 && h('small', { className: up > 0 ? 'up' : 'down', role: 'img', 'aria-label': `${up > 0 ? 'up' : 'down'} ${n} place${n > 1 ? 's' : ''}` }, `${up > 0 ? '▲' : '▼'}${n}`);
      return [line, h('tr', { className: r.us ? 'us' : '' }, h('td', {}, String(r.rank)), h('td', {}, r.team, move && ' ', move, r.game && h('small', { className: 'playing' + (r.game.on ? ' on' : '') }, `${r.game.text}  ·  ${r.game.clock}`)), r.cols.map(c => h('td', {}, c ?? '')))];
    }))));
}
/** This season's table, moving with the scores while matches are played. */
function liveTable(all, slug, named, tables) {
  const mine = ticket, box = h('div'), status = h('p', { className: 'dim' }), secs = fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }); let timer, was = false, counts = null;
  if (!tables) throw new Error('no table');
  const draw = (games = []) => { const t = named(tables).map(x => ({ ...x, rows: asItStands(x.rows, games, counts) })); box.replaceChildren(...t.map(tableCard)); return t.some(x => x.rows.some(r => r.game)); };
  const ask = async u => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
  const load = async () => {
    clearTimeout(timer); if (mine !== ticket) { if (tick === load) tick = null; return; }
    if (document.hidden) return; // picks up again when the app is reopened
    if (!peek && all.some(g => inPlay(g) && !watching(g))) return render(); // our match has started and isn't being followed
    try {
      counts ??= (await copy().catch(() => null))?.counts || null;
      const [s, t] = await Promise.all([ask(`${API}/site/v2/sports/soccer/${slug}/scoreboard`), ask(`${API}/v2/sports/soccer/${slug}/standings?season=${now}`)]); if (mine !== ticket) return;
      const games = scoreboard(s), fresh = table(t); if (fresh.length) tables = fresh;
      // The score of a finished match has been on show here, so it's no longer a surprise.
      for (const g of games) if (g.done && all.some(x => x.id === g.id && !x.done) && !state.viewed.has(g.id)) { state.viewed.add(g.id); state.follow = state.follow.filter(x => x !== g.id); save(); memory.clear(); }
      const moved = draw(games), on = games.some(g => g.on); was = on || games.some(g => !g.done && Math.abs(g.time - Date.now()) < 10 * MIN);
      status.textContent = on ? `Live: moves with every score in the division. Updated at ${secs(Date.now())}, checks every ${EVERY} seconds.` : moved ? `Includes results that ESPN's table hasn't counted yet. Updated at ${secs(Date.now())}.` : `Updated at ${clock(Date.now())}. Moves live while matches are being played.`;
      if (moved && !on) was = true;
    } catch (e) { console.warn(e); if (mine !== ticket) return; status.textContent = was ? "Can't get updates right now, so this may be out of date. Still trying." : "Live scores aren't available right now, so this is the last table we have."; }
    clearTimeout(timer); timer = setTimeout(load, was ? EVERY * 1000 : 5 * MIN);
  };
  draw(); status.textContent = 'Checking for live scores…'; tick = load; load();
  return [status, box];
}
/** Score and written commentary, refreshed while the page is open. */
function liveView(g, mine) {
  const box = h('div'), status = h('p', { className: 'dim' }, 'Loading the live feed…'), again = h('div'); let feed = null, json = null, timer;
  const draw = () => {
    box.replaceChildren(
      h('div', { className: 'card score' }, h('p', { className: 'date' }, feed.clock), h('div', { className: 'sides' }, h('span', {}, feed.home), h('b', { 'aria-live': 'polite' }, feed.state === 'pre' ? 'v' : `${feed.hs}–${feed.as}`), h('span', {}, feed.away)), feed.pens && h('p', {}, feed.pens)),
      ...matchViews(json, feed, state.view, v => { state.view = v; save(); draw(); }));
  };
  const load = async () => {
    clearTimeout(timer); if (mine !== ticket) { if (tick === load) tick = null; return; }
    if (document.hidden) return; // picks up again when the app is reopened
    try {
      const r = await fetch(`${SOCCER}/summary?event=${g.id}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json(), next = liveFeed(data); if (mine !== ticket) return;
      feed = next; json = data; draw(); again.replaceChildren();
      if (feed.state === 'post') {
        if (feed.finished) { state.viewed.add(g.id); state.follow = state.follow.filter(x => x !== g.id); save(); }
        status.textContent = 'This match has finished.'; memory.clear(); tick = null; return;
      }
      status.textContent = `Updated at ${fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' })(Date.now())}. Checks every ${EVERY} seconds.`;
    } catch (e) {
      console.warn(e); if (mine !== ticket) return;
      status.textContent = feed ? "Can't get updates right now, so this may be out of date. Still trying." : "Live updates aren't available on this phone right now. Still trying.";
      again.replaceChildren(h('button', { className: 'btn alt', onclick: load }, 'Try now'));
    }
    clearTimeout(timer); timer = setTimeout(load, EVERY * 1000);
  };
  tick = load; load();
  return [status, again, box];
}

async function match(y, id) {
  const mine = ticket;
  const g = (await games(y)).find(x => x.id === id);
  if (!g) return [h('p', {}, 'Match not found.')];
  if (inPlay(g)) {
    const top = [h('p', { className: 'date' }, full(g.time)), h('h3', {}, title(g)), h('p', { className: 'dim' }, dots(`Kick-off ${clock(g.time)} your time`, g.league, g.round))];
    if (watching(g)) return mine === ticket ? [...top, ...liveView(g, mine)] : top;
    return [...top, h('button', { className: 'btn', onclick: () => { state.follow = [g.id]; save(); render(); } }, 'Follow live'),
      h('p', { className: 'dim' }, "This shows the score and written updates as the match is played. If you'd rather wait, leave it and the result will stay hidden until you open it.")];
  }
  const box = h('div'), score = h('div'), v = findVideo(g, await videos());
  const out = (url, text, alt) => h('a', { className: 'btn' + (alt ? ' alt' : ''), href: url, target: '_blank', rel: 'noopener' }, text);
  if (!v) box.append(...(Date.now() - g.time < 4 * 864e5 ? [h('p', { className: 'dim' }, 'Official highlights not found yet. Check back later.')] : []), out(searchUrl(g), 'Find highlights on the official channel'));
  else if (!v.embed) box.append(out(`https://www.youtube.com/watch?v=${v.id}`, '▶ Watch highlights in YouTube'));
  else box.append(h('button', { className: 'btn', onclick: () => {
    const f = h('iframe', { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?playsinline=1&rel=0&autoplay=1`, title: 'Official highlights', allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', referrerPolicy: 'strict-origin-when-cross-origin' });
    f.allowFullscreen = true; box.replaceChildren(h('div', { className: 'video' }, f), out(`https://www.youtube.com/watch?v=${v.id}`, 'Open in YouTube instead', true));
  } }, '▶ Play highlights'), hidden(g) && h('p', { className: 'dim' }, 'The video title may show the score.'));
  const reveal = async () => {
    state.viewed.add(g.id); save();
    const lines = h('div', {}, h('p', { className: 'dim' }, 'Loading details…')), more = h('div');
    score.replaceChildren(h('div', { className: 'card' }, h('div', { className: 'row' }, h('h3', {}, result(g)), h('span', { className: 'pill ' + g.outcome }, WORDS[g.outcome])), lines), more);
    try {
      const json = await direct(`${SOCCER}/summary?event=${g.id}`, 10 * MIN), feed = liveFeed(json);
      const show = view => more.replaceChildren(h('h2', {}, 'Match round-up'), ...matchViews(json, feed, view, show));
      lines.replaceChildren(...details(json).map(t => h('p', {}, t)), h('p', { className: 'dim' }, dots(...venue(json)))); show('stats'); return;
    } catch (e) { console.warn(e); more.replaceChildren(h('p', { className: 'dim' }, "The full round-up can't be loaded right now."), h('button', { className: 'btn alt', onclick: () => { live = true; reveal(); } }, 'Try again')); }
    try { const d = (await copy()).details[g.id]; if (!d) throw new Error('not saved'); lines.replaceChildren(...d.map(t => h('p', {}, t))); }
    catch { lines.replaceChildren(h('p', { className: 'err' }, "Couldn't load the details. Check your connection.")); }
  };
  if (hidden(g)) score.append(h('button', { className: 'btn alt', onclick: reveal }, 'Show result')); else reveal();
  return [h('p', { className: 'date' }, full(g.time)), h('h3', {}, title(g)), h('p', { className: 'dim' }, dots(`${clock(g.time)} your time`, g.league, g.round, seasonLabel(y))), box, score];
}

/** The club's name, which opens a menu of the others. Changing club reloads the page, so nothing from the last one can linger. */
function teamMenu() {
  const menu = h('div', { className: 'menu', id: 'menu', hidden: true }, Object.values(TEAMS).map(t => h('button', { 'aria-current': t === team ? 'true' : null, 'data-team': t.key, onclick: () => {
    if (t === team) return show(false);
    try { localStorage.setItem('norwich-team', JSON.stringify({ key: t.key })); } catch { /* private browsing */ }
    scrollTo(0, 0); location.reload();
  } }, h('i', { 'aria-hidden': 'true' }), h('span', {}, t.title), t === team && h('b', { 'aria-hidden': 'true' }, '✓'))));
  const button = h('button', { className: 'team', 'aria-expanded': 'false', 'aria-controls': 'menu', 'aria-label': `${team.title}, change team`, onclick: () => show(menu.hidden) }, team.title, h('span', { 'aria-hidden': 'true' }, 'Change ▾'));
  const show = open => { menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
  closeMenu = () => show(false);
  return [h('h1', {}, button), menu];
}
let closeMenu = () => {};
addEventListener('click', e => { if (!$('top').contains(e.target)) closeMenu(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
document.documentElement.dataset.team = team.key; document.title = `${team.short} Round-Up`; document.querySelector('meta[name=theme-color]').content = team.band;

let lastRender = 0;
async function render() {
  lastRender = Date.now();
  const mine = ++ticket, m = location.hash.match(/^#match-(\d{4})-(\d+)$/), hash = location.hash.slice(1).replace(/^cups$/, 'fixtures'); // Cups used to have its own tab
  if (VIEWS[hash]) tab = hash;
  $('top').replaceChildren(...(m ? [h('button', { className: 'link', onclick: () => { location.hash = tab; } }, '‹ Back')] : teamMenu()));
  $('tabs').replaceChildren(...TABS.map(([id, name]) => h('button', { 'aria-current': !m && id === tab ? 'page' : null, onclick: () => { location.hash === '#' + id ? (scrollTo(0, 0), render()) : location.hash = id; } }, name)));
  const seasons = tab !== 'fixtures' && tab !== 'news', fixed = m ? [] : [
    state.tip && !navigator.standalone && /iPhone|iPad/.test(navigator.userAgent) && h('div', { className: 'tip' }, h('b', {}, 'Add this to your Home Screen'),
      h('p', {}, 'Tap the Share button in Safari, then "Add to Home Screen".'), h('button', { className: 'link', onclick: () => { state.tip = false; save(); render(); } }, 'Got it')),
    seasons && picker(), seasons && year !== now && h('p', { className: 'date' }, "You're looking at a past season")].filter(Boolean);
  $('main').replaceChildren(...fixed, h('p', { className: 'dim' }, 'Loading…'));
  let body;
  try { body = await (m ? match(+m[1], m[2]) : VIEWS[tab]()); }
  catch (e) { console.warn(e); body = [h('p', { className: 'err' }, "Couldn't load this. Check your connection and try again."), h('button', { className: 'btn', onclick: render }, 'Try again')]; }
  if (mine === ticket) $('main').replaceChildren(...fixed, ...body.filter(Boolean));
}
addEventListener('hashchange', () => { scrollTo(0, 0); render(); });
// Look for new results when the app is reopened, unless a match (perhaps a playing video) is open.
document.addEventListener('visibilitychange', () => { if (!document.hidden && tick) tick(); if (!document.hidden && !location.hash.startsWith('#match-') && Date.now() - lastRender > 5 * MIN) { if (seasonYear() !== now) location.reload(); else render(); } });
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
