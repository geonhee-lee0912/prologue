/**
 * 동적 기획서의 화면 찍기 — 앱을 웹으로 띄워 예시 계정의 상태를 넣고 찍는다. 앱 코드는 바꾸지 않는다.
 *
 *   node scripts/spec/capture.mjs [묶음 id …]
 *
 * 앱이 떠 있지 않으면 직접 띄우고 끝나면 내린다. 사진은 out/spec/shots 에 쌓인다(저장소에 넣지 않음).
 * Playwright 는 저장소 의존성이 아니다 — 클라우드 세션에는 미리 깔려 있다.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundles, shotName } from './content.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.SPEC_PORT ?? 8090);
const BASE = `http://localhost:${PORT}`;
const OUT = join(ROOT, 'out/spec/shots');
/** 다시 찍어도 날짜와 남은 시간이 같게 — 수요일 저녁 7시 20분(한국) */
const NOW = new Date('2026-12-23T19:20:00+09:00');
const AT_ONCE = 6;
const { chromium } = createRequire(import.meta.url)('playwright');

const up = () => fetch(BASE, { signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);

async function startApp() {
  if (await up()) return () => {};
  const app = spawn(process.execPath, [join(ROOT, 'node_modules/expo/bin/cli'), 'start', '--web', '--port', String(PORT), '--offline'], {
    cwd: join(ROOT, 'apps/mobile'), stdio: 'ignore', env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', TZ: 'Asia/Seoul' },
  });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise(r => setTimeout(r, 1000));
  return () => app.kill();
}

/** 앱 안의 상태 저장소·예시 상태를 찾아 window.app 으로 건넨다 */
function openApp() {
  const find = path => {
    for (const [id, m] of window.__r.getModules()) if (m.verboseName?.endsWith(path)) return window.__r(id);
    throw new Error(`앱에서 ${path} 를 찾지 못했다`);
  };
  const { useAppStore } = find('state/app-store.ts');
  window.app = {
    find,
    set: value => useAppStore.setState(value),
    get: () => useAppStore.getState(),
    go: path => find('expo-router/build/imperative-api.js').router.replace(path),
  };
}

async function shoot(browser, { screen, state }) {
  const { shot } = state;
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  // 앱의 휴대폰 미리보기와 같은 이름 — 위아래 안전 영역과 예시 주소가 켜진다
  await context.addInitScript(() => { window.name = 'prologue-device-frame'; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.split('\n')[0]));
  await page.clock.setFixedTime(NOW);
  try {
    await page.goto(BASE + (shot.open ?? '/friends'), { waitUntil: 'load', timeout: 90_000 });
    await page.waitForFunction(() => document.body.innerText.trim().length > 5, null, { timeout: 30_000 });
    await page.evaluate(openApp);
    if (shot.setup) await page.evaluate(shot.setup);
    if (shot.go) await page.evaluate(path => window.app.go(path), shot.go);
    await page.waitForTimeout(900);
    for (const label of shot.tap ?? []) {
      await page.getByText(label, { exact: true }).last().click();
      await page.waitForTimeout(500);
    }
    // 긴 화면은 끝까지 담는다 — 기획서에서 휴대폰 안을 굴려 본다
    if (!shot.fixed) {
      const more = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('div')]
        .filter(el => el.clientHeight > 200 && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.offsetParent)
        .map(el => el.scrollHeight - el.clientHeight)));
      if (more > 8) {
        await page.setViewportSize({ width: 375, height: Math.min(812 + more, 3200) });
        await page.waitForTimeout(400);
      }
    }
    if (shot.expect) await page.getByText(shot.expect).first().waitFor({ timeout: 3000 });
    await page.screenshot({ path: join(OUT, shotName(screen, state)), type: 'jpeg', quality: 84 });
    if (errors.length) throw new Error(errors[0]);
    return null;
  } catch (error) {
    return `${screen.id}/${state.id}: ${error.message.split('\n')[0]}`;
  } finally {
    await context.close();
  }
}

const only = process.argv.slice(2);
// 운영 도구(넓은 화면)는 capture-admin.mjs 가 찍는다
const bundles = (await loadBundles()).filter(b => !b.wide && (!only.length || only.includes(b.id)));
const jobs = bundles.flatMap(b => b.screens.flatMap(screen => screen.states.filter(s => s.shot).map(state => ({ screen, state }))));
mkdirSync(OUT, { recursive: true });
const stopApp = await startApp();
const browser = await chromium.launch();
const failed = [];
try {
  // 첫 장이 앱을 묶는 동안 나머지가 함께 기다리지 않게 하나 먼저
  const first = jobs.shift();
  if (first) failed.push(await shoot(browser, first));
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) failed.push(await shoot(browser, job));
  }));
} finally {
  await browser.close();
  stopApp();
}
const problems = failed.filter(Boolean);
console.log(`찍음 ${failed.length - problems.length} · 실패 ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
process.exitCode = problems.length ? 1 : 0;
