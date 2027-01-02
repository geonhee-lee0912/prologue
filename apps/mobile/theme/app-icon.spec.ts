import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VARIANTS } from '../app.config';

const root = path.resolve(__dirname, '..');
const { expo } = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'));

/** PNG 머리에서 크기와 색 방식만 읽는다. 색 방식 2 는 투명 없음, 6 은 투명 있음 */
function readPng(file: string) {
  const png = readFileSync(path.join(root, file));
  expect(png.toString('latin1', 1, 4)).toBe('PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), colorType: png[25] };
}

describe('앱 아이콘', () => {
  it('앱스토어가 받는 모양이다 — 1024 정사각형, 투명 없음', () => {
    expect(readPng(expo.icon)).toEqual({ width: 1024, height: 1024, colorType: 2 });
  });

  it('안드로이드는 앞그림(투명)과 바탕(투명 없음)을 나눠 쓴다', () => {
    const { foregroundImage, backgroundImage } = expo.android.adaptiveIcon;
    expect(readPng(foregroundImage)).toEqual({ width: 1024, height: 1024, colorType: 6 });
    expect(readPng(backgroundImage)).toEqual({ width: 1024, height: 1024, colorType: 2 });
  });

  it('개발용 아이콘도 같은 모양이다 — 아이콘은 투명 없음, 안드로이드 앞그림은 투명', () => {
    expect(readPng(VARIANTS.development.icon)).toEqual({ width: 1024, height: 1024, colorType: 2 });
    expect(readPng(VARIANTS.development.foreground)).toEqual({ width: 1024, height: 1024, colorType: 6 });
  });
});
