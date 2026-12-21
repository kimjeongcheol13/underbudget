import { solve } from './solve.mjs';
import { DEFAULT, listText, resultHtml, won, won2, day } from './view.mjs';

const $ = (s) => document.querySelector(s);
const base = document.body.dataset.base, form = $('#ask'), box = $('#result'), note = $('#note');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const ints = (s) => (s ?? '').split('.').map(Number).filter(Number.isInteger).filter(Boolean);
const say = (t) => { note.textContent = t; };
let data, opt;

function read() {
  const p = new URLSearchParams(location.search), page = JSON.parse(form.dataset.preset);
  const num = (k, lo, hi, d) => { const v = Number(p.get(k)); return p.has(k) && v >= lo && v <= hi ? v : d; };
  const o = { ...DEFAULT, ...page };
  return {
    ...o, budget: Math.round(num('b', 5000, 100000, o.budget) / 1000) * 1000, max: num('n', 0, 10, o.max), ram: num('ram', 0, 64, o.ram),
    ko: p.has('ko') ? p.get('ko') === '1' : o.ko, q: data.questions.some((x) => x.slug === p.get('q')) ? p.get('q') : p.has('q') ? '' : o.q,
    pin: ints(p.get('pin')), skip: ints(p.get('skip')), own: store.get('own', []),
  };
}
function link() {
  const p = new URLSearchParams({ b: opt.budget, q: opt.q, n: opt.max, ram: opt.ram, ko: opt.ko ? 1 : 0 });
  if (opt.pin.length) p.set('pin', opt.pin.join('.'));
  if (opt.skip.length) p.set('skip', opt.skip.join('.'));
  return `${location.origin}${location.pathname}?${p}`;
}
function fill() {
  form.b.value = opt.budget; form.q.value = opt.q; form.n.value = opt.max; form.ram.value = opt.ram; form.ko.value = opt.ko ? 1 : 0;
}
function draw(push = true) {
  $('#won').textContent = won2(opt.budget);
  box.innerHTML = resultHtml(data, opt, base, true);
  if (push) history.replaceState(null, '', link());
}

form.addEventListener('input', () => {
  Object.assign(opt, { budget: +form.b.value, q: form.q.value, max: +form.n.value, ram: +form.ram.value, ko: form.ko.value === '1' });
  say(''); draw();
});
form.addEventListener('submit', (e) => e.preventDefault());
const tools = {
  undo() { opt.skip = []; opt.own = []; store.set('own', []); draw(); say('뺀 게임을 모두 되돌렸습니다.'); },
  async copy() {
    try { await navigator.clipboard.writeText(listText(data, opt, link())); say('구매 목록을 복사했습니다. 메모장이나 카톡에 붙여 넣으세요.'); }
    catch { say('복사가 막혀 있습니다. 주소창의 주소를 복사하면 같은 목록이 열립니다.'); }
  },
  async share() {
    const url = link();
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else { await navigator.clipboard.writeText(url); say('이 조합이 그대로 열리는 주소를 복사했습니다.'); }
    } catch (e) { if (e.name !== 'AbortError') say('주소창의 주소를 복사해서 보내 주세요.'); }
  },
  save() {
    const r = solve(data.games, opt);
    say(store.set('saved', { date: data.date, ids: r.picks.map((g) => g.id), total: r.total, url: link() })
      ? '이 기기에 저장했습니다. 다시 열면 가격이 얼마나 바뀌었는지 알려 드립니다.' : '이 브라우저에서는 저장할 수 없습니다.');
  },
};
box.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tool) return tools[b.dataset.tool]();
  const id = +b.closest('li').dataset.id, g = data.games.find((x) => x.id === id), k = b.dataset.do;
  opt[k] = opt[k].includes(id) ? opt[k].filter((x) => x !== id) : [...opt[k], id];
  if (k !== 'pin') opt.pin = opt.pin.filter((x) => x !== id);
  if (k === 'own') store.set('own', opt.own);
  draw();
  say(k === 'pin' ? '' : `${g.name} 대신 남은 돈으로 다시 골랐습니다.`);
  if (k === 'pin') box.querySelector(`li[data-id="${id}"] [data-do=pin]`)?.focus(); else note.focus({ preventScroll: true });
});

function welcome() {
  const s = store.get('saved', null), el = $('#saved');
  if (!s?.ids) return;
  const gs = s.ids.map((id) => data.games.find((g) => g.id === id)).filter((g) => g?.price);
  if (gs.length !== s.ids.length) return;
  const now = gs.reduce((a, g) => a + g.price, 0), d = now - s.total;
  el.innerHTML = `${day(s.date)}에 저장한 ${gs.length}개는 지금 <b>${won(now)}</b>, ${d ? `${won(Math.abs(d))} ${d < 0 ? '내렸습니다' : '올랐습니다'}` : '가격이 그대로입니다'}. <a>다시 보기</a>`;
  el.querySelector('a').href = s.url;
  el.hidden = false;
}

try {
  const res = await fetch(`${base}/data.json`);
  if (!res.ok) throw new Error(res.status);
  data = await res.json();
  opt = read(); fill(); draw(location.search !== ''); welcome();
  const old = Math.floor((Date.now() - Date.parse(`${data.date}T00:00:00+09:00`)) / 864e5);
  if (old >= 2) say(`스팀 가격을 ${old}일 동안 새로 받지 못했습니다. 사기 전에 스팀에서 가격을 확인하세요.`);
  form.querySelectorAll('[disabled]').forEach((x) => { x.disabled = false; });
} catch {
  say('게임 목록을 불러오지 못해 조건을 바꿀 수 없습니다. 아래는 미리 골라 둔 목록입니다. 새로 고쳐 다시 시도해 주세요.');
}
