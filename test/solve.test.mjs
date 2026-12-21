import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, worth, blocked } from '../src/solve.mjs';
import { ramGB } from '../scripts/steam.mjs';
import { merge } from '../scripts/data.mjs';

const AI = ['a', 'b', 'c', 'd', 'e', 'f'];
let seed = 7;
const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
const game = (id, o = {}) => ({ id, name: `g${id}`, price: 1000, full: 2000, ram: 4, ko: true, free: false, soon: false, said: { x: AI.slice(0, 1) }, ...o });

test('모든 조합을 직접 세어 본 최고점과 같고, 예산과 개수를 넘지 않는다', () => {
  for (let t = 0; t < 200; t++) {
    const games = Array.from({ length: 9 }, (_, i) => game(i + 1, { price: 1100 + rnd(900) * 10, said: { x: AI.slice(0, 1 + rnd(6)) } }));
    const budget = rnd(30) * 1000, max = 1 + rnd(4);
    let top = 0;
    for (let m = 0; m < 512; m++) {
      const s = games.filter((_, i) => m >> i & 1);
      if (s.length <= max && s.reduce((a, g) => a + g.price, 0) <= budget) top = Math.max(top, s.reduce((a, g) => a + worth(g, 'x'), 0));
    }
    const r = solve(games, { budget, q: 'x', max });
    assert.equal(r.picks.reduce((a, g) => a + worth(g, 'x'), 0), top);
    assert.ok(r.total <= budget && r.picks.length <= max);
    assert.equal(r.left, budget - r.total);
  }
});

test('꼭 넣기, 이미 있음, 빼기', () => {
  const games = [game(1, { said: { x: AI } }), game(2), game(3)];
  const ids = (o) => solve(games, { budget: 2000, q: 'x', ...o }).picks.map((g) => g.id).sort();
  assert.ok(ids({}).includes(1));
  assert.deepEqual(ids({ own: [1] }), [2, 3]);
  assert.deepEqual(ids({ skip: [1, 2] }), [3]);
  assert.ok(ids({ pin: [3], max: 1 }).includes(3));
  assert.equal(solve(games, { budget: 500, q: 'x', pin: [1] }).left, -500);
});

test('살 수 없는 이유', () => {
  assert.equal(blocked(game(1), { ram: 8, ko: true }), null);
  assert.match(blocked(game(1, { soon: true, price: null }), {}), /출시 전/);
  assert.match(blocked(game(1, { ko: false }), { ko: true }), /한국어/);
  assert.match(blocked(game(1, { ram: 16 }), { ram: 8 }), /16GB/);
  assert.match(blocked(game(1, { ram: null }), { ram: 8 }), /적지 않음/);
  assert.equal(blocked(game(1, { ram: null }), { ram: 0 }), null);
  assert.equal(solve([game(1, { free: true, price: null })], { budget: 0, q: 'x' }).free.length, 1);
});

test('최소 사양 글에서 메모리 읽기', () => {
  assert.equal(ramGB('<strong>메모리:</strong> 8 GB RAM'), 8);
  assert.equal(ramGB('Memory: 512 MB'), 0.5);
  assert.equal(ramGB('메모리: 2.5GB'), 2.5);
  assert.equal(ramGB('저장공간: 20 GB'), null);
  assert.equal(ramGB(undefined), null);
});

test('같은 AI가 한 답에서 두 번 말해도 한 번만 세고, 짝 없는 이름은 이유를 남긴다', () => {
  const d = merge({ week: 'w', questions: [{ slug: 'x', text: '?', answers: [{ ai: 'a', ok: true, names: [{ name: 'A', slug: 'a' }, { name: 'A2', slug: 'a2' }, { name: 'B', slug: 'b' }, { name: 'C', slug: 'c' }] }] }] },
    { A: 1, A2: 1, B: '게임이 아님' }, { date: 'd', games: { 1: game(1) } });
  assert.deepEqual(d.games[0].said, { x: ['a'] });
  assert.deepEqual(d.lost.map((l) => l.why), ['게임이 아님', '아직 짝을 확인하지 않음']);
});

test('스팀 짝짓기: 이름이 똑같은 게임이 하나일 때만', async () => {
  const { sameName } = await import('../scripts/steam.mjs');
  const app = (id, name, type = 'app') => ({ id, name, type });
  assert.equal(sameName('Half Life 2', [app(1, 'Half-Life 2'), app(2, 'Half-Life 2: Episode One')]), 1);
  assert.equal(sameName('Hades', [app(1, 'Hades II')]), null);
  assert.equal(sameName('Killa', [app(1, 'KILLA'), app(2, 'Killa')]), null);
  assert.equal(sameName('Hades', [app(1, 'Hades', 'sub')]), null);
});

test('한국 인디 질문에서만 해외 게임을 뺀다', async () => {
  const { merge } = await import('../scripts/data.mjs');
  const q = (slug) => ({ slug, text: slug, answers: [{ ai: 'A', ok: true, names: [{ name: 'X', slug: 'x' }] }] });
  const m = merge({ week: 'w', questions: [q('gaming-indie-best-general'), q('other')] }, { X: 1 }, { games: { 1: { id: 1, name: 'X' } } }, { 1: '호주 T' });
  assert.deepEqual(m.games[0].said, { other: ['A'] });
  assert.equal(m.foreign[0].why, '호주 T 개발');
});
