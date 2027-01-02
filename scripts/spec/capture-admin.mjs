/**
 * 운영 도구 화면 찍기 — apps/admin 을 임시 폴더로 복사해 띄우고, 가짜 응답 서버를 붙인다.
 * 실제 API·Supabase 에 닿지 않는다. 저장소 파일은 바꾸지 않는다(사진만 out/spec/shots 에).
 *   node scripts/spec/capture-admin.mjs [화면-상태 …]
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const HERE = mkdtempSync(join(tmpdir(), 'spec-admin-'));
const APP = join(HERE, 'ws/apps/admin');
const OUT = join(ROOT, 'out/spec/shots');
const API = 3911, WEB = 3912;
const { chromium } = createRequire(import.meta.url)('playwright');

// ── 가짜 응답: 지금 서버가 실제로 채우는 칸만 채운다 (옛 칸은 서버처럼 비워 둔다)
const at = s => new Date(`2026-12-${s}+09:00`).toISOString();
/** 운영 도구는 만 나이만 받는다 — 예시 나이는 찍는 날(2026-12-23) 기준 */
const who = (id, gender, birthYear, region1, status = 'active') => ({ id, gender, age: 2026 - birthYear - 1, region1, region2: null, status });
const A = who('ex-01', 'female', 1995, '서울 마포구'), B = who('ex-02', 'male', 1993, '서울 성동구');
const report = (id, reportType, status, day, target = B) => ({ id, reportType, status, createdAt: at(day), reporter: A, targetUser: target });
const reports = [report('r1', 'rude_message', 'pending', '23T14:10'), report('r2', 'scam_or_money_request', 'pending', '22T21:35', who('ex-03', 'male', 1990, '경기 성남시'))];
const doneReport = report('r3', 'external_contact_pressure', 'resolved', '18T11:20');
const detail = r => ({ ...r, description: '첫인사부터 반말을 하고, 싫다고 했는데도 계속 외모 이야기를 했어요.', resolutionNote: r.status === 'resolved' ? '확인함. 첫 번째 신고라 기록만 남김.' : null,
  resolvedAt: r.status === 'resolved' ? at('19T10:05') : null, reporter: A, targetUser: { ...r.targetUser, profile: { jobCategory: null, intro: null }, pastReportCount: 1 }, conversation: null, reportedMessage: null });
const appeal = (id, notice, sent, decision = null, decidedAt = null) => ({ id, noticedAt: at(notice), appealAt: at(sent), decision, decidedAt });
const appeals = [appeal('n1', '21T10:00', '22T09:12'), appeal('n2', '21T10:00', '23T08:40')];
const decided = [appeal('n3', '14T10:00', '15T20:02', 'accepted', at('16T11:00')), appeal('n4', '14T10:00', '14T13:30', 'rejected', at('15T10:20'))];
const appealDetail = c => ({ ...c, userId: 'ex-02', memo: c.decision ? '두 약속 모두 미리 바꾸자고 한 기록이 있어 받아들임.' : null,
  appealText: '두 번째 약속 날에는 갑자기 [가림] 때문에 병원에 있었어요. 미리 말하지 못해 미안합니다.',
  appointments: [{ when: at('06T18:00'), myAttendance: 'postponed', triedToChange: true }, { when: at('13T14:00'), myAttendance: null, triedToChange: false }], past: [] });
const user = (id, gender, birthYear, region1, day, extra = {}) => ({ ...who(id, gender, birthYear, region1), membershipType: 'free', createdAt: at(day), loginProvider: 'kakao', identityVerified: true, faceMatchStatus: 'not_submitted', reportsReceivedCount: 0, ...extra });
const users = [user('ex-04', 'female', 1997, '미설정', '23T12:40', { status: 'pending' }), user('ex-01', 'female', 1995, '서울 마포구', '20T19:05'),
  user('ex-02', 'male', 1993, '서울 성동구', '19T22:18', { loginProvider: 'apple', reportsReceivedCount: 2 }), user('ex-03', 'male', 1990, '경기 성남시', '18T09:30', { status: 'suspended', reportsReceivedCount: 1 })];
