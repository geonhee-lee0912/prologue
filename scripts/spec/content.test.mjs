import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBundle, embed, fillPolicy, pageData } from './content.mjs';

test('정책 자리를 앱의 값으로 채운다', () => {
  assert.equal(fillPolicy('기한은 {introduction.letterExpiryHours}시간', { introduction: { letterExpiryHours: 72 } }), '기한은 72시간');
});

test('없는 정책 값이나 아직 정하지 않은 값(null)이면 멈춘다', () => {
  assert.throws(() => fillPolicy('{introduction.typo}', { introduction: {} }), /정책 값이 없다/);
  assert.throws(() => fillPolicy('{light.cap}', { light: { cap: null } }), /정책 값이 없다/);
});

test('상태·근거가 빠진 규칙과 추천이 없는 정할 것을 찾는다', () => {
  const problems = checkBundle({ id: 'x', screens: [{ id: 's', rules: [{ text: 'a', status: 'done' }], states: [{ id: 'one', rules: [{ text: 'b', status: '?', from: 'c' }] }] }], asks: [{ q: 'q', from: 'f' }] });
  assert.equal(problems.length, 3);
});

const POLICY = { introduction: { letterExpiryHours: 72 } };
const COPY = { letter: { arrived: '편지 한 통 가져왔어요.' } };
const bundle = () => ({ id: 'letters', title: '소개 편지', lead: '', flow: [], policy: [], asks: [{ q: '{introduction.letterExpiryHours}시간?', now: '', options: [], pick: 'p', from: 'f', screen: 's', no: 1 }],
  screens: [{ id: 's', title: 'S', about: '', path: '', rules: [], says: [['올 때', 'letter.arrived']],
    states: [{ id: 'one', name: '하나', note: '기한 {introduction.letterExpiryHours}시간', shot: { setup: 'window.app' } }] }] });

test('페이지에 싣는 내용은 숫자와 갈피의 말이 채워지고 찍는 법은 빠진다', () => {
  const { bundles: [page] } = pageData([bundle()], { policy: POLICY, copy: COPY, hasShot: () => true });
  assert.equal(page.screens[0].states[0].note, '기한 72시간');
  assert.equal(page.asks[0].q, '72시간?');
  assert.deepEqual(page.screens[0].says, [['올 때', '편지 한 통 가져왔어요.']]);
  assert.equal(page.screens[0].states[0].img, 'shots/s-one.jpg');
  assert.ok(!JSON.stringify(page).includes('window.app'));
});

test('사진이 없거나 정할 것이 없는 화면을 가리키면 멈춘다', () => {
  assert.throws(() => pageData([bundle()], { policy: POLICY, copy: COPY, hasShot: () => false }), /s\/one: 사진이 없다/);
  const wrong = bundle();
  wrong.asks[0].screen = 'nope';
  assert.throws(() => pageData([wrong], { policy: POLICY, copy: COPY, hasShot: () => true }), /없는 화면/);
});

test('내용에 태그가 있어도 페이지의 스크립트를 끊지 못한다', () => {
  assert.ok(!embed([{ t: '</script><b>' }]).includes('<'));
  assert.deepEqual(JSON.parse(embed([{ t: '</script>' }])), [{ t: '</script>' }]);
});

test('정할 것의 번호는 고정이다 — 빠지거나 겹치면 멈춘다', () => {
  const twice = bundle();
  twice.asks = [{ ...twice.asks[0], no: 1 }, { ...twice.asks[0], no: 1 }, { ...twice.asks[0], no: undefined }];
  assert.throws(() => pageData([twice], { policy: POLICY, copy: COPY, hasShot: () => true }), /번호가 겹친다: 1[\s\S]*번호가 없다/);
});

const options = { policy: POLICY, copy: COPY, hasShot: () => true };
const second = { id: 't', title: 'T', about: '', path: '', rules: [], states: [{ id: 'one', name: '첫 상태', note: '' }] };

test('화면마다 그 화면의 정할 것·고칠 것·할 일이 실린다 — 다른 화면에 적었어도 on 으로 가리키면 함께', () => {
  const b = bundle();
  b.screens.push(structuredClone(second));
  b.asks[0].on = ['t'];
  b.policy = [{ title: '주제', rules: [{ text: '정책 어긋남', status: 'fix', from: 'f', on: ['t'] }] }];
  b.screens[0].states[0].rules = [{ text: '상태 어긋남', status: 'fix', from: 'f', on: ['t'] }];
  const page = pageData([b], { ...options, duties: [{ title: '계약', what: 'w', why: 'y', when: 'n', from: 'f', on: ['s'] }] });
  const [s, t] = page.bundles[0].screens;
  assert.deepEqual([s.asks, t.asks], [[1], [1]]);
  assert.deepEqual(s.fixes.map(f => page.fixes[f].text), ['상태 어긋남']);
  assert.deepEqual(t.fixes.map(f => page.fixes[f].text), ['정책 어긋남', '상태 어긋남']);
  assert.deepEqual(page.fixes[1].on, ['s', 't']);
  assert.deepEqual([s.duties, t.duties], [[0], []]);
});

test('어느 화면에도 실리지 않는 고칠 것·정할 것과 없는 화면을 가리키는 on 을 찾는다', () => {
  const lost = bundle();
  lost.policy = [{ title: '주제', rules: [{ text: '갈 곳 없음', status: 'fix', from: 'f' }] }];
  assert.throws(() => pageData([lost], options), /갈 곳 없음.*화면이 없다/);
  const unasked = bundle();
  unasked.screens.push({ ...structuredClone(second), rules: [{ text: '물음 없음', status: 'ask', from: 'f' }] });
  assert.throws(() => pageData([unasked], options), /t: 정할 것이라 적었는데 물음이 없다/);
  const typo = bundle();
  typo.asks[0].on = ['nope'];
  assert.throws(() => pageData([typo], options), /없는 화면/);
});
