import test from 'node:test'; import assert from 'node:assert/strict';
import { findVideo, seasonLabel, seasonYear, leagueSlug, merge, seasonStats, leaders, teamRecord } from '../site/logic.js';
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
