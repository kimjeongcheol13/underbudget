// 공유 그림(1200×630)을 크롬으로 찍어 site/og/에 넣는다. build.mjs 다음에 실행한다.
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, won, won2 } from '../src/view.mjs';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const chrome = process.env.CHROME ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const cards = JSON.parse(await readFile(join(site, 'og.json'), 'utf8'));
// 윈도우 크롬은 꺼진 뒤 1분 넘게 파일을 잡고 있어 지우기 어렵다. 폴더 하나(약 20MB)를 계속 다시 쓴다.
const tmp = join(tmpdir(), 'underbudget-og');
await mkdir(join(site, 'og'), { recursive: true });
const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${tmp}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const closed = new Promise((ok) => proc.once('exit', ok));
try {
  const root = await new Promise((ok, no) => {
    let log = '';
    proc.stderr.on('data', (d) => { const m = (log += d).match(/ws:\/\/([^/]+)\//); if (m) ok(m[1]); });
    proc.once('error', no);
    setTimeout(() => no(new Error('크롬이 켜지지 않습니다')), 30_000).unref();
  });
  const tab = (await (await fetch(`http://${root}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map();
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (m) => { const r = JSON.parse(m.data); waiting.get(r.id)?.(r); waiting.delete(r.id); };
  let id = 0;
  const send = async (method, params = {}) => {
    const r = await new Promise((ok) => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
    if (r.error || r.result.exceptionDetails) throw new Error(`${method}: ${JSON.stringify(r.error ?? r.result.exceptionDetails).slice(0, 200)}`);
    return r.result;
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  for (const c of cards) {
    const png = join(site, 'og', `${c.key}.png`);
    const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:SUIT;src:url(https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#131311;color:#f3f0e7;font-family:SUIT,sans-serif;padding:44px 48px;display:flex;flex-direction:column;gap:24px;overflow:hidden}
h1{font-size:62px;letter-spacing:-.035em;line-height:1.2}h1 b{color:#e9b84a}p{display:flex;justify-content:space-between;font-size:30px;font-weight:700}p span{color:#aaa698;font-weight:500;margin-left:18px}
.bar{flex:1;display:flex;gap:4px;min-height:0}.bar i{min-width:70px;background:center/cover}.bar u{border:1px dashed #6b6757}</style>
<h1><b>${won2(c.budget)}</b>으로 ${esc(c.label)} ${c.picks.length}개</h1><div class="bar">${c.picks.map((g) => `<i style="flex:${g.price} 1 0;background-image:url('${esc(g.img)}')"></i>`).join('')}${c.left > 0 ? `<u style="flex:${c.left} 1 0"></u>` : ''}</div>
<p>${won(c.total)}${c.full > c.total ? ` <span>정가 ${won(c.full)}</span>` : ''}<span style="margin-left:auto">언더버짓, 출처: GenRank.com</span></p>`;
    // 글꼴과 게임 그림이 다 뜬 뒤에 찍는다. 그림이 하나라도 안 뜨면 멈춘다.
    await send('Runtime.evaluate', { awaitPromise: true, expression: `(async () => {
      document.open(); document.write(${JSON.stringify(html)}); document.close();
      await document.fonts.load('700 60px SUIT', '게임'); await document.fonts.ready;
      await Promise.all(${JSON.stringify(c.picks.map((g) => g.img))}.map((u) => new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = () => no(new Error(u)); i.src = u; })));
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    })()` });
    await writeFile(png, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    if ((await stat(png)).size < 20_000) throw new Error(`그림이 비었습니다: ${c.key}`);
  }
  console.log(`공유 그림 ${cards.length}장, ${Math.round(performance.now() / 1000)}초`);
  // 강제로 끄면 윈도우에서 자식 프로세스가 남으므로 스스로 닫게 한다.
  ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
  await Promise.race([closed, new Promise((ok) => setTimeout(ok, 10_000))]);
} finally {
  if (proc.exitCode === null) proc.kill();
  // 크롬이 남긴 출력 통로가 열려 있으면 노드가 끝나지 않는다.
  proc.stderr.destroy();
  proc.unref();
}
