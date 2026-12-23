// Reads ESPN's unofficial feeds. No page code here, so it can be tested on its own.
export const TEAM = '381';
export const CHANNEL = 'https://www.youtube.com/@CanariesTV';
const DAY = 864e5;

/** Seasons turn over in August. */
export const seasonYear = (d = new Date()) => d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
export const seasonLabel = y => `${y}–${String((y + 1) % 100).padStart(2, '0')}`;

export function schedule(json) {
  return (json.events || []).flatMap(e => {
    const c = e.competitions?.[0], home = c?.competitors?.find(x => x.homeAway === 'home'), away = c?.competitors?.find(x => x.homeAway === 'away');
    if (!home || !away) return [];
    const atHome = home.team?.id === TEAM, us = atHome ? home : away, them = atHome ? away : home;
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

/** The division Norwich played in that season. */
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
      return { rank: +s.rank || 99, team: e.team?.displayName || '', us: e.team?.id === TEAM, zone: e.note?.description || '', cols: [s.gamesPlayed, s.wins, s.ties, s.losses, s.pointDifferential, s.points] };
    }).sort((a, b) => a.rank - b.rank),
  }));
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
export const searchUrl = g => `${CHANNEL}/search?query=${encodeURIComponent(`${g.opponent} highlights ${seasonLabel(seasonYear(new Date(g.time)))}`)}`;
