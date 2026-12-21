import { describe, expect, it } from 'vitest';
import { createPhotoStorage } from './photo-storage.factory';
import { MemoryPhotoStorage } from './memory-photo-storage.service';

describe('사진 저장소 (가입 연결 설계 5.5)', () => {
  it('메모리 저장소는 올린 사진을 data URL 로 돌려준다', async () => {
    const storage = new MemoryPhotoStorage();
    await storage.upload('u1/a.png', Buffer.from('png-bytes'), 'image/png');
    expect(await storage.viewUrl('u1/a.png', 60)).toBe(`data:image/png;base64,${Buffer.from('png-bytes').toString('base64')}`);
  });

  it('메모리 저장소는 올린 사진 내용을 그대로 읽어 준다', async () => {
    const storage = new MemoryPhotoStorage();
    await storage.upload('u1/a.png', Buffer.from('png-bytes'), 'image/png');
    const file = await storage.read('u1/a.png');
    expect(file?.bytes.toString()).toBe('png-bytes');
    expect(file?.contentType).toBe('image/png');
    expect(await storage.read('u1/none.png')).toBeNull();
  });

  it('지운 사진은 null', async () => {
    const storage = new MemoryPhotoStorage();
    await storage.upload('u1/a.png', Buffer.from('x'), 'image/png');
    await storage.remove(['u1/a.png']);
    expect(await storage.viewUrl('u1/a.png', 60)).toBeNull();
  });

  it('운영에서 메모리 저장소는 막는다', () => {
    const get = (env: Record<string, string>) => (key: string) => env[key];
    expect(() => createPhotoStorage(get({ PHOTO_STORAGE_PROVIDER: 'memory', NODE_ENV: 'production' }), {} as never)).toThrow();
    expect(createPhotoStorage(get({ PHOTO_STORAGE_PROVIDER: 'memory' }), {} as never)).toBeInstanceOf(MemoryPhotoStorage);
    expect(createPhotoStorage(get({}), {} as never)).not.toBeInstanceOf(MemoryPhotoStorage);
    expect(() => createPhotoStorage(get({ PHOTO_STORAGE_PROVIDER: 's3' }), {} as never)).toThrow();
  });
});
