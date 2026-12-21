/**
 * 프로필 사진 저장소 (가입 연결 설계 2026-12-19 5.5)
 *
 * 실제 구현체: Supabase Storage(비공개 버킷 + 서명 URL). 로컬 확인용 메모리 저장소도 있다(운영에서 막힘).
 * env: PHOTO_STORAGE_PROVIDER=supabase|memory (기본 supabase)
 */
export const PHOTO_STORAGE_PROVIDER = 'PHOTO_STORAGE_PROVIDER';

export interface PhotoStorage {
  /** 버킷 준비 — 서버 시작 때 한 번 */
  ensureReady(): Promise<void>;
  upload(key: string, bytes: Buffer, contentType: string): Promise<void>;
  /** 실패해도 던지지 않는다 — 남은 파일은 나중에 청소 */
  remove(keys: string[]): Promise<void>;
  /** 잠시 볼 수 있는 주소. 없으면 null */
  viewUrl(key: string, ttlSeconds: number): Promise<string | null>;
  /** 파일 내용 — 서버가 대신 보내 줄 때(편지 속 상대 사진). 없으면 null */
  read(key: string): Promise<{ bytes: Buffer; contentType: string } | null>;
}
