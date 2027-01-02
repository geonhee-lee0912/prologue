/**
 * 프롤로그 정책 상수
 *
 * 기획 문서에서 결정된 모든 정책 수치는 여기에 모은다.
 * 코드의 어떤 곳에서도 magic number 로 작성하지 않는다.
 *
 * 변경 시: 이 파일 수정 + 컨셉 재설정 문서 갱신 + PR 본문에 둘 다 반영했음을 명시.
 *
 * 출처: docs/superpowers/specs/2026-09-02-컨셉-재설정-design.md (5·6장)
 *       CLAUDE.md 1.1 하드룰, 12장
 *
 * 2026-09 컨셉 재설정으로 추천 점수 가중치, 대화 만료, 일일 추천 한도는 폐기됐다.
 */

export const POLICY = {
  /** 회원가입 / 인증 */
  account: {
    minAge: 19,
    targetMinAge: 26,
    targetMaxAge: 39,
    smsOtpTtlSeconds: 180,
    smsOtpMaxAttempts: 5,
  } as const,

  /**
   * 소개(주선) — 하드룰 3
   *
   * 정기 배급을 하지 않는다. 개수를 약속하지 않는다.
   * 후보 품질이 임계 미만이면 소개하지 않는다.
   */
  introduction: {
    /**
     * 편지 상한 (컨셉 v2 3.2). 실제 도착한 편지 수의 상한이며 요청 횟수나 보장 수량이 아니다.
     * 하루는 누구나 1통, 주(월요일 시작)는 무료 1통·구독 3통. "매일 N명" 약속은 안 된다
     * (무료 2통 → 1통: 2026-12-13 갈피 대화 에이전트 설계 2장)
     */
    dailyCap: 1,
    weeklyCapByPlan: { free: 1, member: 3 },
    /** 품질 임계값. 실측 전까지 미확정이므로 런타임에서 별도 주입한다. */
    minQualityThreshold: null,
    /** 넘긴 상대를 다시 소개하지 않는 기간 (일) */
    passedExclusionDays: 180,
    /** LLM 판단에 넘기기 전 규칙·임베딩으로 좁힐 후보 수 */
    llmCandidateLimit: 5,
    /** 한 번에 한 통 — 지금 편지에 답하기 전엔 다음 편지가 오지 않는다 (앱 IA 4.1) */
    oneAtATime: true,
    /** 편지 기한 (시간). 누구에게나 같다. 만료되면 닫히고 다음 편지를 받을 수 있다 (컨셉 v2 3.3) */
    letterExpiryHours: 72,
    /** 기준을 넘는 후보가 둘이면 이야기 한 줄로 하나를 고른다 */
    maxStoryChoices: 2,
  } as const,

  /** 가벼운 소개 — 하드룰 3 단서 (앱 IA 4.1~4.4) */
  lightIntro: {
    /** 본인이 켜야 다른 사람의 가벼운 소개에 나가고, 켠 사람만 가벼운 소개를 받는다 (앱 IA 4.4 양쪽 동의) */
    exposureDefault: false,
    /** 하루 상한. 실측 후 확정 */
    dailyCap: null,
    /** 그날 자정에 만료 */
    expiresAt: 'midnight',
  } as const,

  /** 갈피 — 앱 IA 3.11, 갈피 문서 3.6, AI 엔진 문서 5·7장 */
  galpi: {
    /** 출시 전 모이는 기간 — 켜져 있으면 누구나 자유롭게 대화하고, 횟수를 세지 않고, 구독 이야기를 꺼내지 않는다 (에이전트 설계 13.4, 컨셉 v2 8장) */
    gatheringPeriod: true,
    /** 무료 사용자가 먼저 거는 대화의 하루 횟수 N. 원가 실측과 함께 정한다 — null 이면 제한하지 않는다 (에이전트 설계 9장) */
    freeDailyTurns: null as number | null,
    /** 갈피가 먼저 거는 말 — 하루 한 번 이하 */
    proactiveMessagesPerDay: 1,
    /** 오랜만에 왔다고 보는 기준 (일) */
    welcomeBackAfterDays: 3,
    /** 먼저 말 걸지 않는 시간 — 한국 시간 21시부터 다음 날 8시 전까지 */
    quietHours: { startHour: 21, endHour: 8 },
    /** 답 없는 먼저 말 걸기가 이만큼 이어지면 사용자가 돌아올 때까지 멈춘다 */
    maxUnansweredProactive: 2,
    /** 사용자가 이 시간 안에 말했으면 먼저 말 걸지 않는다 (시간) */
    quietAfterUserMessageHours: 6,
    /** 안전 안내 뒤 이 시간 동안은 먼저 말 걸지 않는다 (시간) */
    quietAfterSafetyHours: 24,
    /** 먼저 말 거는 시각을 정할 대화 기록이 없을 때 (한국 시간, 시) */
    defaultProactiveHour: 20,
    /** 사용자 말 한 번의 최대 글자 수 */
    maxUserMessageLength: 1000,
    /** 프롬프트에 넣는 최근 대화 수 */
    historyWindow: 20,
    /** 첫 리포트를 건넨 뒤 이만큼 지나 다시 말하면 "다음 대화"로 보고 말 놓기를 꺼낸다 (분) */
    casualOfferDelayMinutes: 60,
    /** "소개할 만큼 알게 됨" (스펙 5.4). 턴 수 바닥은 interview.minTurns */
    known: {
      minClaimsPerVisiblePage: 2,
      requiredPracticalFacts: ['smoking', 'marriage_intent'],
    },
    /**
     * 실용 정보(흡연·결혼 의향·아이)는 서버가 정한 문장으로 묻는다 — 내 말이 이만큼 쌓인 뒤, 최근 갈피 말 이만큼 안에 실용 질문이 없을 때.
     * 값은 만드는 쪽이 정했다(실제 평가 12-20). 알게 됨이 첫 대화 안에 닿을 수 있게 두 값을 평가로 다듬는다
     */
    practicalAsk: {
      minUserTurns: 4,
      gapGalpiLines: 6,
    },
    /**
     * 갈피 대화 에이전트 — 수·텀·횟수·선택지·구독 이야기·일정 (docs/superpowers/specs/2026-12-13-갈피-대화-에이전트-design.md).
     * 문턱과 시간 값은 만드는 쪽이 정했다(14장). 평가로 다듬는다
     */
    agent: {
      /** 이 글자 수 이하면 짧은 답 (4.2) */
      shortAnswerChars: 15,
      /** 같은 화제를 따라 묻는 연속 상한 — 첫날은 한 번 (4.2) */
      maxFollowUps: 2,
      firstDayMaxFollowUps: 1,
      /** 갈피가 이만큼 연달아 물었으면 반응만 한다 (4.2) */
      questionStreakForReact: 3,
      /** 선택지 다음에는 열린 대화를 한 번 이상 (8장) */
      minTurnsBetweenChoices: 2,
      /** 첫날 이만큼 지나면 맛보기 한 줄로 맺는다 (6장, 5~10분쯤) */
      firstDayCloseAfterMinutes: 7,
      /** 밤늦은 시간 — 한국 시간 23시부터 다음 날 6시 전까지 (4.2·7.1) */
      lateNight: { startHour: 23, endHour: 6 },
      /** 텀 (밀리초, 7.1). 누구에게나 같다 */
      delayMs: { now: 0, short: 1_500, normal: 4_000, longMin: 180_000, longMax: 480_000 },
      /** 오늘 주고받은 묶음이 이만큼이면 대화가 길어졌다고 본다 (7.1) */
      longDayBatches: 40,
      /** 이만큼 말이 없으면 대화 하나가 끝난 것으로 본다 (분, 9장) */
      threadIdleMinutes: 60,
      /** 답을 차지한 서버가 멈췄을 때 다시 만들 때까지 (밀리초, 7.4) */
      replyLeaseMs: 120_000,
      /** 예약 작업 한 번에 만드는 답 수 */
      replyTickBatch: 20,
      /** 그중 동시에 만드는 답 수 — 한 사람의 느린 LLM 호출이 다른 사람을 막지 않게 */
      replyConcurrency: 5,
      /** 선택지 개수와 하나의 글자 수 (8장) */
      choice: { min: 2, max: 4, maxChars: 20 },
      /** 구독 이야기를 먼저 꺼내는 간격 (일, 12장 "2주에 한 번까지") */
      pitchIntervalDays: 14,
      /** 기억하는 일정 — 사람마다 상한, 날짜 범위 (10.3) */
      scheduleMaxActive: 20,
      scheduleMaxDaysAhead: 366,
    },
    /** 서고 수집 (스펙 3.5) */
    ingest: {
      /** 알아가는 동안 사용자 답이 이만큼 쌓이면 바로 수집한다 */
      userTurnsPerChunk: 4,
      /** 대화가 이만큼 멈추면 수집한다 (분) */
      idleMinutes: 10,
      /** 장 하나에 담는 문장 수 */
      maxClaimsPerPage: 15,
    },
  } as const,

  /** 친구 탭 소식 — 앱 IA 3.3. 다른 사용자는 소식에 나오지 않는다 */
  feed: {
    maxItems: 5,
  } as const,

  /**
   * 연결권 — 하드룰 4, 컨셉 v2 3.4·4.3·5장
   *
   * 구독하면 연결은 무료, 무료 사용자는 연결할 때 연결권을 쓴다. 산 연결권은 만료되지 않는다.
   * 양쪽 수락 후 첫 메시지에 상대가 기한 안에 첫 답장을 보내면 연결 1회다(대화 성립).
   * 좋아요·사진 공개·대화방 개설·매칭 자체에는 과금하지 않는다.
   * 만남도 과금 대상이 아니다 (돈을 걸면 사용자가 만남을 숨겨 학습 루프가 죽는다).
   */
  credit: {
    chargeOn: 'conversationEstablished',
    firstGreetingHours: 48,
    firstReplyHours: 48,
  } as const,

  /**
   * 무시 반복 — 컨셉 v2 4.3. 연결권 한 장의 값과 별도로, 기다리는 사람을 지키기 위해 편지를 줄인다.
   * 90일 안에 두 번이면 두 번째부터 30일 동안 주 상한을 한 통 줄인다.
   */
  conduct: {
    ignoreWindowDays: 90,
    ignoreRepeatCount: 2,
    ignorePenaltyDays: 30,
    ignoreWeeklyCapCut: 1,
    /**
     * 무료는 주 상한이 1통이라 깎으면 0통(소개 배제)이 된다 — 제재 동안 직전 이만큼(일) 안에 받은 편지가 있으면 보내지 않는다.
     * 2주에 1통 (2026-12-13 갈피 대화 에이전트 설계 2장). 구독은 ignoreWeeklyCapCut 대로 3통 → 2통
     */
    freeIgnoreIntervalDays: 14,
    /** 상대가 마감 이만큼(시간) 전까지 수락했을 때만 답하지 않은 편지를 무시로 센다 (무시·노쇼·기다림 설계 4.1) */
    ignoreMinDecideHours: 24,
    /** 무시·노쇼·기다림의 말은 한국 시각 이 시각 뒤 회차에. 무시·노쇼는 월요일에 (같은 설계 4.3·5.1) */
    noticeFromKstHour: 10,
    /** 노쇼 — 컨셉 v2 4.4. 180일 안 서로 다른 상대 2명이 알리면 30일 소개 멈춤. 멈추기 전 3일 소명 */
    noShowWindowDays: 180,
    noShowDistinctPartners: 2,
    noShowPauseDays: 30,
    noShowAppealDays: 3,
    noShowAppealMaxChars: 500,
    /** 받아들인 소명의 결과를 안내 줄에 보이는 날수 */
    noShowResultVisibleDays: 7,
    /** 대화 성립 뒤 내 메시지에 이만큼 답이 없으면 남겨진 사람에게만 "끝났는지 알려 주기"를 보인다 — 4.2 ④ */
    fadeNoticeDays: 2,
  } as const,

  /** 구독 — 컨셉 v2 5.3·5.5. 자동 갱신 기본은 꺼짐("1개월만") */
  membership: {
    periodsMonths: [1, 3],
    renewsByDefault: false,
    /** 갈피의 구독·체험 권유를 거절하면 이만큼 다시 권하지 않는다 — 5.2 (전자상거래법 반복 간섭 금지) */
    pitchRestDays: { later: 7, mute: 30 },
    /** 넘겨짐·무시·노쇼 같은 힘든 순간 뒤 이만큼은 구독·체험을 권하지 않는다 — 5.2 (운영자 결정 12-06) */
    hardMomentRestDays: 3,
  } as const,

  /**
   * 오래 기다리는 사람 — 컨셉 v2 3.5. 편지를 받을 수 있던 날(스스로 멈춘 날·노쇼 멈춤·답할 편지가 있는 동안은 빼고)만 센다.
   * 그만큼 편지가 없으면 갈피가 사실을 알리고, 구독자는 정해진 날수만큼 기간을 늘린다(운영자 결정 12-05: 절대치, 한 결제 기간 최대 2번)
   */
  waiting: {
    noLetterDays: 10,
    rewardDays: 7,
    rewardsPerPeriod: 2,
    /** 상대가 연속으로 이만큼 넘기면 갈피가 먼저 "같이 다듬어 볼까요?" 묻는다 */
    passStreakForHelp: 3,
    /** 연속으로 이만큼 넘겨지면 오래 기다린 사람으로 보고 기준을 조금 넓혀 본다 (3.5, 무시·노쇼·기다림 설계 6.3) */
    passStreakForWiden: 5,
  } as const,

  /** 체험 — 컨셉 v2 5.4. 시작은 사용자가 고르고, 자동으로 유료로 넘어가지 않는다. 한 사람당 한 번 */
  trial: {
    days: 7,
    tickets: 1,
    /** 끝나기 이만큼 전에 갈피가 "이어 갈래?" 묻는다 */
    followupHoursBefore: 24,
  } as const,

  /**
   * 대화 — 하드룰 6
   *
   * 붙잡지도 내보내지도 않는다. 체류 유도 장치를 두지 않는다.
   */
  conversation: {
    /** 만료 없음 */
    expiryDays: null,
    /** 읽음 확인 금지 */
    readReceipts: false,
    /** 온라인 상태 표시 금지 */
    onlineStatus: false,
    /** 사람 메시지 한 통의 최대 글자 수 (사람과의 대화 설계 7장) */
    messageMaxChars: 1000,
  } as const,

  /** 약속과 만남 (약속과 만남 설계 6장) */
  meeting: {
    placeMaxChars: 60,
    addressMaxChars: 120,
    /** 다음 날 참석 질문은 한국 시각 이 시각 뒤 회차에 — 알림이 새벽에 가지 않게 */
    askFromKstHour: 10,
  } as const,

  /** 연락처 교환 — 하드룰 5 */
  contactExchange: {
    requireMutualConsent: true,
    /** 동의해도 자동 노출 금지 */
    autoExposeOnConsent: false,
    /** 우리가 권하지 않는다. 유도 UI·카피 금지 */
    promote: false,
  } as const,

  /** 노출 — 하드룰 1. 진열 금지 */
  exposure: {
    searchEnabled: false,
    /** 다른 사용자를 보여주는 피드 (하드룰 1). 갈피·서고 소식(앱 IA 3.3)은 별개 */
    feedEnabled: false,
    browseEnabled: false,
  } as const,

  /** AI 인터뷰 */
  interview: {
    /** 완주로 인정하는 최소 사용자 답변 수 */
    minTurns: 12,
    /** 이 턴 수에 도달하면 더 묻지 않고 마무리한다 */
    maxTurns: 30,
    /** 중단 후 재개 리마인드 (최대 1회) */
    resumeReminderHours: 24,
    resumeReminderMaxCount: 1,
  } as const,

  /** 프로필 */
  profile: {
    minIntroLength: 30,
    maxIntroLength: 800,
    maxLifestyleTags: 8,
    minPhotosForActive: 1,
    recommendedPhotos: 3,
  } as const,

  /** 보안 */
  security: {
    bcryptRounds: 12,
    accessTokenTtl: '15m',
    /** 로그인이 이어지는 기간(일). 앱을 쓸 때마다 다시 센다 (운영자 2026-12-26, 30 → 90) */
    refreshTokenTtlDays: 90,
  } as const,

  /** 개인정보 보관 */
  privacy: {
    /** 얼굴 인증 이미지 보관 시간 */
    faceAuthImageTtlHours: 24,
    /** 신고 검토 후 메시지 보관 (일) - 법무 검토 후 확정 */
    messageRetentionAfterReportDays: 90,
    /** 탈퇴한 사람의 약속·참석·소명 기록과, 결정이 난 소명 글을 지우기까지 (일) — 법무 확인 전의 임시 값 (무시·노쇼·기다림 설계 8장) */
    meetingRecordRetentionDays: 180,
    /** 이용이 정지된 사람이 탈퇴한 뒤 다시 가입하지 못하는 기간 (년) — 운영자 2026-12-25, 출시 전 법률 확인 */
    rejoinBlockYears: 3,
    /** 탈퇴할 때 확인 중인 신고가 있던 사람에게 알리는, 확인이 끝나는 보통 기간 (일) — 신고를 이 안에 처리하는 운영 약속 (운영자 2027-01-02) */
    rejoinHoldNoticeDays: 7,
    /** 답한 문의를 이메일까지 지우기까지 (일) — 법무 확인 전의 임시 값 */
    inquiryRetentionDays: 180,
  } as const,

  /** 문의 (운영자 결정 2026-12-27) */
  inquiry: {
    maxChars: 500,
    /** 한 사람이 24시간에 보낼 수 있는 수 — 도배 막기 */
    maxPerDay: 5,
    /** 로그인하지 못한 사람이 문의를 쓸 수 있는 시간 (분) */
    passMinutes: 60,
  } as const,
} as const;

export type Policy = typeof POLICY;
