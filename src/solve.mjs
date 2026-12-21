// 화면(브라우저)과 정적 페이지 생성(Node)이 함께 쓰는 계산. 데이터는 build.mjs가 만든 { questions, games } 하나.
// game.said: { 질문 slug: [이 게임을 부른 AI 이름] }

export function said(game, q) {
  return q ? game.said[q] ?? [] : [...new Set(Object.values(game.said).flat())];
}

// 이 게임을 살 수 없는 이유. 살 수 있으면 null.
export function blocked(game, { ram, ko }) {
  if (game.soon) return '아직 출시 전';
  if (game.price == null && !game.free) return '한국 스팀에서 팔지 않음';
  if (ko && !game.ko) return '한국어 없음';
  if (ram && game.ram == null) return '필요한 메모리를 스팀에 적지 않음';
  if (ram && game.ram > ram) return `메모리 ${game.ram}GB부터`;
  return null;
}

// 여러 AI가 함께 부른 게임일수록 크게 친다(제곱). 같은 수면 여러 질문에 나온 게임이 먼저다.
export function worth(game, q) {
  const n = said(game, q).length;
  return n * n * 10 + Math.min(9, q ? 0 : Object.keys(game.said).length);
}

// 예산과 개수 안에서 worth 합이 가장 큰 조합. 합이 같으면 더 싼 쪽.
export function solve(games, opt) {
  const { budget, q = '', max = 0, pin = [], skip = [], own = [] } = opt;
  const pool = games.filter((g) => said(g, q).length);
  const out = pool.map((g) => ({ g, why: blocked(g, opt) })).filter((x) => x.why);
  const ok = pool.filter((g) => !blocked(g, opt) && !skip.includes(g.id) && !own.includes(g.id));
  const free = ok.filter((g) => g.free);
  const paid = ok.filter((g) => !g.free && g.price > 0);
  const pinned = paid.filter((g) => pin.includes(g.id));
  const left = budget - pinned.reduce((s, g) => s + g.price, 0);
  let chosen = [];
  if (left >= 0) {
    const rest = paid.filter((g) => !pin.includes(g.id) && g.price <= left);
    const W = Math.floor(left / 10), K = Math.max(0, Math.min(rest.length, (max || 10) - pinned.length)), row = W + 1;
    // best[k][w]: k개 이하, w*10원 이하의 최고 점수. ponytail: 예산 10만 원·게임 200개까지면 충분히 빠름
    const best = new Int32Array((K + 1) * row), took = rest.map(() => new Uint8Array((K + 1) * row));
    rest.forEach((g, i) => {
      const c = Math.ceil(g.price / 10), v = worth(g, q);
      for (let k = K; k >= 1; k--) for (let w = W; w >= c; w--) {
        const with_ = best[(k - 1) * row + w - c] + v;
        if (with_ > best[k * row + w]) { best[k * row + w] = with_; took[i][k * row + w] = 1; }
      }
    });
    let k = K, w = W;
    while (w > 0 && best[k * row + w - 1] === best[k * row + W]) w--;
    for (let i = rest.length - 1; i >= 0; i--) if (took[i][k * row + w]) { chosen.push(rest[i]); w -= Math.ceil(rest[i].price / 10); k--; }
  }
  const picks = [...pinned, ...chosen].sort((a, b) => worth(b, q) - worth(a, q) || b.price - a.price);
  const total = picks.reduce((s, g) => s + g.price, 0);
  return { picks, total, full: picks.reduce((s, g) => s + g.full, 0), left: budget - total, free, out, pool: pool.length };
}
