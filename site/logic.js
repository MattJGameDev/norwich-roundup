// Reads ESPN's unofficial feeds. No page code here, so it can be tested on its own.
const BBC = 'https://feeds.bbci.co.uk/sport/football/';
/** The clubs in the menu. `name` is ESPN's spelling, `dir` is where the hourly job saves the club's files, and `wider` feeds are filtered by `words`. */
export const TEAMS = {
  norwich: { key: 'norwich', id: '381', name: 'Norwich City', title: 'Norwich City', short: 'Norwich', dir: '', band: '#00753a', words: /norwich|canaries/i,
    channel: 'https://www.youtube.com/@CanariesTV', uploads: 'UULFzdkZv6--BWsUQ9rKUtQ1TQ', feeds: [BBC + 'teams/norwich-city/rss.xml'], wider: [] },
  wrexham: { key: 'wrexham', id: '352', name: 'Wrexham', title: 'Wrexham AFC', short: 'Wrexham', dir: 'wrexham/', band: '#b3141f', words: /wrexham/i,
    channel: 'https://www.youtube.com/@WxmAFCofficial', uploads: 'UULFS7BAYpqOSaYy-pZp6oO4PA', feeds: [BBC + 'teams/wrexham/rss.xml'], wider: [BBC + 'welsh/rss.xml'] },
};
/** The club everything below is about. */
export let team = TEAMS.norwich;
export const chooseTeam = key => (team = Object.hasOwn(TEAMS, key) ? TEAMS[key] : TEAMS.norwich);
const DAY = 864e5;

/** Seasons turn over in August. */
export const seasonYear = (d = new Date()) => d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
export const seasonLabel = y => `${y}–${String((y + 1) % 100).padStart(2, '0')}`;

export function schedule(json) {
  return (json.events || []).flatMap(e => {
    const c = e.competitions?.[0], home = c?.competitors?.find(x => x.homeAway === 'home'), away = c?.competitors?.find(x => x.homeAway === 'away');
    if (!home || !away) return [];
    const atHome = home.team?.id === team.id, us = atHome ? home : away, them = atHome ? away : home;
    const type = c.status?.type || {}, cup = !!e.league?.isTournament, score = x => String(x.score?.displayValue ?? (typeof x.score === 'object' ? '' : x.score ?? ''));
    const off = /POSTPONED|CANCEL/.test(type.name || ''), hs = score(home), as = score(away);
    return [{
      id: String(e.id), time: Date.parse(e.date), timeKnown: c.timeValid !== false, off, atHome, cup,
      done: !!type.completed && !off && hs !== '' && as !== '',
      league: (e.league?.name || '').replace(/^English /, '').replace('League Championship', 'Championship'),
      slug: e.league?.slug || '', round: cup ? e.seasonType?.name || '' : '',
      home: home.team?.displayName || '', away: away.team?.displayName || '', hs, as,
      outcome: us.winner ? 'W' : them.winner ? 'L' : 'D',
      opponent: them.team?.displayName || '', nick: them.team?.nickname || '',
    }];
  });
}
/** Joins lists, dropping repeats, oldest first. */
export const merge = (...lists) => [...new Map(lists.flat().map(g => [g.id, g])).values()].sort((a, b) => a.time - b.time);

