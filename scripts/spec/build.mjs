/**
 * 동적 기획서 만들기 — 내용(docs/기획서)과 찍은 사진(out/spec/shots)으로 한 페이지를 만든다.
 *
 *   pnpm --filter @prologue/shared build && node scripts/spec/build.mjs
 *
 * 결과는 out/spec/index.html. 저장소에 넣지 않는다.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUNDLES, STATUS, embed, loadBundles, loadDuties, pageData } from './content.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const shared = path => createRequire(import.meta.url)(join(ROOT, 'packages/shared/dist', path));
const { POLICY } = shared('policy.js');
const { GALPI_COPY } = shared('galpi/copy.js');

const { bundles, fixes, duties } = pageData(await loadBundles(), { duties: await loadDuties(), policy: POLICY, copy: GALPI_COPY, hasShot: file => existsSync(join(ROOT, 'out/spec/shots', file)) });
const day = at => new Date(at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' });
const madeAt = day(Date.now());
const shots = join(ROOT, 'out/spec/shots');
// 가장 오래된 사진의 날 — 글만 고친 날과 다를 수 있다
const shotAt = day(Math.min(...readdirSync(shots).map(f => statSync(join(shots, f)).mtimeMs)));
const html = readFileSync(join(HERE, 'page.html'), 'utf8')
  .replace('__DATA__', () => embed({ bundles, fixes, duties, all: BUNDLES, status: STATUS, madeAt, shotAt }));
writeFileSync(join(ROOT, 'out/spec/index.html'), html);
const states = bundles.flatMap(b => b.screens.flatMap(s => s.states));
console.log(`묶음 ${bundles.length} · 화면 ${bundles.flatMap(b => b.screens).length} · 상태 ${states.length} · 정할 것 ${bundles.flatMap(b => b.asks ?? []).length} · 고칠 것 ${fixes.length} · 할 일 ${duties.length}`);
