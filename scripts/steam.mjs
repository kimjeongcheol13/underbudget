// 이름표(data/names.json)에 있는 게임의 스팀 정보를 data/steam.json에 저장한다.
// 상세 정보는 처음 보는 게임만 받고, 가격은 매번 한 번에 받는다. 실패하면 저장해 둔 값을 지우지 않는다.
import { readFile, writeFile } from 'node:fs/promises';

const file = (n) => new URL(`../data/${n}.json`, import.meta.url);
const load = (n, d) => readFile(file(n), 'utf8').then(JSON.parse).catch((e) => { if (e.code === 'ENOENT' && d) return d; throw e; });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const URL_ = 'https://store.steampowered.com/api/appdetails?cc=kr&l=korean&appids=';

async function get(q) {
  const res = await fetch(URL_ + q, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`스팀 응답 ${res.status}`);
  return res.json();
}

// 스팀이 적어 둔 최소 사양 글에서 메모리만 읽는다. 없으면 null.
export function ramGB(html) {
  const text = String(html ?? '').replace(/<[^>]+>/g, ' ');
  const m = text.match(/(?:메모리|Memory|RAM)[^0-9]{0,15}(\d+(?:[.,]\d+)?)\s*(GB|MB|기가)/i)
    ?? text.match(/(\d+(?:[.,]\d+)?)\s*(GB|MB|기가)[^,.]{0,12}(?:RAM|메모리)/i);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'MB' ? n / 1024 : n;
}

// 이름표에 없는 새 이름은 스팀 검색에서 글자가 똑같은 게임이 하나일 때만 짝짓는다. 나머지는 사람이 정한다.
const plain = (s) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
export function sameName(name, items) {
  const hit = items.filter((i) => i.type === 'app' && plain(i.name) === plain(name));
  return plain(name) && hit.length === 1 ? hit[0].id : null;
}

export function pick(d) {
  const has = (...ids) => (d.categories ?? []).some((c) => ids.includes(c.id));
  return {
    id: d.steam_appid, name: d.name, img: d.header_image.split('?')[0], free: !!d.is_free,
    ko: /한국어/.test(d.supported_languages ?? ''), ram: ramGB(d.pc_requirements?.minimum),
    together: has(9, 38, 39, 48, 24, 44), solo: has(2), genres: (d.genres ?? []).slice(0, 3).map((g) => g.description),
    out: d.release_date?.date ?? '', soon: !!d.release_date?.coming_soon,
  };
}

if (process.argv[1]?.endsWith('steam.mjs')) {
  const names = await load('names');
  const genrank = await load('genrank');
  const all = new Set(genrank.questions.flatMap((q) => q.answers.flatMap((a) => a.names.map((n) => n.name))));
  let added = 0;
  for (const name of [...all].filter((n) => !(n in names))) {
    try {
      const res = await fetch(`https://store.steampowered.com/api/storesearch/?cc=kr&l=korean&term=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(15_000) });
      const id = res.ok && sameName(name, (await res.json()).items ?? []);
      if (id) { names[name] = id; added++; } else console.log('짝을 정해야 함:', name);
    } catch (e) { console.log('검색 실패', name, e.message); }
    await wait(250);
  }
  if (added) await writeFile(file('names'), `{\n${Object.entries(names).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  const ids = [...new Set(Object.values(names).filter(Number.isInteger))];
  const db = await load('steam', { games: {} });
  // 출시 전이던 게임은 나왔는지 다시 본다.
  const fresh = ids.filter((i) => !db.games[i] || db.games[i].soon);
  let failed = 0;
  for (const id of fresh) {
    try {
      const r = (await get(id))[id];
      if (r.success) db.games[id] = { ...db.games[id], ...pick(r.data) }; else { failed++; console.log('상세 없음', id); }
    } catch (e) { failed++; console.log('상세 실패', id, e.message); }
    await wait(250);
  }
  // 세로 그림이 있는 게임은 예산 막대에 쓴다. 없으면 가로 그림을 쓴다.
  for (const g of ids.map((i) => db.games[i]).filter((g) => g && g.tall === undefined)) {
    const u = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/library_600x900.jpg`;
    const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (r) g.tall = r.ok ? u : null;
  }
  const prices = await get(`${ids.join(',')}&filters=price_overview`);
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  let n = 0;
  for (const id of ids) {
    const g = db.games[id], r = prices[id];
    if (!g || !r) continue;
    const p = r.success && r.data?.price_overview;
    const now = p && p.currency === 'KRW' ? { price: p.final / 100, full: p.initial / 100, off: p.discount_percent } : { price: null, full: null, off: 0 };
    if (db.date && db.date !== today) g.before = g.price ?? null;
    Object.assign(g, now);
    if (p) n++;
  }
  if (n < ids.length / 2) throw new Error(`가격을 ${n}개만 받아 저장하지 않습니다`);
  if (db.date !== today) db.dateBefore = db.date ?? null;
  db.date = today;
  await writeFile(file('steam'), JSON.stringify(db, null, 1));
  console.log(`게임 ${ids.length}개, 상세 확인 ${fresh.length - failed}개, 가격 ${n}개 (${today})`);
}
