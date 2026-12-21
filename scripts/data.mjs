// data/의 세 파일을 합쳐 화면이 쓰는 데이터 하나로 만든다.
import { readFile } from 'node:fs/promises';
const load = (n) => readFile(new URL(`../data/${n}.json`, import.meta.url), 'utf8').then(JSON.parse);

const KOREAN = 'gaming-indie-best-general'; // "한국 인디 게임 추천해 줘"

export function merge(genrank, names, steam, abroad = {}) {
  const games = new Map(), lost = new Map(), foreign = new Map();
  for (const q of genrank.questions) for (const a of q.answers) for (const { name, slug } of a.names) {
    const id = names[name], s = Number.isInteger(id) && steam.games[id];
    if (!s) {
      const why = typeof id === 'string' ? id : id ? '한국 스팀에서 열리지 않음' : '아직 짝을 확인하지 않음';
      const l = lost.get(name) ?? { name, slug, why, said: {} };
      (l.said[q.slug] ??= []).includes(a.ai) || l.said[q.slug].push(a.ai);
      lost.set(name, l);
      continue;
    }
    // 한국 게임을 물었는데 해외 게임이 나온 답은 그 질문에서만 뺀다.
    if (q.slug === KOREAN && abroad[id]) {
      const f = foreign.get(id) ?? { name: s.name, slug, why: `${abroad[id]} 개발`, said: { [KOREAN]: [] } };
      f.said[KOREAN].includes(a.ai) || f.said[KOREAN].push(a.ai);
      foreign.set(id, f);
      continue;
    }
    const g = games.get(id) ?? { ...s, slug, called: name, said: {} };
    (g.said[q.slug] ??= []).includes(a.ai) || g.said[q.slug].push(a.ai);
    games.set(id, g);
  }
  return {
    week: genrank.week, date: steam.date, dateBefore: steam.dateBefore ?? null,
    questions: genrank.questions.map((q) => ({ slug: q.slug, text: q.text, ais: q.answers.filter((a) => a.ok).length })),
    games: [...games.values()], lost: [...lost.values()], foreign: [...foreign.values()],
  };
}
export const loadAll = async () => merge(await load('genrank'), await load('names'), await load('steam'), await load('not-korean'));
