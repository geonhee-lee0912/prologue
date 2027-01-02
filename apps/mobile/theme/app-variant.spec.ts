import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { appVariant, variantConfig } from '../app.config';

const root = path.resolve(__dirname, '..');
const { expo } = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'));

describe('출시용·개발용 앱', () => {
  it('출시용은 프롤로그, 개발용은 프롤로그 개발 — 번들 ID 가 달라 한 휴대폰에 나란히 깔린다', () => {
    const prod = variantConfig(expo, 'production');
    const dev = variantConfig(expo, 'development');
    expect([prod.name, prod.ios?.bundleIdentifier, prod.android?.package]).toEqual(['프롤로그', 'com.braveshine.prologue', 'com.braveshine.prologue']);
    expect([dev.name, dev.ios?.bundleIdentifier, dev.android?.package]).toEqual(['프롤로그 개발', 'com.braveshine.prologue.dev', 'com.braveshine.prologue.dev']);
  });

  it('앱으로 돌아오는 주소(scheme)도 달라 로그인 뒤 엉뚱한 앱이 열리지 않는다', () => {
    expect(variantConfig(expo, 'production').scheme).toBe('prologue');
    expect(variantConfig(expo, 'development').scheme).toBe('prologue-dev');
  });

  it('개발용은 DEV 표시가 있는 아이콘을 쓴다', () => {
    const dev = variantConfig(expo, 'development');
    expect(dev.icon).toBe('./assets/brand/app-icon-dev.png');
    expect(dev.android?.adaptiveIcon?.foregroundImage).toBe('./assets/brand/app-icon-android-foreground-dev.png');
    expect(variantConfig(expo, 'production').icon).toBe(expo.icon);
  });

  it('나머지 설정(플러그인·방향 등)은 그대로 둔다', () => {
    expect(variantConfig(expo, 'development').plugins).toEqual(expo.plugins);
    expect(variantConfig(expo, 'development').orientation).toBe(expo.orientation);
  });

  it('APP_VARIANT 가 production 일 때만 출시용, 그 밖에는 개발용', () => {
    expect(appVariant('production')).toBe('production');
    expect(appVariant('development')).toBe('development');
    expect(appVariant(undefined)).toBe('development');
    expect(appVariant('prod')).toBe('development');
  });
});
