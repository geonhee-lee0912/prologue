import { HttpStatus, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { Photo } from '@prisma/client';
import {
  ErrorCode,
  PHOTO_MODERATION_PROVIDER,
  PHOTO_STORAGE_PROVIDER,
  type PhotoModerationProvider,
  type PhotoStorage,
} from '@prologue/shared';
import { randomUUID } from 'node:crypto';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const MAX_PHOTOS_PER_USER = 6;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SIGNED_URL_TTL = 60 * 60; // 1시간

export interface PhotoView {
  id: string;
  photoType: 'main' | 'daily' | 'hobby';
  isMain: boolean;
  reviewStatus: string;
  moderationFlags: string[];
  signedUrl: string | null;
  createdAt: Date;
}

@Injectable()
export class PhotosService implements OnModuleInit {
  private readonly logger = new Logger(PhotosService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PHOTO_MODERATION_PROVIDER)
    private readonly moderation: PhotoModerationProvider,
    @Inject(PHOTO_STORAGE_PROVIDER)
    private readonly storage: PhotoStorage,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.storage.ensureReady();
  }

  async uploadPhoto(
    userId: string,
    file: Express.Multer.File,
    photoType: 'main' | 'daily' | 'hobby' = 'daily',
  ): Promise<PhotoView> {
    if (!file) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '파일이 첨부되지 않았습니다.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '지원하지 않는 파일 형식입니다 (JPEG, PNG, WEBP 만 허용).',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '파일 크기는 5MB 이하여야 합니다.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const existingCount = await this.prisma.photo.count({
      where: { userId, deletedAt: null },
    });
    if (existingCount >= MAX_PHOTOS_PER_USER) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `사진은 최대 ${MAX_PHOTOS_PER_USER}장까지 등록할 수 있습니다.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const ext = this.mimeToExt(file.mimetype);
    const storageKey = `${userId}/${randomUUID()}.${ext}`;

    // 1. mock 사진 검수 (현재는 항상 통과)
    const moderation = await this.moderation.moderate(storageKey);

    // 2. 저장소 업로드
    try {
      await this.storage.upload(storageKey, file.buffer, file.mimetype);
    } catch (error) {
      this.logger.error(`storage 업로드 실패: ${(error as Error).message}`);
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        '사진 업로드에 실패했습니다.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    // 3. Photo 레코드 생성 — 첫 사진이면 자동 메인, 순서는 맨 뒤
    const last = await this.prisma.photo.findFirst({ where: { userId, deletedAt: null }, orderBy: { sortOrder: 'desc' } });
    const photo = await this.prisma.photo.create({
      data: {
        userId,
        photoType,
        storageKey,
        isMain: existingCount === 0,
        sortOrder: last ? last.sortOrder + 1 : 0,
        moderationFlags: moderation.flags,
        reviewStatus: moderation.flags.length === 0 ? 'approved' : 'pending',
      },
    });

    return this.toView(photo);
  }

  async listMyPhotos(userId: string): Promise<PhotoView[]> {
    const photos = await this.prisma.photo.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return Promise.all(photos.map((p) => this.toView(p)));
  }

  async deletePhoto(userId: string, photoId: string): Promise<{ deleted: true }> {
    const photo = await this.prisma.photo.findUnique({ where: { id: photoId } });
    if (!photo || photo.userId !== userId || photo.deletedAt !== null) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        '사진을 찾을 수 없습니다.',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.photo.update({
      where: { id: photoId },
      data: { deletedAt: new Date(), isMain: false },
    });

    // 메인 사진이 삭제되었다면 남은 사진 중 가장 오래된 걸 자동 메인
    if (photo.isMain) {
      const next = await this.prisma.photo.findFirst({
        where: { userId, deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      if (next) {
        await this.prisma.photo.update({
          where: { id: next.id },
          data: { isMain: true },
        });
      }
    }

    // 저장소에서도 제거 (실패해도 응답은 성공 — orphan 은 cron 으로 청소)
    await this.storage.remove([photo.storageKey]);

    return { deleted: true };
  }

  /** 프로필 저장에서 빠진 사진의 파일을 지운다 — 실패해도 던지지 않는다(저장소가 경고만 남긴다) */
  async removeStored(keys: string[]): Promise<void> {
    await this.storage.remove(keys);
  }

  async setMain(userId: string, photoId: string): Promise<PhotoView[]> {
    const photo = await this.prisma.photo.findUnique({ where: { id: photoId } });
    if (!photo || photo.userId !== userId || photo.deletedAt !== null) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        '사진을 찾을 수 없습니다.',
        HttpStatus.NOT_FOUND,
      );
    }
    if (photo.reviewStatus === 'rejected') {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '반려된 사진은 대표 사진으로 지정할 수 없습니다.',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.prisma.$transaction([
      this.prisma.photo.updateMany({
        where: { userId, isMain: true },
        data: { isMain: false },
      }),
      this.prisma.photo.update({
        where: { id: photoId },
        data: { isMain: true },
      }),
    ]);

    return this.listMyPhotos(userId);
  }

  private async toView(photo: Photo): Promise<PhotoView> {
    const signedUrl = await this.storage.viewUrl(photo.storageKey, SIGNED_URL_TTL);

    return {
      id: photo.id,
      photoType: photo.photoType,
      isMain: photo.isMain,
      reviewStatus: photo.reviewStatus,
      moderationFlags: photo.moderationFlags,
      signedUrl,
      createdAt: photo.createdAt,
    };
  }

  private mimeToExt(mime: string): string {
    if (mime === 'image/jpeg') return 'jpg';
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    return 'bin';
  }
}
