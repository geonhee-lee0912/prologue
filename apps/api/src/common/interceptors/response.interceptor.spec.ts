import { StreamableFile } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { ResponseInterceptor } from './response.interceptor';

const run = (value: unknown) =>
  firstValueFrom(new ResponseInterceptor().intercept({} as never, { handle: () => of(value) }));

describe('ResponseInterceptor', () => {
  it('보통 응답은 { data } 로 감싼다', async () => {
    expect(await run({ a: 1 })).toEqual({ data: { a: 1 } });
  });

  it('파일 응답(편지 사진)은 감싸지 않고 그대로 보낸다 — 감싸면 사진이 JSON 글로 내려간다', async () => {
    const file = new StreamableFile(Buffer.from([1, 2, 3]), { type: 'image/png' });
    expect(await run(file)).toBe(file);
  });
});