const userDetail = u => ({ ...u, profile: { intro: null, jobCategory: null, lifestyleTags: [], completionScore: 0 },
  verification: { identityVerifiedAt: u.createdAt, faceVerifiedAt: null, ageVerified: true, mannerPledgeAgreed: false, singlePledgeAgreed: false, employmentVerificationStatus: 'not_submitted' },
  relationshipPreference: null, withdrawnAt: null, suspensionReason: u.status === 'suspended' ? 'profile' : null, lastReports: u.reportsReceivedCount ? [{ id: 'r1', reportType: 'rude_message', status: 'pending', createdAt: at('23T14:10'), isReporter: false }] : [] });
const photos = [{ id: 'p1', userId: 'ex-01', photoType: 'profile', isMain: true, moderationFlags: ['예시: 얼굴 없음'], signedUrl: `http://localhost:${API}/photo`, createdAt: at('23T13:00'), user: { gender: 'female', birthYear: 1995, region1: '서울 마포구' } }];
const inquiry = (id, kind, day, userId, body, extra = {}) => ({ id, kind, createdAt: at(day), answeredAt: null, body, email: 'name@example.com', memo: null, userId, ...extra });
const inquiries = [inquiry('q1', 'account', '22T18:20', 'ex-03', '프로필 사진은 제가 맞아요. 다시 확인해 주세요.'), inquiry('q2', 'service', '23T09:05', 'ex-01', '멤버십을 멈추면 연결권은 어떻게 되나요?'), inquiry('q3', 'service', '23T11:40', 'ex-02', '알림이 오지 않아요.')];
const answered = inquiry('q4', 'service', '19T20:10', 'ex-02', '연결권이 어떻게 쓰였는지 궁금해요.', { answeredAt: at('20T10:30'), memo: '이메일로 답함. 연결권이 쓰이는 때를 설명함.' });
const inquiryDetail = ({ userId, ...q }) => ({ ...q, user: { id: userId, status: users.find(u => u.id === userId).status, suspensionReason: userId === 'ex-03' ? 'profile' : null } });
let empty = false;
const page = items => ({ items: empty ? [] : items, total: empty ? 0 : items.length });

