import { describe, expect, it } from 'vitest';
import { MemoryPhotoStorage } from '../infra/memory-photo-storage.service';
import type { PrismaService } from '../prisma/prisma.service';
import { PhotosService } from './photos.service';

type Row = Record<string, any>;

function fakeDb() {
  const photos: Row[] = [];
  const live = (userId: string) => photos.filter((p) => p.userId === userId && p.deletedAt === null);
  const prisma = {
    photo: {
      count: async ({ where }: Row) => live(where.userId).length,
      findFirst: async ({ where }: Row) => [...live(where.userId)].sort((a, b) => b.sortOrder - a.sortOrder)[0] ?? null,
      findMany: async ({ where, orderBy }: Row) => {
        const rows = [...live(where.userId)];
        expect(orderBy).toEqual([{ sortOrder: 'asc' }, { createdAt: 'asc' }]);
        return rows.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
      },
      create: async ({ data }: Row) => {
        const row = { id: `p${photos.length + 1}`, deletedAt: null, createdAt: new Date(photos.length), photoType: 'daily', reviewStatus: 'approved', moderationFlags: [], ...data };
        photos.push(row);
        return row;
      },
    },
  };
  return { photos, prisma: prisma as unknown as PrismaService };
}

const file = (name: string) => ({ mimetype: 'image/png', size: 10, buffer: Buffer.from(name), originalname: name }) as Express.Multer.File;
const moderation = { moderate: async () => ({ flags: [] }) };

describe('사진 목록과 순서', () => {
  it('새 사진은 맨 뒤 순서', async () => {
    const { photos, prisma } = fakeDb();
    const service = new PhotosService(prisma, moderation as never, new MemoryPhotoStorage());
    await service.uploadPhoto('u1', file('a'));
    await service.uploadPhoto('u1', file('b'));
    photos[0].sortOrder = 5;
    await service.uploadPhoto('u1', file('c'));
    expect(photos.map((p) => [p.sortOrder, p.isMain])).toEqual([[5, true], [1, false], [6, false]]);
  });

  it('사진 목록은 순서대로, 주소는 저장소가 준다', async () => {
    const { photos, prisma } = fakeDb();
    const service = new PhotosService(prisma, moderation as never, new MemoryPhotoStorage());
    await service.uploadPhoto('u1', file('a'));
    await service.uploadPhoto('u1', file('b'));
    photos[0].sortOrder = 3;
    const list = await service.listMyPhotos('u1');
    expect(list.map((p) => p.id)).toEqual(['p2', 'p1']);
    expect(list[0].signedUrl).toMatch(/^data:image\/png;base64,/);
  });
});
