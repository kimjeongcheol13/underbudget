// GenRank.com에서 PC 게임 질문의 최신 답변을 읽어 data/genrank.json에 저장한다.
// 새 주 측정이 끝나지 않았으면 저장해 둔 것을 그대로 쓴다. 키는 환경변수로만 읽고 출력하지 않는다.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

export const QUESTIONS = [
  'gaming-pc-best-general-2', 'gaming-pc-best-general-5', 'gaming-pc-best-general-4',
  'pc-games-newcomers-ko', 'pc-games-all-time-ko', 'indie-games-casual-players-ko',
  'indie-games-ever-made-ko', 'indie-games-innovative-ko', 'gaming-indie-best-general',
];
const API = 'https://www.genrank.com/api/v2';
const FILE = new URL('../data/genrank.json', import.meta.url);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path) {
  const res = await fetch(API + path, {
    headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` },
    redirect: 'error', signal: AbortSignal.timeout(60_000),
  });
  console.log(`${path.split('?')[0]} → ${res.status}`);
  if (!res.ok) throw new Error(`GenRank 응답 ${res.status}`);
  return res.json();
}

// 답변 원문은 저장하지 않는다. 이름, 순서, 어느 AI인지만 남긴다.
export function trim(results) {
  return results.map((r) => ({
    slug: r.question.slug, text: r.question.text, week: r.week_start,
    answers: r.responses.map((a) => ({
      ai: r.models.find((m) => m.model_id === a.model_id)?.name ?? a.model_id,
      ok: a.status === 'ok',
      names: a.entities.map((e) => ({ name: e.name, slug: e.slug })),
    })),
  }));
}

if (process.argv[1]?.endsWith('genrank.mjs')) {
  if (!process.env.GENRANK_API_KEY) throw new Error('GENRANK_API_KEY가 없습니다');
  const old = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => null);
  const { runs } = await get('/runs?language=ko');
  const latest = runs.filter((r) => r.status === 'completed').map((r) => r.week_start).sort().at(-1);
  const same = old && old.week >= latest && QUESTIONS.every((q) => old.questions.some((o) => o.slug === q));
  if (same) {
    console.log(`이미 최신 주(${old.week})입니다`);
  } else {
    await wait(7000);
    const { results, missing } = await get(`/questions/results?language=ko&slugs=${QUESTIONS.join(',')}`);
    if (missing?.length) console.log('없는 질문:', missing.join(', '));
    const questions = trim(results);
    if (!questions.length) throw new Error('받은 질문이 없습니다');
    await mkdir(new URL('../data/', import.meta.url), { recursive: true });
    await writeFile(FILE, JSON.stringify({ week: questions.map((q) => q.week).sort().at(-1), questions }, null, 1));
    console.log(`질문 ${questions.length}개, 이름 ${new Set(questions.flatMap((q) => q.answers.flatMap((a) => a.names.map((n) => n.name)))).size}개 저장`);
  }
}
