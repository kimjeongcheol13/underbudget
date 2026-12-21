// 결과 화면의 HTML. 정적 페이지를 만들 때(Node)와 조건을 바꿀 때(브라우저) 같은 함수를 쓴다.
import { said, solve } from './solve.mjs';

export const LABEL = {
  '': '추천받은 모든 게임',
  'gaming-pc-best-general-2': '친구랑 할 게임',
  'gaming-pc-best-general-4': '스토리 좋은 게임',
  'gaming-pc-best-general-5': '저사양 노트북용 게임',
  'pc-games-newcomers-ko': '처음 하는 사람용 게임',
  'pc-games-all-time-ko': '역대 PC 명작',
  'gaming-indie-best-general': '한국 인디 게임',
  'indie-games-casual-players-ko': '가볍게 할 인디 게임',
  'indie-games-ever-made-ko': '역대 인디 명작',
  'indie-games-innovative-ko': '색다른 인디 게임',
};
export const DEFAULT = { budget: 30000, q: '', max: 5, ram: 8, ko: true, pin: [], skip: [], own: [] };

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const won = (n) => `${n.toLocaleString('ko-KR')}원`;
export const won2 = (n) => {
  const m = Math.floor(n / 10000), c = Math.floor((n % 10000) / 1000);
  return [m && `${m}만`, c && `${c}천`].filter(Boolean).join(' ') + ' 원';
};
export const day = (s) => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일`;
const steam = (g) => `https://store.steampowered.com/app/${g.id}/?l=koreana`;
export const qUrl = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const eUrl = (slug) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}`;

// "AI 6곳 중 5곳이 추천"의 근거가 되는 GenRank.com 질문. 고른 질문이 없으면 가장 많은 AI가 부른 질문.
export function source(g, q, data) {
  const slug = q || Object.keys(g.said).sort((a, b) => g.said[b].length - g.said[a].length)[0];
  return data.questions.find((x) => x.slug === slug);
}

export function resultHtml(data, opt, base, live = false) {
  const off = live ? '' : ' disabled', gone = opt.skip.length + opt.own.length;
  const undo = gone ? `<button type="button" data-tool="undo">뺀 게임 ${gone}개 되돌리기</button>` : '';
  const r = solve(data.games, opt), { q, budget } = opt;
  if (!r.picks.length) {
    const cheap = data.games.filter((g) => said(g, q).length && g.price > 0 && !g.soon).sort((a, b) => a.price - b.price)[0];
    return `<div class="none"><p><b>${won(budget)}으로 살 수 있는 게임이 이 조건에는 없습니다.</b></p>
      <p>${cheap ? `이 질문에서 가장 싼 게임은 ${esc(cheap.name)}, ${won(cheap.price)}입니다. ` : ''}예산을 올리거나 메모리, 한국어 조건을 풀어 보세요.</p></div><div class="tools">${undo}</div>${freeHtml(r, base)}`;
  }
  const seg = r.picks.map((g) => `<a class="seg" href="#g${g.id}" style="--p:${g.price};--w:url('${esc(g.img)}');--t:url('${esc(g.tall ?? g.img)}')">
      <span><b>${esc(g.name)}</b><i>${won(g.price)}</i></span></a>`).join('');
  const rest = r.left > 0 ? `<div class="seg rest" style="--p:${r.left}"><span><i>${won(r.left)} 남음</i></span></div>` : '';
  const rows = r.picks.map((g) => {
    const s = source(g, q, data), n = g.said[s.slug].length;
    return `<li id="g${g.id}" data-id="${g.id}">
      <img src="${esc(g.img)}" alt="" width="230" height="108" loading="lazy">
      <div class="what">
        <h3><a href="${base}/g/${g.id}/">${esc(g.name)}</a></h3>
        <p>AI ${s.ais}곳 중 ${n}곳이 <a href="${qUrl(s.slug)}">“${esc(s.text)}”</a>에 추천</p>
        <p class="spec">${g.ram ? `메모리 ${g.ram < 1 ? `${g.ram * 1024}MB` : `${g.ram}GB`}부터` : '메모리 표기 없음'}, ${g.ko ? '한국어 지원' : '한국어 없음'}${g.together ? ', 친구와 함께 가능' : ''}</p>
      </div>
      <div class="cost"><b>${won(g.price)}</b>${g.off ? `<s>${won(g.full)}</s>` : ''}${g.before > g.price ? `<em>지난번보다 ${won(g.before - g.price)} 내림</em>` : ''}</div>
      <div class="act">
        <a class="buy" href="${steam(g)}" target="_blank" rel="noopener">스팀에서 사기</a>
        <button type="button" data-do="own"${off}>이미 있어요</button>
        <button type="button" data-do="skip"${off}>다른 걸로</button>
        <button type="button" data-do="pin"${off} aria-pressed="${opt.pin.includes(g.id)}">${opt.pin.includes(g.id) ? '꼭 넣기 켜짐' : '꼭 넣기'}</button>
      </div></li>`;
  }).join('');
  return `<div class="bar" role="img" aria-label="${won(budget)} 중 ${won(r.total)} 사용">${seg}${rest}</div>
    <p class="sum"><b>${r.picks.length}개 ${won(r.total)}</b>${r.full > r.total ? ` <span>정가로는 ${won(r.full)}</span>` : ''}
      <span class="${r.left < 0 ? 'over' : ''}">${r.left < 0 ? `예산보다 ${won(-r.left)} 많음. 꼭 넣기를 하나 풀어 주세요.` : `${won(r.left)} 남음`}</span></p>
    <div class="tools"><button type="button" data-tool="copy"${off}>구매 목록 복사</button><button type="button" data-tool="save"${off}>가격 지켜보기</button><button type="button" data-tool="share"${off}>친구에게 보내기</button>${undo}</div>
    <ol class="list">${rows}</ol>${freeHtml(r, base)}`;
}

function freeHtml(r, base) {
  return r.free.length ? `<p class="free"><b>돈이 안 드는 추천 게임</b> ${r.free.map((g) => `<a href="${base}/g/${g.id}/">${esc(g.name)}</a>`).join(', ')}</p>` : '';
}

export function listText(data, opt, url) {
  const r = solve(data.games, opt);
  return [`${won2(opt.budget)} 게임 목록 (${LABEL[opt.q]})`, ...r.picks.map((g) => `- ${g.name} ${won(g.price)} ${steam(g).split('?')[0]}`),
    `합계 ${won(r.total)}, 스팀 ${day(data.date)} 가격`, url, '출처: GenRank.com'].join('\n');
}