const story = (source, title, text, url, time) => ({ source, title: title.trim(), text: text.trim(), url, time });
const usable = s => s.title && Number.isFinite(s.time) && /^https:\/\/([\w-]+\.)*(bbc\.co\.uk|bbc\.com|espn\.com|espn\.co\.uk)\//.test(s.url);
/** Stories from a BBC feed. Audio clips are titled with just the club's name, so those use their description instead. */
export function bbcNews(xml) {
  const plain = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '').replace(/&(quot|lt|gt|amp|apos|#39);/g, (_, x) => ({ quot: '"', lt: '<', gt: '>', amp: '&', apos: "'", '#39': "'" })[x]);
  const pick = (s, tag) => plain(s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '');
  return xml.split('<item>').slice(1).map(i => {
    const name = pick(i, 'title').trim(), text = pick(i, 'description').replace(/\s+/g, ' '), clip = name === team.title && text;
    return story('BBC', clip ? `🎧 ${text}` : name, clip ? '' : text, pick(i, 'link').split('?')[0], Date.parse(pick(i, 'pubDate')));
  }).filter(usable);
}
const about = s => team.words.test(s.title + ' ' + s.text);
/** The club's stories from a feed that covers others too. */
export const onlyOurs = list => list.filter(s => about(s) && !/\bwomen|adran/i.test(s.title + ' ' + s.text));
/** ESPN's stories, keeping only those that mention the club. */
export function espnNews(json) {
  return (json.articles || []).map(a => story('ESPN', a.headline || '', a.description || '', (a.links?.web?.href || '').replace(/^http:/, 'https:'), Date.parse(a.published)))
    .filter(s => usable(s) && about(s));
}
/** Joins lists of stories, dropping repeats, newest first. */
export const joinNews = (...lists) => [...new Map(lists.flat().map(s => [s.url, s])).values()].sort((a, b) => b.time - a.time);
/** Whether a story could give away one of these unopened matches: anything from kick-off until a week later. */
export const mightSpoil = (s, unseen) => unseen.some(g => s.time >= g.time && s.time < g.time + 7 * 864e5);

/** The division the club played in that season. */
export function leagueSlug(games) {
  const n = {};
  for (const g of games) if (!g.cup && g.slug) n[g.slug] = (n[g.slug] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'eng.2';
}

export function table(json) {
  const walk = o => [...(o.standings?.entries?.length ? [{ name: o.name, entries: o.standings.entries }] : []), ...(o.children || []).flatMap(walk)];
  return walk(json).map(({ name, entries }) => ({
    name, rows: entries.map(e => {
      const s = Object.fromEntries((e.stats || []).map(x => [x.name, x.displayValue]));
      return { id: e.team?.id || '', gf: +s.pointsFor || 0, rank: +s.rank || 99, team: e.team?.displayName || '', us: e.team?.id === team.id, zone: e.note?.description || '', cols: [s.gamesPlayed, s.wins, s.ties, s.losses, s.pointDifferential, s.points] };
    }).sort((a, b) => a.rank - b.rank),
  }));
}

/** One division's matches from ESPN's scoreboard, leaving out play-offs because they don't count towards the table. */
export const scoreboard = json => (json.events || []).filter(e => e.season?.slug === 'regular-season').flatMap(e => {
  const c = e.competitions?.[0]?.competitors, type = e.status?.type || {}, side = h => { const x = c?.find(x => x.homeAway === h); return x && { id: x.team?.id, name: x.team?.displayName || '', score: +x.score || 0 }; };
  const home = side('home'), away = side('away'); if (!home || !away) return [];
  return [{ id: String(e.id), time: Date.parse(e.date), year: e.season.year, home, away, done: !!type.completed, on: type.state === 'in', clock: type.detail === 'HT' ? 'Half-time' : type.detail === 'FT' ? 'Full time' : type.detail || '' }];
});
/** How many matches each team had finished, and which ones finished lately: { played: { team id: number }, ids }. */
export function countPlayed(games, now = Date.now()) {
  const played = {}, done = games.filter(g => g.done);
  for (const g of done) for (const t of [g.home, g.away]) played[t.id] = (played[t.id] || 0) + 1;
  return { played, ids: done.filter(g => now - g.time < 4 * DAY).map(g => g.id) };
}
/** ESPN's table only counts finished matches, some time after they end. This adds the scores of any it hasn't counted yet, as if they ended now.
 *  `counts` says how many matches each team should have; without it, only matches still being played are added. */
export function asItStands(rows, games, counts) {
  const later = games.filter(g => g.done && counts && !counts.ids.includes(g.id)), zones = rows.map(r => r.zone);
  const live = rows.map(r => {
    const mine = g => g.home.id === r.id || g.away.id === r.id, due = counts ? (counts.played[r.id] || 0) + later.filter(mine).length : null;
    const g = games.find(g => g.on && mine(g)) || later.find(mine); if (!g) return r;
    let [p, w, d, l, gd, pts] = r.cols.map(Number); if (due !== null && (g.on ? p > due : p >= due)) return r; // already counted
    const [us, them] = g.home.id === r.id ? [g.home, g.away] : [g.away, g.home], diff = us.score - them.score;
    p++; gd += diff; if (diff > 0) { w++; pts += 3; } else if (diff) l++; else { d++; pts++; }
    return { ...r, gf: r.gf + us.score, cols: [p, w, d, l, gd > 0 ? '+' + gd : gd, pts].map(String), game: { on: g.on, clock: g.clock, text: `${us.score}–${them.score} v ${them.name}` } };
  });
  if (!live.some(r => r.game)) return rows;
  return live.sort((a, b) => b.cols[5] - a.cols[5] || b.cols[4] - a.cols[4] || b.gf - a.gf || a.rank - b.rank).map((r, i) => ({ ...r, was: r.rank, rank: i + 1, zone: zones[i] }));
}

export function details(json) {
  const c = json.header?.competitions?.[0]; if (!c) return [];
  const d = c.status?.type?.detail, side = h => c.competitors?.find(x => x.homeAway === h);
  const lines = [d === 'FT' ? 'Full time' : d === 'AET' ? 'After extra time' : d || 'Final'];
  const ph = side('home')?.shootoutScore, pa = side('away')?.shootoutScore;
  if (ph != null && pa != null) lines.push(`Penalties: ${ph}–${pa}`);
  for (const e of c.details?.length ? c.details : json.keyEvents || []) {
    if (!e.scoringPlay || e.shootout) continue;
    const who = e.participants?.[0]?.athlete?.displayName || 'Goal';
    lines.push(`⚽ ${e.clock?.displayValue || ''} ${who}${e.ownGoal ? ' (own goal)' : e.penaltyKick ? ' (pen)' : ''}${e.team?.displayName ? ' – ' + e.team.displayName : ''}`);
  }
  return lines;
}

/** True from just before kick-off until the result is in (or long enough for extra time and penalties). */
export const inPlay = (g, now = Date.now()) => !g.done && !g.off && now > g.time - 10 * 6e4 && now < g.time + 3.5 * 36e5;

const KINDS = [['goal', /^(goal(?!-kick)|own-goal|penalty---scored)/], ['red', /red-card/], ['yellow', /yellow-card/], ['sub', /substitution/], ['var', /^var/], ['penalty', /^penalty/], ['break', /half|start-(extra|2nd)|end-(regular|extra)|shootout/]];
const NUMBERS = [['Shots', 'totalShots'], ['Shots on target', 'shotsOnTarget'], ['Own shots blocked', 'blockedShots'], ['Corners', 'wonCorners'], ['Free kicks won', 'freeKicks'], ['Fouls', 'foulsCommitted'], ['Offsides', 'offsides'], ['Yellow cards', 'yellowCards'], ['Red cards', 'redCards'], ['Saves', 'saves'], ['Passes', 'totalPasses'], ['Passes completed', 'passRate', '%'], ['Tackles won', 'effectiveTackles'], ['Interceptions', 'interceptions'], ['Clearances', 'totalClearance']];
/** Team numbers for one match, home then away: [{ label, home, away, unit }]. Empty if there are none. */
export function matchStats(json) {
  const teams = json.boxscore?.teams || [], read = side => {
    const t = teams.find(x => x.homeAway === side); if (!t?.statistics?.length) return null;
    const s = Object.fromEntries(t.statistics.map(x => [x.name, parseFloat(x.displayValue)]));
    if (s.totalPasses) s.passRate = Math.round(s.accuratePasses / s.totalPasses * 100);
    // ESPN has no free kick total, but its commentary records each one.
    const lines = json.commentary || [], won = lines.filter(x => /\) wins a free kick/.test(x.text || ''));
    if (won.length) s.freeKicks = won.filter(x => x.text.includes(`(${t.team?.displayName}) wins a free kick`)).length;
    return s;
  };
  const home = read('home'), away = read('away'); if (!home || !away) return [];
  const rows = [['Possession', 'possessionPct', '%'], ...NUMBERS].filter(([, k]) => Number.isFinite(home[k]) && Number.isFinite(away[k]))
    .map(([label, k, unit = '']) => ({ label, home: Math.round(home[k]), away: Math.round(away[k]), unit }));
  if (rows[0]?.label === 'Possession') { if (home.possessionPct + away.possessionPct > 0) rows[0].away = 100 - rows[0].home; else rows.shift(); }
  return rows;
}
const LINES = [['Goalkeeper', /^G/], ['Defenders', /B$|^(CD|SW)|^D(-|$)/], ['Midfielders', /M/], ['Forwards', /./]];
// ESPN numbers the 11 positions differently in each formation. Rows run from defence to attack, each from left to right.
export const SHAPES = Object.fromEntries(Object.entries({
  '4-2-3-1': '3 6 5 2|4 8|11 10 7|9', '4-3-3': '3 6 5 2|8 4 7|11 9 10', '3-4-2-1': '4 5 6|3 8 7 2|11 10|9', '4-4-2': '3 6 5 2|11 8 4 7|9 10',
  '4-1-4-1': '3 6 5 2|4|11 10 8 7|9', '3-4-3': '4 5 6|3 8 7 2|11 9 10', '3-1-4-2': '6 4 5|8|3 11 7 2|10 9', '5-4-1': '3 4 5 6 2|11 10 8 7|9',
  '4-1-2-1-2': '3 6 5 2|4|11 7|8|9 10', '3-4-1-2': '4 5 6|3 8 7 2|9|11 10', '5-3-2': '3 4 5 6 2|11 8 7|9 10', '4-4-1-1': '3 6 5 2|11 8 4 7|10|9',
  '3-5-2': '4 5 6|3 8 11 7 2|9 10', '4-1-3-2': '3 6 5 2|4|11 8 7|10 9', '4-2-2-2': '3 6 5 2|8 4|11 7|9 10', '4-5-1': '3 6 5 2|11 8 10 4 7|9',
}).map(([k, v]) => [k, ['1', ...v.split('|')].map(r => r.split(' ').map(Number))]));
const ACROSS = { 1: [50], 2: [34, 66], 3: [20, 50, 80], 4: [12, 37, 63, 88], 5: [10, 30, 50, 70, 90] };
/** Where each starter stands, as percentages from the left and the bottom. Null if the formation isn't one we know. */
export function onPitch(formation, starters) {
  const rows = SHAPES[formation]; if (!rows || starters.length !== 11) return null;
  const spots = rows.flatMap((row, r) => row.map((place, i) => {
    const y = r / (rows.length - 1), wide = r === 1 && row.length > 3 && (i === 0 || i === row.length - 1);
    return { player: starters.find(p => p.place === place), x: 50 + (ACROSS[row.length][i] - 50) * (1 - y * .14), y: y * 100 + (wide ? 4 : 0) };
  }));
  return spots.every(s => s.player) ? spots : null;
}
/** Both teams' line-ups, the club's own first: [{ team, formation, pitch, lines: [{ name, players }], used, unused }]. */
export function lineups(json) {
  const events = json.keyEvents || [], id = a => a?.id ?? a?.displayName, at = e => e.clock?.displayValue || '';
  const subs = events.filter(e => e.type?.type === 'substitution' && e.participants?.length >= 2).map(e => ({ on: e.participants[0].athlete, off: e.participants[1].athlete, time: at(e) }));
  const scored = json.header?.competitions?.[0]?.details || [];
  return (json.rosters || []).filter(r => r.roster?.some(p => p.starter)).map(r => {
    const all = r.roster.map(p => {
      const s = Object.fromEntries((p.stats || []).map(x => [x.name, x.value || 0])), me = id(p.athlete), on = subs.find(x => id(x.on) === me), off = subs.find(x => id(x.off) === me);
      return {
        name: p.athlete?.displayName || '', short: p.athlete?.lastName || p.athlete?.displayName || '', place: Number(p.formationPlace) || 0, number: p.jersey || '', starter: !!p.starter, pos: p.position?.abbreviation || '',
        goals: s.totalGoals || scored.filter(e => e.scoringPlay && !e.ownGoal && !e.shootout && id(e.participants?.[0]?.athlete) === me).length,
        yellow: s.yellowCards > 0, red: s.redCards > 0,
        on: p.subbedIn || on ? { time: on?.time || '', for: on?.off?.displayName || '' } : null, off: p.subbedOut || off ? { time: off?.time || '' } : null,
      };
    });
    const first = all.filter(p => p.starter), minute = p => { const [a, b] = p.on.time.split('+').map(x => parseInt(x)); return (a || 999) + (b || 0) / 100; };
    for (const p of first) if (first.some(q => q !== p && q.short === p.short) && p.short !== p.name) p.label = `${p.name[0]}. ${p.short}`;
    return {
      pitch: onPitch(r.formation, first), team: r.team?.displayName || '', us: r.team?.id === team.id, formation: r.formation || '',
      lines: LINES.map(([name], i) => ({ name, players: first.filter(p => LINES.findIndex(l => l[1].test(p.pos || '?')) === i) })).filter(l => l.players.length),
      used: all.filter(p => !p.starter && p.on).sort((a, b) => minute(a) - minute(b)), unused: all.filter(p => !p.starter && !p.on),
    };
  }).sort((a, b) => b.us - a.us);
}
export function venue(json) {
  const g = json.gameInfo || {}; return [g.venue?.fullName, g.attendance > 0 && `Attendance ${g.attendance.toLocaleString('en-GB')}`].filter(Boolean);
}

/** The state of a match and its written commentary, newest first. */
export function liveFeed(json) {
  const c = json.header?.competitions?.[0]; if (!c) throw new Error('no match data');
  const side = h => c.competitors?.find(x => x.homeAway === h), type = c.status?.type || {}, d = type.detail || '';
  const ph = side('home')?.shootoutScore, pa = side('away')?.shootoutScore;
  return {
    state: type.state || 'pre', finished: !!type.completed,
    clock: type.state === 'pre' ? 'Not started yet' : d === 'HT' ? 'Half-time' : d === 'FT' ? 'Full time' : d === 'AET' ? 'After extra time' : d || c.status?.displayClock || '',
    home: side('home')?.team?.displayName || '', away: side('away')?.team?.displayName || '', hs: String(side('home')?.score ?? 0), as: String(side('away')?.score ?? 0),
    pens: ph != null && pa != null ? `${ph}–${pa} on penalties` : '',
    lines: (json.commentary || []).map((x, i) => {
      const t = x.play?.type?.type || '';
      return { order: x.sequence ?? i, time: x.time?.displayValue || '', text: x.text || '', kind: KINDS.find(k => k[1].test(t))?.[0] || (/^(first|second) half begins|^match ends/i.test(x.text || '') ? 'break' : ''), us: x.play?.team?.displayName === team.name };
    }).filter(x => x.text).sort((a, b) => b.order - a.order),
  };
}

/** What each saved player number means, in order. */
export const FIELDS = ['appearances', 'totalGoals', 'goalAssists', 'shotsOnTarget', 'yellowCards', 'redCards', 'saves'];
/** The club's players who took part in one match: { name: [numbers in FIELDS order] }. Null if there's no team sheet. */
export function players(json) {
  const squad = json.rosters?.find(r => r.team?.id === team.id)?.roster; if (!squad?.length) return null;
  const sheet = Object.fromEntries(squad.map(p => {
    const s = Object.fromEntries((p.stats || []).map(x => [x.name, x.value || 0]));
    return [p.athlete?.displayName, FIELDS.map(f => s[f] || 0)];
  }).filter(([name, n]) => name && n.some(Boolean)));
  // Some team sheets leave goals out. Trust the scorer list instead whenever it adds up to the final score.
  const c = json.header?.competitions?.[0], total = +c?.competitors?.find(x => x.team?.id === team.id)?.score;
  const goals = (c?.details || []).filter(e => e.scoringPlay && !e.shootout && e.team?.id === team.id);
  if (goals.length && goals.length === total) {
    for (const n of Object.values(sheet)) n[1] = 0;
    for (const e of goals) { const name = e.participants?.[0]?.athlete?.displayName; if (name && !e.ownGoal) (sheet[name] ||= [1, 0, 0, 0, 0, 0, 0])[1]++; }
  }
  return sheet;
}
export const competitive = g => g.done && !/friendly/i.test(g.slug || '');
/** Adds up a season: { matches, ids, players: [[name, ...numbers]] }, optionally on top of totals already saved. */
export function seasonStats(games, sheets, base = { matches: 0, ids: [], players: [] }) {
  const sum = Object.fromEntries(base.players.map(([name, ...n]) => [name, n])), have = new Set(base.ids), played = games.filter(g => competitive(g) && sheets[g.id] && !have.has(g.id));
  for (const g of played) for (const [name, n] of Object.entries(sheets[g.id])) sum[name] = n.map((v, i) => v + (sum[name]?.[i] || 0));
  return { matches: base.matches + played.length, ids: [...base.ids, ...played.map(g => g.id)], players: Object.entries(sum).map(([name, n]) => [name, ...n]).sort((a, b) => a[0].localeCompare(b[0])) };
}
/** Best first, leaving out zeros; equal totals share a place. */
export function leaders(list, value) {
  const rows = list.map(p => ({ name: p[0], n: value(p) })).filter(r => r.n > 0).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  return rows.map(r => ({ ...r, place: rows.findIndex(x => x.n === r.n) + 1 }));
}
export function teamRecord(games) {
  const t = { played: 0, W: 0, D: 0, L: 0, scored: 0, conceded: 0, clean: 0 };
  for (const g of games.filter(competitive)) {
    const us = +(g.atHome ? g.hs : g.as), them = +(g.atHome ? g.as : g.hs);
    t.played++; t[g.outcome]++; t.scored += us; t.conceded += them; if (!them) t.clean++;
  }
  return t;
}

const VAGUE = new Set('city united town county albion rovers athletic wanderers north end the and afc west queens park'.split(' '));
const has = (title, word) => new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(title);
/** Only returns a video that is clearly this game's highlights; prefers the extended ones. */
export function findVideo(game, videos) {
  const names = [game.nick, game.opponent, ...game.opponent.split(' ')].filter(n => n.length > 2 && !VAGUE.has(n.toLowerCase()));
  const hits = videos.filter(v => {
    const t = Date.parse(v.published);
    return t >= game.time && t <= game.time + 4 * DAY && /highlights/i.test(v.title) && !/u21|u18|women|academy|preview|press conference|top plays|review|analysis/i.test(v.title) && names.some(n => has(v.title, n));
  });
  return hits.find(v => /extended/i.test(v.title)) || hits[0] || null;
}
export const searchUrl = g => `${team.channel}/search?query=${encodeURIComponent(`${g.opponent} highlights ${seasonLabel(seasonYear(new Date(g.time)))}`)}`;
