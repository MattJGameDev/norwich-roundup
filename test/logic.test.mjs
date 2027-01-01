import test from 'node:test'; import assert from 'node:assert/strict';
import { table, scoreboard, countPlayed, asItStands, schedule, chooseTeam, onlyOurs, searchUrl, findVideo, seasonLabel, seasonYear, leagueSlug, merge, seasonStats, leaders, teamRecord, inPlay, liveFeed, matchStats, lineups, onPitch, SHAPES, bbcNews, espnNews, joinNews, mightSpoil } from '../site/logic.js';
const g = (opponent, nick) => ({ time: Date.parse('2026-12-19T15:00Z'), opponent, nick });
const v = (title, published = '2026-12-19T18:32:37+00:00') => ({ id: 'x', title, published });
test('matches the right highlights', () => {
  assert.ok(findVideo(g('Wolverhampton Wanderers', 'Wolves'), [v('Norwich City 3-1 Wolves | Highlights')]));
  assert.ok(findVideo(g('Preston North End', 'Lilywhites'), [v('HIGHLIGHTS | Norwich City 2-1 Preston')]));
  assert.equal(findVideo(g('Stoke City', 'City'), [v('Norwich City 3-1 Wolves | Highlights')]), null);
  assert.equal(findVideo(g('Preston North End', ''), [v('U21 HIGHLIGHTS | Norwich v Preston')]), null);
  assert.equal(findVideo(g('Preston North End', ''), [v('Highlights | Preston', '2026-12-18T10:00:00+00:00')]), null);
});
test('prefers extended highlights', () => assert.match(findVideo(g('Wolverhampton Wanderers', 'Wolves'), [v('Wolves | Highlights'), v('Wolves | Extended Highlights')]).title, /Extended/));
test('seasons', () => {
  assert.equal(seasonLabel(1999), '1999–00'); assert.equal(seasonYear(new Date(2027, 0, 5)), 2026); assert.equal(seasonYear(new Date(2027, 7, 8)), 2027);
});
test('follows the division and ignores cups', () => assert.equal(leagueSlug([{ cup: true, slug: 'eng.fa' }, { cup: false, slug: 'eng.1' }]), 'eng.1'));
test('merge drops repeats', () => assert.equal(merge([{ id: '1', time: 2 }], [{ id: '1', time: 2 }, { id: '2', time: 1 }]).length, 2));
test('adds up player stats, shares tied places and skips zeros', () => {
  const games = [{ id: '1', done: true }, { id: '2', done: true }, { id: '3', done: true }];
  const s = seasonStats(games, { 1: { A: [1, 2], B: [1, 0] }, 2: { A: [1, 0], C: [1, 2] }, 3: null });
  assert.equal(s.matches, 2); assert.deepEqual(s.players[0], ['A', 2, 2]);
  assert.deepEqual(leaders(s.players, p => p[2]).map(r => [r.name, r.place]), [['A', 1], ['C', 1]]);
});
test('team record', () => assert.deepEqual(teamRecord([{ done: true, atHome: false, hs: '0', as: '2', outcome: 'W' }, { done: false }]), { played: 1, W: 1, D: 0, L: 0, scored: 2, conceded: 0, clean: 1 }));
test('knows when a match is on', () => {
  const m = 6e4, x = { time: 1e9 };
  assert.ok(!inPlay(x, 1e9 - 20 * m)); assert.ok(inPlay(x, 1e9 + 60 * m)); assert.ok(!inPlay({ ...x, done: true }, 1e9 + 60 * m)); assert.ok(!inPlay({ ...x, off: true }, 1e9 + 60 * m)); assert.ok(!inPlay(x, 1e9 + 300 * m));
});
test('reads the live feed newest first and marks key moments', () => {
  const side = (homeAway, displayName, score) => ({ homeAway, score, team: { displayName } }), play = type => ({ type: { type }, team: { displayName: 'Norwich City' } });
  const f = liveFeed({ header: { competitions: [{ status: { type: { state: 'in', detail: "67'" } }, competitors: [side('home', 'Norwich City', '1'), side('away', 'Stoke City', '0')] }] },
    commentary: [{ sequence: 1, text: 'Corner', play: play('corner-awarded') }, { sequence: 2, text: 'Goal!', play: play('goal---header') }, { sequence: 3, text: 'Kick', play: play('goal-kick') }] });
  assert.equal(f.clock, "67'"); assert.equal(f.hs, '1'); assert.deepEqual(f.lines.map(l => l.kind), ['', 'goal', '']); assert.ok(f.lines[1].us);
});
test('tops up saved stats without counting a match twice', () => {
  const base = seasonStats([{ id: '1', done: true }], { 1: { A: [1, 2] } });
  const s = seasonStats([{ id: '1', done: true }, { id: '2', done: true }], { 1: { A: [1, 2] }, 2: { A: [1, 1], B: [1, 0] } }, base);
  assert.equal(s.matches, 2); assert.deepEqual(s.players, [['A', 2, 3], ['B', 1, 0]]);
});
test('match stats: possession totals 100 and free kicks come from the commentary', () => {
  const team = (homeAway, displayName, p) => ({ homeAway, team: { displayName }, statistics: [{ name: 'possessionPct', displayValue: p }, { name: 'totalPasses', displayValue: '200' }, { name: 'accuratePasses', displayValue: '150' }] });
  const j = { boxscore: { teams: [team('home', 'Norwich City', '36.5'), team('away', 'Stoke City', '63.5')] }, commentary: [{ text: 'A (Norwich City) wins a free kick on the left wing.' }, { text: 'Foul by B (Stoke City).' }] };
  const by = Object.fromEntries(matchStats(j).map(r => [r.label, [r.home, r.away]]));
  assert.equal(by.Possession[0] + by.Possession[1], 100); assert.deepEqual(by['Free kicks won'], [1, 0]); assert.deepEqual(by['Passes completed'], [75, 75]);
  assert.deepEqual(matchStats({}), []);
});
test('line-ups: Norwich first, grouped by position, with substitutions', () => {
  const p = (id, pos, starter, more = {}) => ({ starter, jersey: id, position: { abbreviation: pos }, athlete: { id, displayName: 'P' + id }, ...more });
  const j = { rosters: [{ team: { id: '1', displayName: 'Stoke City' }, roster: [p('9', 'F', true)] },
    { team: { id: '381', displayName: 'Norwich City' }, formation: '4-3-3', roster: [p('4', 'AM-L', true, { subbedOut: true }), p('1', 'G', true), p('2', 'CD-L', true), p('3', 'LB', true), p('7', 'DM', true), p('5', 'SUB', false, { subbedIn: true }), p('6', 'SUB', false)] }],
    keyEvents: [{ type: { type: 'substitution' }, clock: { displayValue: "69'" }, participants: [{ athlete: { id: '5', displayName: 'P5' } }, { athlete: { id: '4', displayName: 'P4' } }] }] };
  const [us, them] = lineups(j);
  assert.ok(us.us); assert.equal(them.team, 'Stoke City'); assert.deepEqual(us.lines.map(l => [l.name, l.players.length]), [['Goalkeeper', 1], ['Defenders', 2], ['Midfielders', 2]]);
  assert.deepEqual(us.used[0].on, { time: "69'", for: 'P4' }); assert.equal(us.lines[2].players.find(x => x.name === 'P4').off.time, "69'"); assert.equal(us.unused.length, 1); assert.deepEqual(lineups({}), []);
});
test('pitch: every formation places all 11 once, and unknown ones fall back to the list', () => {
  for (const [name, rows] of Object.entries(SHAPES)) {
    assert.deepEqual(rows.flat().sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], name);
    assert.equal(rows.slice(1).map(r => r.length).join('-'), name);
  }
  const eleven = Array.from({ length: 11 }, (_, i) => ({ place: i + 1 })), at = Object.fromEntries(onPitch('4-2-3-1', eleven).map(s => [s.player.place, s]));
  assert.ok(at[3].x < at[6].x && at[5].x < at[2].x && at[9].y > at[10].y); assert.equal(onPitch('9-0-1', eleven), null);
});
test('news: reads both sources, keeps Norwich stories and spots possible spoilers', () => {
  const xml = "<rss><item><title><![CDATA[Tom & Jerry 'sign']]></title><description>A &amp; B</description><link>https://www.bbc.co.uk/sport/1?at_medium=RSS&amp;x=1</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item></rss>";
  const bbc = bbcNews(xml); assert.equal(bbc.length, 1); assert.deepEqual([bbc[0].title, bbc[0].text, bbc[0].url], ["Tom & Jerry 'sign'", 'A & B', 'https://www.bbc.co.uk/sport/1']);
  const a = (headline, id) => ({ headline, published: '2026-12-22T10:00:00Z', links: { web: { href: `http://www.espn.com/${id}` } } });
  const espn = espnNews({ articles: [a('Norwich sign striker', 1), a('Man City win', 2)] }); assert.equal(espn.length, 1); assert.ok(espn[0].url.startsWith('https:'));
  assert.deepEqual(joinNews(bbc, espn, bbc).map(s => s.source), ['ESPN', 'BBC']);
  const g = { time: Date.parse('2026-12-21T15:00:00Z') }; assert.deepEqual([mightSpoil(bbc[0], [g]), mightSpoil(espn[0], [g]), mightSpoil(espn[0], [])], [false, true, false]);
});
test('switches club: whose result, whose news, and unknown clubs fall back to Norwich', () => {
  const side = (homeAway, id, displayName, winner) => ({ homeAway, winner, score: winner ? '2' : '1', team: { id, displayName } });
  const j = { events: [{ id: 1, date: '2026-12-26T15:00Z', competitions: [{ status: { type: { completed: true } }, competitors: [side('home', '381', 'Norwich City', false), side('away', '352', 'Wrexham', true)] }] }] };
  const item = (title, text, n) => `<item><title>${title}</title><description>${text}</description><link>https://www.bbc.co.uk/${n}</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item>`;
  try {
    assert.deepEqual([schedule(j)[0].outcome, schedule(j)[0].opponent], ['L', 'Wrexham']);
    chooseTeam('wrexham'); assert.deepEqual([schedule(j)[0].outcome, schedule(j)[0].opponent], ['W', 'Norwich City']);
    assert.match(searchUrl(schedule(j)[0]), /WxmAFCofficial/);
    const news = onlyOurs(bbcNews(item('Cardiff win', 'x', 2) + item('Wrexham Women win', 'x', 3) + item('Wrexham sign striker', 'x', 4)));
    assert.deepEqual(news.map(s => s.title), ['Wrexham sign striker']);
    assert.equal(bbcNews(item('Wrexham AFC', 'Parkinson\n on  the win', 1))[0].title, '🎧 Parkinson on the win');
    assert.ok(findVideo(schedule(j)[0], [v('HIGHLIGHTS | Norwich City vs Wrexham AFC', '2026-12-27T00:00:00+00:00')]));
    assert.equal(findVideo(schedule(j)[0], [v('HIGHLIGHTS | Norwich City vs Wrexham AFC Women', '2026-12-27T00:00:00+00:00')]), null);
  } finally { assert.equal(chooseTeam('constructor').key, 'norwich'); }
});
test('live table: adds running scores, never counts a result twice, and re-ranks', () => {
  const row = (id, rank, p, w, d, l, gd, pts, zone = '') => ({ id, rank, team: id, gf: 10, zone, cols: [p, w, d, l, gd, pts].map(String) });
  const rows = [row('A', 1, 10, 6, 2, 2, '+5', 20, 'Promotion'), row('B', 2, 10, 6, 1, 3, '+4', 19), row('C', 3, 10, 2, 2, 6, '-3', 8)], team = (id, score) => ({ id, name: id, score });
  const game = (on, done) => ({ id: '1', on, done, clock: "62'", home: team('B', 3), away: team('C', 0) }), counts = { played: { A: 10, B: 10, C: 10 }, ids: [] };
  const live = asItStands(rows, [game(true, false)], counts), B = live[0];
  assert.deepEqual(live.map(r => [r.id, r.rank, r.was, r.zone]), [['B', 1, 2, 'Promotion'], ['A', 2, 1, ''], ['C', 3, 3, '']]); assert.deepEqual(B.cols, ['11', '7', '1', '3', '+7', '22']); assert.equal(B.game.text, '3–0 v C');
  assert.deepEqual(live[2].cols, ['11', '2', '2', '7', '-6', '8']); assert.equal(rows[1].cols[5], '19');
  assert.equal(asItStands(rows, [game(false, true)], counts)[0].id, 'B'); // finished, not in ESPN's table yet
  const after = rows.map(r => r.id === 'A' ? r : { ...r, cols: ['11', ...r.cols.slice(1)] });
  for (const g of [game(false, true), game(true, false)]) assert.equal(asItStands(after, [g], counts), after); // already in ESPN's table
  assert.equal(asItStands(rows, [game(false, true)], { ...counts, ids: ['1'] }), rows); assert.equal(asItStands(rows, [game(false, true)], null), rows); assert.equal(asItStands(rows, [], counts), rows);
});
test('live table: play-offs and unplayed matches are left out', () => {
  const e = (slug, type) => ({ id: 1, date: '2026-12-31T15:00Z', season: { slug, year: 2026 }, status: { type }, competitions: [{ competitors: [{ homeAway: 'home', score: '1', team: { id: 'A' } }, { homeAway: 'away', score: '0', team: { id: 'B' } }] }] });
  const games = scoreboard({ events: [e('regular-season', { state: 'post', completed: true }), e('promotion-playoffs', { state: 'post', completed: true }), e('regular-season', { state: 'post', completed: false })] });
  assert.equal(games.length, 2); assert.deepEqual(countPlayed(games, Date.parse('2027-01-01T00:00Z')), { played: { A: 1, B: 1 }, ids: ['1'] });
});
