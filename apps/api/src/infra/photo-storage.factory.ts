import type { PhotoStorage } from '@prologue/shared';
import type { SupabaseService } from '../supabase/supabase.service';
import { MemoryPhotoStorage } from './memory-photo-storage.service';
import { SupabasePhotoStorage } from './supabase-photo-storage.service';

/**
 * PHOTO_STORAGE_PROVIDER=supabase|memory (기본 supabase)
 * - 운영(NODE_ENV=production)에서는 memory 로 시작하지 않는다 — 사진이 서버 재시작에 사라진다
 */
export function createPhotoStorage(get: (key: string) => string | undefined, supabase: SupabaseService): PhotoStorage {
  const kind = get('PHOTO_STORAGE_PROVIDER') ?? 'supabase';
  if (kind === 'memory') {
    if (get('NODE_ENV') === 'production') {
      throw new Error('운영에서는 메모리 사진 저장소를 쓸 수 없습니다. PHOTO_STORAGE_PROVIDER=supabase 로 설정하세요.');
    }
    return new MemoryPhotoStorage();
  }
  if (kind === 'supabase') return new SupabasePhotoStorage(supabase);
  throw new Error(`알 수 없는 PHOTO_STORAGE_PROVIDER: ${kind}`);
}
