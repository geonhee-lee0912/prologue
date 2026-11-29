/**
 * Supabase 클라이언트 (모바일).
 *
 * - Realtime 구독 전용. 데이터 변경(INSERT/UPDATE)은 항상 NestJS API 경유 (CLAUDE.md 패턴 2).
 * - JWT 인증: NestJS 가 발급한 access_token 을 setAuth() 로 주입.
 *   Supabase 는 SUPABASE_JWT_SECRET 으로 동일 검증 → RLS 의 auth.uid() 가 sub 클레임으로 작동.
 * - 세션 영속화 / 자동 갱신은 끔 (NestJS 가 토큰 관리).
 */

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

export { decodeUserId } from './session-subject';
