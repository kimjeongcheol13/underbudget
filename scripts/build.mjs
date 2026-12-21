// data/를 읽어 site/에 정적 페이지를 만든다. 주소는 환경변수 SITE로 바꾼다.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { loadAll } from './data.mjs';
import { blocked, said, solve } from '../src/solve.mjs';
import { DEFAULT, LABEL, day, eUrl, esc, qUrl, resultHtml, won, won2 } from '../src/view.mjs';

const SITE = (process.env.SITE ?? 'http://localhost:4173').replace(/\/$/, '');
const base = new URL(SITE).pathname.replace(/\/$/, '');
const out = new URL('../site/', import.meta.url);
const data = await loadAll();
const LOW = 'gaming-pc-best-general-5';
const CAT = 'https://www.genrank.com/ko-kr/c/content-gaming';
const paths = [];

async function page(path, { title, desc, img, body, script = false }) {
  paths.push(path);
  const url = `${SITE}${path}`, dir = new URL(`.${path}`, out);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('index.html', dir), `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="언더버짓"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#131311"><link rel="icon" href="${base}/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="${base}/style.css">
${script ? `<link rel="preload" href="${base}/data.json" as="fetch" crossorigin><script type="module" src="${base}/app.mjs"></script>` : ''}</head>
<body data-base="${base}"><header><a class="home" href="${base}/">Underbudget</a><a href="${base}/checked/">AI 추천에서 걸러낸 게임</a><a href="${base}/#questions">질문별 목록</a></header>
<main>${body}</main>
<footer><p class="src">출처: <a href="${CAT}">GenRank.com</a>, ${day(data.week)} 시작 주 측정</p>
<p>AI 추천은 GenRank.com이 매주 AI 6곳에 같은 질문을 던져 모은 답변에서 가져왔습니다. 가격, 메모리, 한국어 지원은 스팀 한국 상점에 ${day(data.date)} 적혀 있던 내용입니다. 사기 전에 스팀에서 한 번 더 확인하세요.</p>
<p>고르는 방법: 여러 AI가 함께 추천한 게임을 먼저 담고, 예산과 개수 안에서 그 합이 가장 큰 조합을 계산합니다. 이 계산은 언더버짓이 한 것이며 GenRank.com의 순위가 아닙니다.</p>
<p>Valve, 스팀과 관계없는 개인 작품입니다. 게임 그림의 권리는 각 제작사에 있습니다. 코드 작성에 Claude Code를 썼습니다. <a href="https://github.com/kimjeongcheol13/underbudget">소스 코드</a></p></footer></body></html>`);
}

