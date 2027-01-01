// Runs hourly. Saves these files for each club, Norwich's next to the app and the others' in a folder of their own:
//   videos.json  the official channel's highlights, because YouTube doesn't let web pages read its feed
//   news.json    recent stories, because the BBC doesn't let web pages read its feed either
//   data.json    results, fixtures, tables and player stats, used whenever ESPN won't answer the phone directly
// data/players.json (or data/<club>-players.json) keeps each match's player numbers, which the season stats are added up from.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { TEAMS, team, chooseTeam, onlyOurs, schedule, merge, table, details, leagueSlug, seasonYear, players, seasonStats, inPlay, scoreboard, countPlayed, bbcNews, espnNews, joinNews } from '../site/logic.js';

const site = name => new URL(`../site/${team.dir}${name}`, import.meta.url);
async function saveVideos() {
const FILE = site('videos.json'), FEED = 'https://www.youtube.com/feeds/videos.xml?playlist_id=' + team.uploads;
const plain = s => s.replace(/&(quot|lt|gt|amp|#39);/g, (_, x) => ({ quot: '"', lt: '<', gt: '>', amp: '&', '#39': "'" })[x]);
const old = JSON.parse(await readFile(FILE, 'utf8').catch(() => '[]'));
const r = await fetch(FEED); if (!r.ok) throw new Error(`YouTube feed: HTTP ${r.status}`);
const pick = (s, tag) => s.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] ?? '';
const found = (await r.text()).split('<entry>').slice(1).map(e => ({ id: pick(e, 'yt:videoId'), title: plain(pick(e, 'title')), published: pick(e, 'published') })).filter(v => v.id && /highlights/i.test(v.title) && !/\bwomen/i.test(v.title));
for (const v of found) { // 200 means the owner lets the video play on other sites.
  const known = old.find(o => o.id === v.id);
  const s = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + v.id)}`).then(x => x.status, () => 0);
  v.embed = s === 200 ? true : s === 401 || s === 403 ? false : known?.embed ?? false;
}
const all = [...new Map([...old, ...found].map(v => [v.id, v])).values()].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 300);
await writeFile(FILE, '[\n' + all.map(v => JSON.stringify(v)).join(',\n') + '\n]\n');
console.log(`${found.length} highlights in the feed, ${all.length} saved`);
}

const API = 'https://site.api.espn.com/apis';
async function espn(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'NorwichRoundUp/1.0 (personal app)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${url}`); return r.json();
}
// How many matches each team has finished, so the live table knows which results ESPN's own table has yet to count.
const counted = {};
const count = (slug, y) => counted[slug] ??= Promise.all([y, y + 1].map(d => espn(`${API}/site/v2/sports/soccer/${slug}/scoreboard?dates=${d}&limit=900`))).then(j => countPlayed(j.flatMap(scoreboard).filter(g => g.year === y)));
async function saveScores() {
  const file = site('data.json'), now = seasonYear(), TEAM = `${API}/site/v2/sports/soccer/all/teams/${team.id}/schedule`;
  const data = JSON.parse(await readFile(file, 'utf8').catch(() => '{"games":{},"tables":{},"details":{}}'));
  for (let y = now; y > now - 5; y--) {
    // A finished season is fetched twice: once when first needed and once after it ends.
    if (y < now && data.games[y]?.length && data.games[y].every(g => g.done || g.off)) continue;
    const urls = y === now ? [TEAM, TEAM + '?fixture=true'] : [`${TEAM}?season=${y}`];
    // Keep a match that's being played even if ESPN has it between its fixtures and results lists.
    const games = merge((data.games[y] || []).filter(g => inPlay(g)), ...(await Promise.all(urls.map(espn))).map(schedule));
    if (!games.length) continue;
    data.games[y] = games; data.tables[y] = table(await espn(`${API}/v2/sports/soccer/${leagueSlug(games)}/standings?season=${y}`));
  }
  if (data.games[now]) data.counts = await count(leagueSlug(data.games[now]), now).catch(e => { console.warn(e.message); return data.counts; });
  const sheetFile = new URL(`../data/${team.dir ? team.key + '-' : ''}players.json`, import.meta.url), sheets = JSON.parse(await readFile(sheetFile, 'utf8').catch(() => '{}'));
  // Scorers and players for up to 25 matches a run, newest first, so older seasons fill in gradually.
  const missing = Object.values(data.games).flat().filter(g => g.done && (!data.details[g.id] || !(g.id in sheets) || (!sheets[g.id] && Date.now() - g.time < 3 * 864e5))).sort((a, b) => b.time - a.time).slice(0, +process.env.LIMIT || 25);
  const one = async g => { try { const j = await espn(`${API}/site/v2/sports/soccer/all/summary?event=${g.id}`); data.details[g.id] = details(j); sheets[g.id] = players(j); } catch (e) { console.warn(e.message); } };
  while (missing.length) await Promise.all(missing.splice(0, 4).map(one));
  data.stats = Object.fromEntries(Object.entries(data.games).map(([y, games]) => [y, seasonStats(games, sheets)]));
  await writeFile(sheetFile, JSON.stringify(sheets).replaceAll('},"', '},\n"') + '\n');
  await writeFile(file, JSON.stringify(data, null, 0).replaceAll('},{', '},\n{') + '\n');
  await writeFile(site('checked.json'), JSON.stringify(Date.now()));
  console.log(`${Object.values(data.games).flat().length} games, ${Object.keys(data.tables).length} tables, ${Object.keys(data.details).length} match details`);
}
async function saveNews() {
  const file = site('news.json'), old = JSON.parse(await readFile(file, 'utf8').catch(() => '[]'));
  const bbc = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`BBC feed: HTTP ${r.status}`); return bbcNews(await r.text()); };
  const got = await Promise.allSettled([...team.feeds.map(bbc), ...team.wider.map(u => bbc(u).then(onlyOurs)), espn(`${API}/site/v2/sports/soccer/all/news?team=${team.id}&limit=30`).then(espnNews)]);
  const all = joinNews(old, ...got.filter(r => r.status === 'fulfilled').map(r => r.value)).slice(0, 80);
  await writeFile(file, '[\n' + all.map(s => JSON.stringify(s)).join(',\n') + '\n]\n');
  console.log(`${got.map(r => r.value?.length ?? 'no').join(' + ')} stories (BBC, then ESPN), ${all.length} saved`);
  const bad = got.find(r => r.status === 'rejected'); if (bad) throw bad.reason;
}
// Each source stands alone: if one fails, the others still update and the last good copy stays.
for (const key of Object.keys(TEAMS)) {
  chooseTeam(key); console.log(team.title); await mkdir(site('.'), { recursive: true });
  for (const job of [saveVideos, saveNews, saveScores]) await job().catch(e => { console.error(e.message); process.exitCode = 1; });
}
