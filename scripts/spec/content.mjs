/** 동적 기획서의 내용 읽기 — 묶음 순서, 정책 숫자 채우기, 빠진 것 찾기 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../docs/기획서');

/** 설계 5장의 순서. 내용 파일이 아직 없는 묶음은 "다음에 채울 묶음"으로 보인다 */
export const BUNDLES = [
  ['join', '가입과 프로필'], ['home', '홈과 갈피'], ['letters', '소개 편지'], ['rooms', '대화와 약속'],
  ['conduct', '무시·노쇼·기다림'], ['shop', '상점·설정·안전'], ['admin', '운영 도구'],
];

/** 앱에 있음(서버까지) · 화면만(예시로만 움직임) · 아직 · 고칠 것(정한 것과 앱이 다름) · 정할 것 */
export const STATUS = { done: '앱에 있음', demo: '화면만', todo: '아직', fix: '고칠 것', ask: '정할 것' };

export const shotName = (screen, state) => `${screen.id}-${state.id}.jpg`;

/** 운영자가 직접 할 일 — 화면이 아니라 계약·등록·법률 확인 */
export const loadDuties = async () => (await import(pathToFileURL(join(DIR, 'duties.mjs')).href)).default;

export async function loadBundles() {
  const found = BUNDLES.filter(([id]) => existsSync(join(DIR, `${id}.mjs`)));
  return Promise.all(found.map(async ([id, title]) => ({ id, title, ...(await import(pathToFileURL(join(DIR, `${id}.mjs`)).href)).default })));
}

/** `{introduction.letterExpiryHours}` 자리를 앱이 쓰는 정책 값으로 채운다. 없는 값이면 멈춘다 */
export function fillPolicy(text, policy) {
  return text.replace(/\{([\w.]+)\}/g, (_, path) => {
    const value = path.split('.').reduce((at, key) => at?.[key], policy);
    if (typeof value !== 'number' && typeof value !== 'string') throw new Error(`정책 값이 없다: ${path}`);
    return String(value);
  });
}

/** 규칙마다 상태와 근거가 있어야 하고, 정할 것에는 추천이 있어야 한다 */
export function checkBundle(bundle) {
  const problems = [];
  const rules = (where, list = []) => list.forEach((r, i) => {
    if (!STATUS[r.status]) problems.push(`${where} 규칙 ${i + 1}: 상태가 없다`);
    if (!r.from) problems.push(`${where} 규칙 ${i + 1}: 근거가 없다`);
  });
  rules(`${bundle.id} 정책`, bundle.policy?.flatMap(p => p.rules));
  for (const screen of bundle.screens) {
    rules(screen.id, screen.rules);
    const ids = screen.states.map(s => s.id);
    if (new Set(ids).size !== ids.length) problems.push(`${screen.id}: 상태 이름이 겹친다`);
    for (const state of screen.states) rules(`${screen.id}/${state.id}`, state.rules);
  }
  for (const ask of bundle.asks ?? []) if (!ask.pick || !ask.from) problems.push(`${bundle.id} 정할 것 "${ask.q}": 추천이나 근거가 없다`);
  return problems;
}

/** 페이지에 실을 내용 — 숫자와 갈피의 말을 채우고, 찍는 법은 빼고, 어긋난 것이 있으면 멈춘다 */
export function pageData(bundles, { policy, copy, hasShot, duties = [] }) {
  const problems = bundles.flatMap(checkBundle);
  const screens = new Map(bundles.flatMap(b => b.screens.map(s => [s.id, s])));
  const fill = value => typeof value === 'string' ? fillPolicy(value, policy)
    : Array.isArray(value) ? value.map(fill)
      : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v)])) : value;
  // 운영자가 번호로 답한다 — 순서가 바뀌어도 같은 번호가 같은 물음을 가리켜야 한다
  const numbers = new Set();
  for (const b of bundles) for (const ask of b.asks ?? []) {
    if (!ask.no) problems.push(`정할 것 "${ask.q}": 번호가 없다`);
    else if (numbers.has(ask.no)) problems.push(`정할 것 번호가 겹친다: ${ask.no}`);
    numbers.add(ask.no);
    const target = screens.get(ask.screen);
    if (!target || (ask.state && !target.states.some(s => s.id === ask.state))) problems.push(`정할 것 "${ask.q}": 없는 화면을 가리킨다`);
  }
  // 고칠 것은 적힌 화면과 on 으로 가리킨 화면 모두에 보인다. 정책에 적은 것은 on 이 있어야 갈 곳이 생긴다
  const known = (what, on = []) => on.filter(id => !screens.has(id)).forEach(id => problems.push(`${what}: 없는 화면을 가리킨다 ${id}`));
  const fixesOf = b => [...b.policy.flatMap(p => p.rules.map(rule => ({ rule, home: [] }))),
    ...b.screens.flatMap(s => [...s.rules.map(rule => ({ rule, home: [s.id] })), ...s.states.flatMap(x => (x.rules ?? []).map(rule => ({ rule, home: [s.id], state: x.id })))])]
    .filter(({ rule }) => rule.status === 'fix')
    .map(({ rule, home, state }) => {
      known(`고칠 것 "${rule.text}"`, rule.on);
      const on = [...new Set([...home, ...(rule.on ?? [])])];
      if (!on.length) problems.push(`고칠 것 "${rule.text}": 보일 화면이 없다`);
      return { text: rule.text, when: rule.when, from: rule.from, state, on };
    });
  const fixes = bundles.flatMap(fixesOf);
  const asks = bundles.flatMap(b => b.asks ?? []);
  for (const ask of asks) known(`정할 것 "${ask.q}"`, ask.on);
  for (const duty of duties) {
    known(`할 일 "${duty.title}"`, duty.on);
    if (!duty.what || !duty.why || !duty.when || !duty.from) problems.push(`할 일 "${duty.title}": 무엇을·왜·언제·근거가 있어야 한다`);
  }
  const at = (list, id) => list.flatMap((item, i) => item.on?.includes(id) ? [i] : []);
  const asksAt = id => asks.filter(a => a.screen === id || a.on?.includes(id)).map(a => a.no).sort((a, b) => a - b);
  for (const [id, s] of screens) {
    if ([...s.rules, ...s.states.flatMap(x => x.rules ?? [])].some(r => r.status === 'ask') && !asksAt(id).length) problems.push(`${id}: 정할 것이라 적었는데 물음이 없다`);
  }
  const data = bundles.map(b => ({ ...b, screens: b.screens.map(screen => ({
    ...screen,
    asks: asksAt(screen.id), fixes: at(fixes, screen.id), duties: at(duties, screen.id),
    says: screen.says?.map(([when, path]) => {
      const line = path.split('.').reduce((at, key) => at?.[key], copy);
      if (typeof line !== 'string') problems.push(`${screen.id}: 갈피의 말이 없다 ${path}`);
      return [when, line];
    }),
    states: screen.states.map(({ shot, ...state }) => {
      const file = shotName(screen, state);
      if (shot && !hasShot(file)) problems.push(`${screen.id}/${state.id}: 사진이 없다`);
      return { ...state, img: shot ? `shots/${file}` : undefined };
    }),
  })) }));
  if (problems.length) throw new Error(problems.join('\n'));
  return fill({ bundles: data, fixes, duties });
}

/** 페이지 안에 넣는 JSON — 태그로 읽히지 않게 */
export const embed = data => JSON.stringify(data).replace(/</g, '\\u003c');
