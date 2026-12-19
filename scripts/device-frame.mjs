// 로컬 전용 미리보기 베젤 래퍼. localhost:8081(Expo web)을 휴대폰 프레임 안에 iframe 으로 띄운다.
// preview 패널은 CSP 샌드박스가 아니라 실제 브라우저라 localhost iframe 이 허용된다.
import http from 'node:http';

const APP_URL = process.env.APP_URL || 'http://localhost:8081';
const PORT = Number(process.env.PORT) || 8090;

const frame = (appUrl) => `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>프롤로그 — device frame</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; }
  body {
    background: #ffffff;
    overflow: hidden;
    width: 100vw; height: 100vh; position: relative;
    font-family: -apple-system, system-ui, sans-serif;
  }
  .phone {
    position: absolute;
    left: 50%; top: 50%;
    transform: translate(-50%, -50%);
    transform-origin: center center;
    width: 402px; height: 858px;
    background: #0c0c0f;
    border-radius: 56px;
    padding: 14px;
    box-shadow: 0 12px 40px rgba(0,0,0,0.28), inset 0 0 2px 1px rgba(255,255,255,0.18);
  }
  .island {
    position: absolute; top: 26px; left: 50%; transform: translateX(-50%);
    width: 118px; height: 32px; background: #000; border-radius: 18px; z-index: 3;
  }
  .screen {
    width: 100%; height: 100%;
    border: none; border-radius: 44px; background: #fff; display: block;
  }
  /* side buttons */
  .btn { position: absolute; background: #1a1a1f; border-radius: 3px; }
  .btn.power { right: -3px; top: 188px; width: 3px; height: 92px; }
  .btn.volup { left: -3px; top: 168px; width: 3px; height: 56px; }
  .btn.voldn { left: -3px; top: 236px; width: 3px; height: 56px; }
  .btn.silent { left: -3px; top: 116px; width: 3px; height: 34px; }
</style>
</head>
<body>
  <div class="phone" id="phone">
    <div class="island"></div>
    <span class="btn silent"></span>
    <span class="btn volup"></span>
    <span class="btn voldn"></span>
    <span class="btn power"></span>
    <iframe class="screen" name="prologue-device-frame" src="${appUrl}" title="프롤로그 앱"></iframe>
  </div>
  <script>
    var NAT_W = 402, NAT_H = 858, MARGIN = 24;
    function fit() {
      var s = Math.min(1, (window.innerHeight - MARGIN) / NAT_H, (window.innerWidth - MARGIN) / NAT_W);
      document.getElementById('phone').style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    }
    window.addEventListener('resize', fit);
    window.addEventListener('load', fit);
    requestAnimationFrame(fit);
    fit();
  </script>
</body>
</html>`;

