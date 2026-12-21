import type { PhotoStorage } from '@prologue/shared';

/** 로컬 확인용 — 서버 메모리에 두고 data URL 로 보여 준다. 서버를 끄면 사라진다. 운영에서는 막힌다 */
export class MemoryPhotoStorage implements PhotoStorage {
  private readonly files = new Map<string, { bytes: Buffer; contentType: string }>();

  async ensureReady(): Promise<void> {}

  async upload(key: string, bytes: Buffer, contentType: string): Promise<void> {
    this.files.set(key, { bytes: Buffer.from(bytes), contentType });
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.files.delete(key);
  }

  async viewUrl(key: string): Promise<string | null> {
    const file = this.files.get(key);
    return file ? `data:${file.contentType};base64,${file.bytes.toString('base64')}` : null;
  }

  async read(key: string): Promise<{ bytes: Buffer; contentType: string } | null> {
    const file = this.files.get(key);
    return file ? { bytes: Buffer.from(file.bytes), contentType: file.contentType } : null;
  }
}
