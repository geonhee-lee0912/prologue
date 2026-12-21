import { Logger } from '@nestjs/common';
import type { PhotoStorage } from '@prologue/shared';
import type { SupabaseService } from '../supabase/supabase.service';

const BUCKET = 'photos';
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

/** Supabase Storage 비공개 버킷 — 보기는 서명 URL */
export class SupabasePhotoStorage implements PhotoStorage {
  private readonly logger = new Logger(SupabasePhotoStorage.name);

  constructor(private readonly supabase: SupabaseService) {}

  async ensureReady(): Promise<void> {
    const { data: buckets, error: listError } = await this.supabase.admin.storage.listBuckets();
    if (listError) {
      this.logger.warn(`buckets 조회 실패: ${listError.message}`);
      return;
    }
    if (buckets?.find((b) => b.name === BUCKET)) {
      this.logger.log(`bucket "${BUCKET}" ready`);
      return;
    }
    const { error } = await this.supabase.admin.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: MAX_FILE_SIZE_BYTES,
      allowedMimeTypes: ALLOWED_MIMES,
    });
    if (error) this.logger.error(`bucket "${BUCKET}" 생성 실패: ${error.message}`);
    else this.logger.log(`bucket "${BUCKET}" 생성됨`);
  }

  async upload(key: string, bytes: Buffer, contentType: string): Promise<void> {
    const { error } = await this.supabase.admin.storage.from(BUCKET).upload(key, bytes, { contentType, upsert: false });
    if (error) throw new Error(`storage 업로드 실패: ${error.message}`);
  }

  async remove(keys: string[]): Promise<void> {
    const { error } = await this.supabase.admin.storage.from(BUCKET).remove(keys);
    if (error) this.logger.warn(`storage 삭제 실패 (orphan 처리 예정): ${error.message}`);
  }

  async viewUrl(key: string, ttlSeconds: number): Promise<string | null> {
    const { data } = await this.supabase.admin.storage.from(BUCKET).createSignedUrl(key, ttlSeconds);
    return data?.signedUrl ?? null;
  }

  async read(key: string): Promise<{ bytes: Buffer; contentType: string } | null> {
    const { data } = await this.supabase.admin.storage.from(BUCKET).download(key);
    if (!data) return null;
    return { bytes: Buffer.from(await data.arrayBuffer()), contentType: data.type || 'image/jpeg' };
  }
}