const compareFrames = (title, items, switchable = items.length > 2, singleOnNarrow = false) => `<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  * { box-sizing: border-box; } body { margin: 0; font: 600 15px system-ui, sans-serif; color: #191919; }
  main { display: flex; justify-content: center; flex-wrap: wrap; }
  section { width: min(50%, 450px); text-align: center; }
  h2 { font: inherit; margin: 12px 0 0; } iframe { display: block; width: 100%; height: calc(100dvh - 40px); border: 0; }
  @media (max-width: 600px) { section { width: 100%; } }
  nav { display: none; }
  ${switchable ? `section { width: min(${items.length === 2 ? 50 : 33.333}%, 450px); }
  @media (max-width: 850px) {
    nav { display: flex; height: 44px; justify-content: center; align-items: center; gap: 16px; }
    nav a { font: inherit; color: #344D60; text-underline-offset: 4px; }
    main { flex-wrap: nowrap; justify-content: flex-start; overflow-x: auto; scroll-snap-type: x mandatory; }
    section { flex: 0 0 100%; scroll-snap-align: start; }
    iframe { height: calc(100dvh - 84px); }
  }` : ''}
  ${items.length > 3 ? `@media (min-width: 851px) {
    main { display: grid; grid-template-columns: repeat(3, minmax(0, 450px)); }
    section { width: 100%; }
  }
  @media (max-width: 850px) {
    nav { display: grid; grid-template-columns: repeat(3, max-content); height: 68px; gap: 2px 16px; }
    iframe { height: calc(100dvh - 108px); }
  }` : ''}
${singleOnNarrow ? `@media (max-width: 850px) {
  body { overflow: hidden; } nav { gap: 4px; padding: 0 4px; }
  nav a { text-decoration: none; font-size: 13px; padding: 6px 8px; border-radius: 12px; }
  nav a[aria-current=page] { color: white; background: #344740; }
  main { display: block; overflow: hidden; } section { width: 100%; }
  section:not([data-current]), h2 { display: none; } iframe { height: calc(100dvh - 44px); }
}` : ''}
</style>
${switchable ? `<nav aria-label="비교할 시안">${items.map(([label], i) => `<a href="#view-${i}">${label}</a>`).join('')}</nav>` : ''}
<main>
  ${items.map(([label, src], i) => `<section id="view-${i}"><h2>${label}</h2><iframe ${singleOnNarrow ? 'data-src' : 'src'}="${src}" title="${label} 앱 화면"></iframe></section>`).join('')}
</main>
${singleOnNarrow ? `<script>
  const narrow = matchMedia('(max-width: 850px)');
  const sections = [...document.querySelectorAll('section')];
  const links = document.querySelectorAll('nav a');
  function showSelected() {
    const selected = sections.find(item => '#' + item.id === location.hash) || sections[0];
    sections.forEach((section, i) => {
      const active = section === selected;
      section.toggleAttribute('data-current', active);
      if (active) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
      const frame = section.querySelector('iframe');
      if ((active || !narrow.matches) && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
    });
  }
  narrow.addEventListener('change', showSelected);
  addEventListener('hashchange', showSelected);
  showSelected();
</script>` : ''}</html>`;

const denimFrame = ['B · 데님', '/blue-gray/denim'];
const skyFrame = ['D · 하늘과 아이보리', '/blue-gray/sky'];
const denimIvoryFrame = ['B+D · 데님과 아이보리', '/blue-gray/denim-ivory'];
const denimNoticeFrames = [
  ['흰색 공지', '/blue-gray/denim-ivory-white'],
  ['나이트 공지', '/blue-gray/denim-ivory-night'],
];
const letterDesigns = [
  ['A · 봉인한 편지', 'seal'],
  ['B · 갈피의 엽서', 'postcard'],
  ['C · 책의 첫 장', 'book'],
];
const blueGrayFrames = [
  ['A · 미스트', '/blue-gray/mist'], denimFrame, ['C · 나이트', '/blue-gray/dusk'],
  skyFrame, ['E · 잉크 블루', '/blue-gray/ink'], ['F · 데님 편지지', '/blue-gray/stationery'],
];

const server = http.createServer((req, res) => {
  const requestUrl = new URL(req.url, 'http://localhost');
  const path = requestUrl.pathname;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  // 가입 화면 검토 — 서비스 소개부터 기본 프로필까지 한 줄로 (본인인증 안내는 약관 동의에서 이어지는 창이라 따로 없다)
  const signupScreens = {
    '/signup/intro': '/a02-intro',
    '/signup/start': '/a03-login?mode=signup',
    '/signup/consent': '/a03-login?mode=signup&step=consent',
    '/signup/document': '/signup-documents/sensitive?from=signup',
    '/signup/profile': '/me/write-profile',
    '/signup/login': '/a03-login?mode=login',
  };
  if (path === '/signup-review') {
    return res.end(compareFrames('가입 화면 2차 검토', [
      ['서비스 소개', '/signup/intro'], ['시작하기', '/signup/start'], ['약관 동의', '/signup/consent'],
      ['약관 상세', '/signup/document'], ['기본 프로필', '/signup/profile'], ['로그인', '/signup/login'],
    ], true, true));
  }
  if (signupScreens[path]) return res.end(frame(new URL(signupScreens[path], APP_URL).href));
  // 앱 전체 검토 — 영역마다 한 페이지. /app/<경로>?<쿼리> 는 그 화면 하나를 프레임에 띄운다
  if (path.startsWith('/app/')) return res.end(frame(new URL(path.slice(4) + requestUrl.search, APP_URL).href));
  const home = '?preview=home-after-greeting';
  const reviewAreas = {
    home: ['홈·갈피·탭', [
      ['홈', '/app/friends' + home], ['갈피 대화', '/app/galpi/chat' + home], ['갈피의 방', '/app/galpi/room' + home],
      ['지난 대화', '/app/chats' + home + '&section=past'], ['이야기 탭', '/app/story' + home],
      ['설정 탭', '/app/settings' + home],
    ]],
    first: ['갈피 첫 만남', [
      ['첫 홈', '/home-first-greeting'], ['첫 인사', '/galpi-chat/greeting'], ['첫 답장 실패', '/galpi-chat/first-reply-failed'],
      ['만날 지역 확인', '/galpi-chat/meeting-area'], ['첫 소개 준비 끝', '/galpi-chat/first-intro-ready'],
    ]],
    chatroom: ['갈피 대화방', [
      ['선택지 질문', '/app/galpi/chat?preview=galpi-choice'], ['고른 뒤·건너뛰기', '/app/galpi/chat?preview=galpi-choice-answered'],
      ['조건 정보 허락', '/app/galpi/chat?preview=galpi-condition'], ['실용 정보', '/app/galpi/chat?preview=galpi-practical'],
      ['말 놓기', '/app/galpi/chat?preview=galpi-speech'], ['갈피가 적는 중', '/app/galpi/chat?preview=galpi-writing'],
      ['꺼낸 이야기에만 답', '/app/galpi/chat?preview=galpi-reply-only'], ['오늘은 닫힘·구독 이야기', '/app/galpi/chat?preview=galpi-pitch'],
    ]],
    choices: ['갈피 선택지 모양', [
      ['A 지금 · 칩', '/app/galpi/chat?preview=galpi-choice'], ['B 세로 목록', '/app/galpi/chat?preview=galpi-choice-look-list'],
      ['C 말풍선에 붙은 버튼', '/app/galpi/chat?preview=galpi-choice-look-attached'], ['D 두 줄 격자', '/app/galpi/chat?preview=galpi-choice-look-grid'],
      ['E 입력창 위 추천 답', '/app/galpi/chat?preview=galpi-choice-look-dock'],
    ]],
    list: ['갈피 선택지 · 세로 목록 다듬기', [
      ['B1 지금', '/app/galpi/chat?preview=galpi-choice-look-list'], ['B2 한 장 카드', '/app/galpi/chat?preview=galpi-choice-look-list-card'],
      ['B3 동그라미', '/app/galpi/chat?preview=galpi-choice-look-list-radio'], ['B4 가벼운 테두리', '/app/galpi/chat?preview=galpi-choice-look-list-outline'],
      ['B5 내 말 후보', '/app/galpi/chat?preview=galpi-choice-look-list-mine'],
    ]],
    letter: ['소개 편지', [
      ['대화 속 편지', '/app/galpi/chat?preview=chat-letter'], ['편지 열기', '/app/letter/L-one?preview=chat-letter'],
      ['공개 대기', '/galpi-chat/letter/sharing-waiting'], ['프로필 공개', '/galpi-chat/letter/profile-open'],
      ['연결된 홈', '/galpi-chat/letter/connected-home'], ['다음 소개 대기', '/galpi-chat/letter/mutual-waiting'],
    ]],
    people: ['사람과의 대화·약속', [
      ['첫 장', '/first-page/jieun'], ['첫 답장', '/first-reply/chat'], ['약속 받음', '/app/chat/preview-connection-1?preview=meeting-received'],
      ['장소 추천', '/app/chat/meeting/preview-connection-1?preview=venue-recommendations'], ['대화 끝내기', '/connection/end-early'],
    ]],
    me: ['내 정보·설정', [
      ['내 프로필', '/app/me/profile' + home], ['소개 설정', '/me/introduction-settings'], ['알림', '/me/notifications'],
      ['조건 정보', '/app/me/conditions' + home], ['인증', '/app/my/j03-verifications' + home], ['도움말', '/my/help'],
      ['안전', '/app/my/safety' + home], ['탈퇴', '/app/my/j07-withdraw' + home + '&mode=preview'],
    ]],
    shop: ['멤버십·결제', [
      ['상점', '/app/shop' + home], ['멤버십', '/app/shop/membership' + home], ['지갑', '/shop/wallet'],
      ['연결권', '/app/shop/connection-ticket' + home], ['결제 대기', '/shop/payment-pending'], ['갱신 유예', '/shop/renewal-grace'],
    ]],
  };
  if (path.startsWith('/review/') && reviewAreas[path.slice(8)]) {
    const [title, items] = reviewAreas[path.slice(8)];
    return res.end(compareFrames(title + ' 검토', items, true, true));
  }
  if (path === '/profile/photo-preview') {
    return res.end(frame(new URL('/me/write-profile?mode=edit&preview=profile-photos', APP_URL).href));
  }
  if (path === '/home/first-intro-check') {
    return res.end(frame(new URL('/friends?preview=meeting-area-check', APP_URL).href));
  }
  if (path === '/compare-next-letters' || path === '/compare-introductions') {
    const items = [
      ['취향 수정 후', '/galpi-chat/letter/next-corrected'],
      ['기존 취향', '/galpi-chat/letter/next-usual'],
    ];
    if (path === '/compare-introductions') items.push(['상대 조건으로 대기', '/galpi-chat/letter/mutual-waiting']);
    return res.end(compareFrames(path === '/compare-introductions' ? '두 사람의 소개 조건 비교' : '취향을 바로잡은 뒤 받는 편지', items, true, true));
  }
  const introductionPreview = {
    '/galpi-chat/letter/next-corrected': 'taste-corrected',
    '/galpi-chat/letter/next-usual': 'taste-usual',
    '/galpi-chat/letter/mutual-waiting': 'mutual-waiting',
  }[path];
  if (introductionPreview) {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', introductionPreview);
    return res.end(frame(app.href));
  }
  if (path === '/compare-first-letters') {
    return res.end(compareFrames('첫 소개 편지 · 카드 비교', letterDesigns.map(([label, design]) =>
      [label, '/galpi-chat/letter?design=' + design]), true, true));
  }
  if (path === '/compare-blue-gray')
    return res.end(compareFrames('갈피 대화방 · 블루 그레이 비교', blueGrayFrames.slice(0, 3)));
  if (path === '/compare-messenger-palettes')
    return res.end(compareFrames('갈피 대화방 · 메신저 배색 비교', blueGrayFrames));
  if (path === '/compare-denim-ivory')
    return res.end(compareFrames('갈피 대화방 · 데님과 아이보리 비교', [denimFrame, denimIvoryFrame, skyFrame]));
  if (path === '/compare-denim-notices')
    return res.end(compareFrames('갈피 대화방 · 공지색 비교', denimNoticeFrames, true));
  if ([...blueGrayFrames, denimIvoryFrame, ...denimNoticeFrames].some(([, url]) => url === path)) {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', 'home-after-greeting');
    app.searchParams.set('palette', path.split('/').pop());
    return res.end(frame(app.href));
  }
  if (path === '/compare-chat-colors') {
    const options = [['mono', 'A · 모노톤'], ['peach', 'B · 피치 코랄'], ['slate', 'C · 블루 그레이']];
    const selected = options.some(([key]) => key === requestUrl.searchParams.get('color'))
      ? requestUrl.searchParams.get('color') : 'slate';
    return res.end(`<!doctype html><html lang="ko"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>대화방 색상 비교</title>
      <style>
        *{box-sizing:border-box}body{margin:0;height:100dvh;display:flex;flex-direction:column;font:600 14px system-ui;color:#191919}
        nav{display:flex;justify-content:center;gap:6px;padding:8px 4px;flex-wrap:wrap}button{font:inherit;color:inherit;border:1px solid #ddd;background:#fff;border-radius:18px;padding:6px 12px;cursor:pointer}
        button[aria-pressed=true]{background:#191919;color:#fff}main{position:relative;flex:1}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
      </style><nav aria-label="대화방 색상 시안">${options.map(([key, label]) =>
        `<button data-color="${key}" aria-pressed="${key === selected}">${label}</button>`).join('')}</nav>
      <main>${options.map(([key, label]) => `<iframe title="${label}" ${key === selected ? 'src' : 'hidden data-src'}="/chat-colors/${key}"></iframe>`).join('')}</main>
      <script>
        const buttons = Array.from(document.querySelectorAll('button'));
        const frames = document.querySelectorAll('iframe');
        buttons.forEach((button, i) => button.onclick = () => {
          buttons.forEach((item, j) => {
            item.setAttribute('aria-pressed', String(i === j));
            frames[j].hidden = i !== j;
          });
          if (!frames[i].hasAttribute('src')) frames[i].src = frames[i].dataset.src;
          history.replaceState(null, '', '?color=' + button.dataset.color);
        });
      </script></html>`);
  }
  if (['/chat-colors/mono', '/chat-colors/peach', '/chat-colors/slate'].includes(path)) {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', 'home-after-greeting');
    app.searchParams.set('previewPalette', path.split('/').pop());
    return res.end(frame(app.href));
  }
  if (path === '/galpi-chat/first-reply-failed') {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', 'first-reply-failed');
    return res.end(frame(app.href));
  }
  if (path === '/galpi-chat/meeting-area' || path === '/galpi-chat/first-intro-ready') {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', path.endsWith('/meeting-area') ? 'meeting-area-check' : 'first-intro-ready');
    return res.end(frame(app.href));
  }
  if (path === '/galpi-chat/letter' || path === '/galpi-chat/greeting') {
    const app = new URL('/galpi/chat', APP_URL);
    app.searchParams.set('preview', path === '/galpi-chat/letter' ? 'chat-letter' : 'saved-profile');
    const design = requestUrl.searchParams.get('design');
    if (path === '/galpi-chat/letter' && letterDesigns.some(([, key]) => key === design)) app.searchParams.set('letterDesign', design);
    return res.end(frame(app.href));
  }
  if (path === '/galpi-chat/letter/open' || path === '/compare-letter-photo') {
    return res.end(frame(new URL('/letter/L-one?preview=chat-letter', APP_URL).href));
  }
  if (path === '/shop/payment-pending' || path === '/shop/renewal-grace') {
    const kind = path.endsWith('payment-pending') ? 'shop-pending' : 'shop-grace';
    return res.end(frame(new URL('/shop/membership?preview=' + kind, APP_URL).href));
  }
  if (path === '/shop/recovery') {
    return res.end(frame(new URL('/shop/recovery?preview=isolated-billing-recovery', APP_URL).href));
  }
  if (path === '/notifications/new-letter' || path === '/notifications/closed-letter') {
    const kind = path.endsWith('/new-letter') ? 'letter-alert-open' : 'letter-alert-closed';
    return res.end(frame(new URL('/me/notifications?preview=' + kind, APP_URL).href));
  }
  if (['/settings', '/me/introduction-settings', '/me/notifications', '/my/help', '/shop/wallet'].includes(path)) {
    return res.end(frame(new URL(path + '?preview=home-after-greeting', APP_URL).href));
  }
  if (path === '/galpi-chat/profile-shared') {
    return res.end(frame(new URL('/galpi/chat?preview=chat-letter&stage=profile-open', APP_URL).href));
  }
  if (path === '/galpi-chat/letter/connected-home') {
    return res.end(frame(new URL('/friends?preview=mutual-accept-home', APP_URL).href));
  }
  if (path === '/connection/end-early') {
    return res.end(frame(new URL('/chat/end/preview-connection-1?preview=first-reply', APP_URL).href));
  }
  if (path === '/galpi-chat/letter/sharing-waiting' || path === '/galpi-chat/letter/profile-open') {
    const app = new URL('/letter/L-one?preview=chat-letter', APP_URL);
    app.searchParams.set('stage', path.endsWith('/profile-open') ? 'profile-open' : 'sharing-waiting');
    return res.end(frame(app.href));
  }
  if (path === '/compare-chat-states') {
    return res.end(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>홈 대화 목록 비교</title><style>
      body{margin:0;display:flex;flex-direction:column;height:100dvh;font:14px system-ui;color:#191919}
      nav{display:flex;justify-content:center;gap:4px;padding:8px}button{font:inherit;background:white;color:inherit;border:1px solid #ddd;border-radius:8px;padding:7px 12px;cursor:pointer}
      button[aria-pressed=true]{background:#191919;color:white;border-color:#191919}iframe{border:0;width:100%;flex:1}
      </style><nav aria-label="갈피 대화 상태"><button data-src="/home-chats" aria-pressed="false">일반 대화</button><button data-src="/home-chat-choice" aria-pressed="false">선택 요청</button><button data-src="/home-chat-letter" aria-pressed="true">편지 도착</button></nav>
      <nav aria-label="AI 배지 색상"><button data-badge="light" aria-pressed="false">A · 하늘색 바탕</button><button data-badge="solid" aria-pressed="true">B · 파랑 바탕 · 흰 글자</button></nav>
      <iframe title="선택한 상태의 홈 화면" src="/home-chat-letter?aiBadge=solid"></iframe><script>
      document.querySelectorAll('nav').forEach(group => {
        group.addEventListener('click', e => {
          const button = e.target.closest('button');
          if (!button || button.getAttribute('aria-pressed') === 'true') return;
          group.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
          const path = document.querySelector('[data-src][aria-pressed=true]').dataset.src;
          const badge = document.querySelector('[data-badge][aria-pressed=true]').dataset.badge;
          document.querySelector('iframe').src = path + '?aiBadge=' + badge;
        });
      });
      </script></html>`);
  }
  if (path === '/home-chats' || path === '/home-chat-letter' || path === '/home-chat-choice') {
    const app = new URL('/friends', APP_URL);
    app.searchParams.set('preview', path === '/home-chats' ? 'chat-rows' : path.slice('/home-'.length));
    if (requestUrl.searchParams.get('aiBadge') === 'solid') app.searchParams.set('aiBadge', 'solid');
    return res.end(frame(app.href));
  }
  if (path === '/compare-intro') return res.end(compareFrames('소개 탭 · 첫 편지 전과 도착 후', [
    ['첫 편지 전', '/intro-before'], ['편지 도착 후', '/intro-after'],
  ]));
  if (path === '/compare-banner') return res.end(compareFrames('홈 배너 위치 비교', [
    ['A · 칩 위 (현재)', '/banner-above'], ['B · 칩 아래', '/banner-below'],
  ]));
  if (path === '/home-question-card' || path === '/home-after-greeting' || path === '/home-first-greeting' || path === '/banner-above' || path === '/banner-below') {
    const app = new URL('/friends', APP_URL);
    const afterGreeting = path === '/home-after-greeting' || path === '/home-question-card';
    app.searchParams.set('preview', afterGreeting ? 'home-after-greeting' : 'saved-profile');
    if (path === '/home-question-card') app.searchParams.set('guideCard', 'question');
    if (path === '/banner-below') app.searchParams.set('bannerPosition', 'below-tabs');
    return res.end(frame(app.href));
  }
  if (['/followup/met', '/followup/postponed', '/followup/missed', '/followup/venue'].includes(path)) {
    const app = new URL(path === '/followup/venue' ? '/me/venue-review/first-cafe' : '/galpi/chat', APP_URL);
    app.searchParams.set('preview', 'followup-' + path.slice('/followup/'.length));
    return res.end(frame(app.href));
  }
  if (path === '/place/recommendations') {
    return res.end(frame(new URL('/chat/meeting/preview-connection-1?preview=venue-recommendations', APP_URL).href));
  }
  if (['/place/send', '/place/received', '/place/confirmed', '/place/change', '/place/changed', '/place/cancelled'].includes(path)) {
    const sending = path.endsWith('/send');
    const app = new URL(sending ? '/chat/meeting/preview-connection-1' : '/chat/preview-connection-1', APP_URL);
    app.searchParams.set('preview', 'venue-' + path.slice('/place/'.length));
    return res.end(frame(app.href));
  }
  if (path === '/meeting/received' || path === '/meeting/confirmed') {
    const app = new URL('/chat/preview-connection-1', APP_URL);
    app.searchParams.set('preview', path.endsWith('/received') ? 'meeting-received' : 'meeting-confirmed');
    return res.end(frame(app.href));
  }
  if (path === '/first-reply/chat' || path === '/first-reply/home') {
    const app = new URL(path.endsWith('/chat') ? '/chat/preview-connection-1' : '/friends', APP_URL);
    app.searchParams.set('preview', 'first-reply');
    return res.end(frame(app.href));
  }
  if (path === '/first-page/jieun' || path === '/first-page/doyun') {
    const app = new URL('/chat/preview-connection-1', APP_URL);
    app.searchParams.set('preview', path === '/first-page/jieun' ? 'connected-first-page' : 'partner-first-page');
    return res.end(frame(app.href));
  }
  if (path === '/intro-before' || path === '/intro-after') {
    const app = new URL('/friends', APP_URL);
    app.searchParams.set('preview', path === '/intro-before' ? 'saved-profile' : 'letter-and-chat');
    app.searchParams.set('section', 'intro');
    return res.end(frame(app.href));
  }
  res.end(frame(APP_URL));
});
server.listen(PORT, () => {
  console.log(`device-frame wrapper listening on http://localhost:${PORT} (embeds ${APP_URL})`);
});