const options = (list, v) => list.map(([k, t]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${t}</option>`).join('');
const names = (ais) => ais.join(', ');
const count = (list) => new Set(list.map((g) => g.id ?? g.name)).size;

function askHtml(preset) {
  const o = { ...DEFAULT, ...preset };
  return `<p id="saved" hidden></p>
<form id="ask" data-preset="${esc(JSON.stringify(preset))}" autocomplete="off">
<h1><span id="won">${won2(o.budget)}</span>으로 <select name="q" aria-label="어떤 게임" disabled>${options(Object.entries(LABEL), o.q)}</select> <select name="n" aria-label="몇 개까지" disabled>${options([[1, '1개만'], [2, '2개까지'], [3, '3개까지'], [5, '5개까지'], [0, '많이']], o.max)}</select> 사기</h1>
<p class="lead">AI 6곳이 추천한 게임 중 메모리와 한국어 조건에 맞는 것만, ${day(data.date)} 스팀 가격으로 담았습니다.</p>
<p class="pc">내 컴퓨터 메모리는 <select name="ram" aria-label="내 컴퓨터 메모리" disabled>${options([[4, '4GB'], [8, '8GB'], [16, '16GB'], [32, '32GB'], [0, '잘 모름']], o.ram)}</select>, 한국어는 <select name="ko" aria-label="한국어 지원" disabled>${options([[1, '꼭 있어야 함'], [0, '없어도 됨']], o.ko ? 1 : 0)}</select></p>
<label class="slide">5천 원<input type="range" name="b" min="5000" max="100000" step="1000" value="${o.budget}" aria-label="예산" disabled>10만 원</label>
</form>
<div id="result">${resultHtml(data, o, base)}</div>
<p id="note" role="status" tabindex="-1"></p>`;
}

// AI가 추천했지만 스팀 상점과 맞춰 보니 걸리는 게임
const soon = data.games.filter((g) => g.soon);
const low = data.games.filter((g) => g.said[LOW] && (!g.ko || g.ram >= 8));
const noKo = data.games.filter((g) => !g.ko && !g.soon);
const gone = data.games.filter((g) => !g.soon && g.price == null && !g.free);
const row = (g, q, why) => `<li><b>${g.id ? `<a href="${base}/g/${g.id}/">${esc(g.name)}</a>` : `<a href="${eUrl(g.slug)}">${esc(g.name)}</a>`}</b><span class="why">${why}</span><small>${names(said(g, q))}, <a href="${qUrl(q || Object.keys(g.said)[0])}">질문 보기</a></small></li>`;
const lowWhy = (g) => [!g.ko && '한국어 없음', g.ram >= 8 && `메모리 ${g.ram}GB부터`].filter(Boolean).join(', ');
const soonHtml = soon.length ? `<section><h2>추천받았지만 아직 살 수 없는 게임 ${soon.length}개</h2><p>스팀에 출시 전으로 적혀 있습니다. AI가 답변에서 출시 예정이라고 밝힌 게임도 있습니다. 지금 살 수 없어서 목록에서는 뺐습니다.</p><ul class="found">${soon.map((g) => row(g, '', /\d/.test(g.out) ? `출시 전, ${esc(g.out)} 예정` : '출시 전, 날짜 미정')).join('')}</ul></section>` : '';
const lowHtml = low.length ? `<section><h2>저사양 노트북용이라고 했지만, ${low.length}개는 걸리는 점이 있습니다</h2><p>“저사양 노트북에서도 돌아가는 게임 추천해 줘”에 나온 스팀 게임 ${data.games.filter((g) => g.said[LOW]).length}개의 최소 사양과 지원 언어를 확인했습니다.</p><ul class="found">${low.map((g) => row(g, LOW, lowWhy(g))).join('')}</ul></section>` : '';
const foreignHtml = data.foreign.length ? `<section><h2>한국 인디 게임을 물었는데 해외 게임 ${data.foreign.length}개가 섞여 나왔습니다</h2><p>“한국 인디 게임 추천해 줘”에 나온 게임의 개발사가 어느 나라에 있는지 찾아봤습니다. 확인된 것만 적었고, 한국 인디 게임을 고를 때는 뺍니다.</p><ul class="found">${data.foreign.map((g) => row(g, '', g.why)).join('')}</ul></section>` : '';
const questions = `<section id="questions"><h2>어떤 질문에서 나온 게임인지 골라 보기</h2><ul class="links">${data.questions.map((q) => `<li><a href="${base}/q/${q.slug}/">${esc(LABEL[q.slug] ?? q.text)}</a></li>`).join('')}${[10000, 20000, 50000, 100000].map((b) => `<li><a href="${base}/budget/${b}/">${won2(b)}으로 살 게임</a></li>`).join('')}</ul></section>`;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const best = (o) => solve(data.games, { ...DEFAULT, ...o });
const tell = (r) => r.picks.slice(0, 3).map((g) => g.name).join(', ');
const cards = [];
async function tool(path, preset, title, extra) {
  const r = best(preset), key = path.replaceAll('/', '-').replace(/^-|-$/g, '') || 'home';
  cards.push({ key, r, budget: preset.budget ?? DEFAULT.budget, label: LABEL[preset.q ?? ''] });
  await page(path, { title, script: true, img: `${SITE}/og/${key}.png`, body: askHtml(preset) + extra,
    desc: `${tell(r)} 등 ${r.picks.length}개 ${won(r.total)}. AI 6곳이 추천한 게임을 예산, 컴퓨터 메모리, 한국어 지원에 맞춰 고르고 스팀에서 바로 삽니다.` });
}
await tool('/', {}, '언더버짓: 3만 원으로 살 스팀 게임 고르기', foreignHtml + lowHtml + `<p class="more"><a href="${base}/checked/">걸러낸 게임 모두 보기</a></p>` + questions);
for (const b of [10000, 20000, 50000, 100000]) await tool(`/budget/${b}/`, { budget: b }, `${won2(b)}으로 살 스팀 게임 | 언더버짓`, questions);
for (const q of data.questions) {
  const no = data.games.filter((g) => g.said[q.slug]).map((g) => [g, blocked(g, DEFAULT)]).filter((x) => x[1]);
  const lost = [...data.foreign, ...data.lost].filter((l) => l.said[q.slug]);
  await tool(`/q/${q.slug}/`, { q: q.slug }, `${LABEL[q.slug] ?? q.text}, 3만 원으로 고르기 | 언더버짓`,
    `<section><h2>이 질문에서 뺀 추천 ${no.length + lost.length}개</h2><p>AI가 <a href="${qUrl(q.slug)}">“${esc(q.text)}”</a>에 답한 이름 중 메모리 8GB, 한국어 조건으로 살 수 없는 것입니다.</p><ul class="found">${no.map(([g, w]) => row(g, q.slug, w)).join('')}${lost.map((l) => row(l, q.slug, l.why)).join('')}</ul></section>${questions}`);
}
await page('/checked/', {
  title: 'AI가 추천했지만 살 수 없는 게임 | 언더버짓', img: `${SITE}/og/home.png`,
  desc: `AI가 추천한 게임 중 출시 전 ${soon.length}개, 한국어 없음 ${noKo.length}개를 스팀 상점과 맞춰 찾았습니다.`,
  body: `<div class="page"><h1>AI가 추천했지만 바로 사면 곤란한 게임</h1><p class="lead">AI 6곳이 게임 질문 ${data.questions.length}개에 답한 이름을 스팀 한국 상점과 하나씩 맞춰 봤습니다.</p></div>${foreignHtml}${lowHtml}${soonHtml}
<section><h2>한국어가 없는 추천 게임 ${count(noKo)}개</h2><p>스팀의 지원 언어 목록에 한국어가 없습니다. 이용자가 만든 한국어 패치는 확인하지 않았습니다.</p><ul class="found">${noKo.map((g) => row(g, '', '한국어 없음')).join('')}</ul></section>
<section><h2>한국 스팀에서 고를 수 없었던 이름 ${data.lost.length + gone.length}개</h2><p>스팀이 아닌 곳에서 하는 게임이거나, 시리즈 이름이라 한 작품으로 정할 수 없거나, 상점에서 찾지 못한 이름입니다. 찾지 못했다고 해서 없는 게임이라는 뜻은 아닙니다.</p><ul class="found">${gone.map((g) => row(g, '', '한국 스팀에서 팔지 않음')).join('')}${data.lost.map((l) => row(l, '', l.why)).join('')}</ul></section>`,
});
for (const g of data.games) {
  const why = blocked(g, { ram: 0, ko: false }), n = said(g).length;
  const r = !why && !g.free && g.price <= 30000 ? best({ pin: [g.id] }) : null;
  const price = g.free ? '무료' : g.price == null ? why : won(g.price);
  await page(`/g/${g.id}/`, {
    title: `${g.name} ${price}, AI ${n}곳이 추천 | 언더버짓`, img: g.img,
    desc: `${g.name}: 스팀 ${day(data.date)} ${price}${g.off ? ` (정가 ${won(g.full)})` : ''}, ${g.ram ? `메모리 ${g.ram}GB부터` : '메모리 표기 없음'}, ${g.ko ? '한국어 지원' : '한국어 없음'}. 어떤 AI가 어떤 질문에 추천했는지 봅니다.`,
    body: `<div class="page"><h1>${esc(g.name)}</h1><div class="game"><img src="${esc(g.img)}" alt="${esc(g.name)} 게임 그림" width="460" height="215"><div><dl>
<dt>스팀 가격</dt><dd>${price}${g.off ? ` <s>${won(g.full)}</s>` : ''}</dd><dt>최소 메모리</dt><dd>${g.ram ? `${g.ram}GB` : '스팀에 적혀 있지 않음'}</dd><dt>한국어</dt><dd>${g.ko ? '지원' : '없음'}</dd><dt>친구와 함께</dt><dd>${g.together ? '가능' : '표기 없음'}</dd>${g.genres.length ? `<dt>장르</dt><dd>${esc(g.genres.join(', '))}</dd>` : ''}<dt>출시</dt><dd>${esc(g.out)}</dd></dl>
<div class="act"><a class="buy" href="https://store.steampowered.com/app/${g.id}/?l=koreana" target="_blank" rel="noopener">스팀에서 보기</a>${r ? `<a href="${base}/?pin=${g.id}&b=30000">이 게임 넣고 3만 원 채우기</a>` : ''}</div></div></div></div>
<section><h2>AI ${n}곳이 이 질문에 추천했습니다</h2><ul class="found">${Object.entries(g.said).map(([s, a]) => `<li><b><a href="${qUrl(s)}">${esc(data.questions.find((q) => q.slug === s).text)}</a></b><span>${names(a)}</span><small><a href="${base}/q/${s}/">이 질문의 게임으로 고르기</a></small></li>`).join('')}</ul><p class="more"><a href="${eUrl(g.slug)}">GenRank.com에서 ${esc(g.called)} 보기</a></p></section>
${r && r.picks.length > 1 ? `<section><h2>${esc(g.name)} 사고 남은 ${won(30000 - g.price)}으로는</h2><ul class="found">${r.picks.filter((x) => x.id !== g.id).map((x) => `<li><b><a href="${base}/g/${x.id}/">${esc(x.name)}</a></b><span>${won(x.price)}</span><small>AI ${said(x).length}곳이 추천</small></li>`).join('')}</ul></section>` : ''}`,
  });
}

for (const f of ['app.mjs', 'solve.mjs', 'view.mjs', 'style.css', 'icon.svg']) await cp(new URL(`../src/${f}`, import.meta.url), new URL(f, out));
await writeFile(new URL('data.json', out), JSON.stringify(data));
await writeFile(new URL('robots.txt', out), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
await writeFile(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${SITE}${p}</loc><lastmod>${data.date}</lastmod></url>`).join('')}</urlset>`);
await writeFile(new URL('404.html', out), `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>없는 주소 | 언더버짓</title><link rel="stylesheet" href="${base}/style.css"><main class="page"><h1>이 주소에는 게임이 없습니다</h1><p class="lead"><a href="${base}/">3만 원으로 게임 고르러 가기</a></p></main></html>`);
await writeFile(new URL('og.json', out), JSON.stringify(cards.map(({ r, ...c }) => ({ ...c, total: r.total, full: r.full, left: r.left, picks: r.picks.map((g) => ({ name: g.name, price: g.price, img: g.tall ?? g.img })) }))));
console.log(`페이지 ${paths.length}개, 게임 ${data.games.length}개`);
