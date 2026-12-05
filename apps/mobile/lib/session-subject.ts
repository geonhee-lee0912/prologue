function jwtClaims(accessToken: string): { sub?: unknown; exp?: unknown } | null {
  try {
    const parts = accessToken.split('.');
    if (parts.length !== 3) return null;
    let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    b64 += '='.repeat((4 - b64.length % 4) % 4);
    const raw = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf-8');
    return JSON.parse(raw);
  } catch { return null; }
}

export function decodeUserId(accessToken: string): string | null {
  const claims = jwtClaims(accessToken);
  return typeof claims?.sub === 'string' && claims.sub ? claims.sub : null;
}

/** 기기에 이미 로그인한 세션의 화면 이동에만 사용한다. 서버 접근 권한은 API가 검증한다. */
export function liveSessionSubject(accessToken: string | null, now = Date.now()): string | null {
  const claims = accessToken ? jwtClaims(accessToken) : null;
  if (typeof claims?.exp !== 'number' || claims.exp * 1000 <= now || typeof claims.sub !== 'string') return null;
  return claims.sub || null;
}