function answer(method, url) {
  const p = url.pathname.replace('/api/v1/admin', ''), s = url.searchParams.get('status');
  if (p === '/auth/login') return null;
  if (p === '/reports') return page(s === 'resolved' ? [doneReport] : s === 'all' ? [...reports, doneReport] : reports);
  if (p.startsWith('/reports/')) return detail([...reports, doneReport].find(r => r.id === p.split('/')[2]));
  if (p === '/no-show-appeals') return page(s === 'decided' ? decided : s === 'all' ? [...appeals, ...decided] : appeals);
  if (p.startsWith('/no-show-appeals/')) return appealDetail([...appeals, ...decided].find(r => r.id === p.split('/')[2]));
  if (p === '/inquiries') return page(s === 'answered' ? [answered] : s === 'all' ? [...inquiries, answered] : inquiries);
  if (p.startsWith('/inquiries/')) return inquiryDetail([...inquiries, answered].find(q => q.id === p.split('/')[2]));
  if (p === '/users') return page(users);
  if (p.startsWith('/users/')) return userDetail(users.find(u => u.id === p.split('/')[2]));
  if (p === '/reviews/photos/pending') return empty ? [] : photos;
  if (p === '/reviews/employment/pending') return [];
  return undefined;
}
const api = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${API}`);
  if (url.pathname === '/photo') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(readFileSync(join(ROOT, 'docs/previews/onboarding/intro-envelope.png')));
  const isLogin = url.pathname.endsWith('/auth/login');
  let body = ''; req.on('data', d => { body += d; }); req.on('end', () => {
    const fail = isLogin && body.includes('wrong');
    const data = isLogin ? { accessToken: 'fake', admin: { id: 'ex-admin', email: 'admin@example.com', role: 'owner' } } : answer(req.method, url);
    res.writeHead(fail ? 401 : data === undefined ? 404 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(fail ? { error: { code: 'UNAUTHORIZED', message: '이메일 또는 비밀번호가 올바르지 않습니다.' } } : data === undefined ? { error: { code: 'NOT_FOUND', message: '없음' } } : { data }));
  });
}).listen(API);

// ── 앱 복사 (같은 폴더 깊이로 두어 상위 설정을 그대로 읽는다)
mkdirSync(APP, { recursive: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'apps/admin'), APP, { recursive: true, filter: f => !/\/(node_modules|\.next|tsconfig\.tsbuildinfo)(\/|$)/.test(f.slice(ROOT.length)) && !/\/\.env(?!\.example)/.test(f) });
cpSync(join(ROOT, 'tsconfig.base.json'), join(HERE, 'ws/tsconfig.base.json'));
symlinkSync(join(ROOT, 'node_modules'), join(HERE, 'ws/node_modules'));
if (existsSync(join(ROOT, 'apps/admin/node_modules'))) symlinkSync(join(ROOT, 'apps/admin/node_modules'), join(APP, 'node_modules'));
const web = spawn(process.execPath, [join(ROOT, 'node_modules/next/dist/bin/next'), 'dev', '-p', String(WEB)], {
  cwd: APP, stdio: ['ignore', 'inherit', 'inherit'],
  env: { PATH: process.env.PATH, HOME: process.env.HOME, TZ: 'Asia/Seoul', NEXT_TELEMETRY_DISABLED: '1', ADMIN_API_BASE_URL: `http://localhost:${API}/api/v1`, ADMIN_SESSION_SECRET: 'x'.repeat(40) },
});
const BASE = `http://localhost:${WEB}`;
const font = w => readFileSync(join(ROOT, `apps/mobile/assets/fonts/Pretendard-${w}.otf`)).toString('base64');
// 이 컴퓨터에는 한글 글꼴이 없어 앱의 글꼴을 입힌다 — 실제 운영 도구는 보는 컴퓨터의 글꼴로 보인다
const css = [['Regular', 400], ['Medium', 500], ['SemiBold', 600]].map(([n, w]) => `@font-face{font-family:P;font-weight:${w};src:url(data:font/otf;base64,${font(n)})}`).join('') + '*{font-family:P,sans-serif!important} nextjs-portal{display:none!important}';

const only = process.argv.slice(2);
let failed = 0;
try {
  for (let i = 0; i < 60 && !(await fetch(`${BASE}/login`).then(r => r.ok, () => false)); i++) await new Promise(r => setTimeout(r, 1000));
  const { default: bundle } = await import(join(ROOT, 'docs/기획서/admin.mjs'));
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1.5, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const tab = await context.newPage();
  const login = async (pw = 'example-pass') => { await tab.goto(`${BASE}/login`); await tab.waitForTimeout(800); await tab.fill('input[type=email]', 'admin@example.com'); await tab.fill('input[type=password]', pw); await tab.click('button[type=submit]'); };
  for (const screen of bundle.screens) for (const state of screen.states) {
    const name = `${screen.id}-${state.id}`, { shot } = state;
    if (!shot || (only.length && !only.includes(name))) continue;
    try {
      empty = !!shot.empty;
      if (shot.signedOut) { await context.clearCookies(); if (shot.wrong) await login('wrong-pass'); else await tab.goto(BASE + shot.open); }
      else {
        if (!(await context.cookies()).length) { await login(); await tab.waitForURL('**/dashboard', { timeout: 60000 }); }
        await tab.goto(BASE + shot.open, { waitUntil: 'load', timeout: 60000 });
      }
      await tab.addStyleTag({ content: css }); await tab.evaluate(() => document.fonts.ready); await tab.waitForTimeout(500);
      for (const label of shot.tap ?? []) await tab.getByText(label, { exact: true }).first().click();
      await tab.getByText(shot.expect).first().waitFor({ timeout: 8000 });
      await tab.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 86, fullPage: true });
      console.log('찍음', name);
    } catch (e) { failed++; console.log('실패', name, e.message.split('\n')[0]); }
  }
  await browser.close();
} finally { web.kill(); api.close(); rmSync(HERE, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
