import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * 출시용·개발용 앱 (운영자 2027-01-02). 같은 코드로 두 앱을 빌드한다 — 번들 ID·이름·아이콘·돌아오는 주소가 달라
 * 한 휴대폰에 나란히 깔린다. 어느 서버에 붙는지는 빌드할 때의 EXPO_PUBLIC_API_BASE_URL 이 정한다.
 * APP_VARIANT=production 으로 빌드할 때만 출시용이고, 그 밖(로컬 실행 포함)은 개발용이다.
 */
export type AppVariant = 'production' | 'development';

export type AppConfig = {
  name?: string;
  icon?: string;
  scheme?: string | string[];
  ios?: { bundleIdentifier?: string; [key: string]: unknown };
  android?: { package?: string; adaptiveIcon?: { foregroundImage?: string; [key: string]: unknown }; [key: string]: unknown };
  [key: string]: unknown;
};

export const VARIANTS = {
  production: { name: '프롤로그', id: 'com.braveshine.prologue', scheme: 'prologue', icon: null, foreground: null },
  development: {
    name: '프롤로그 개발', id: 'com.braveshine.prologue.dev', scheme: 'prologue-dev',
    icon: './assets/brand/app-icon-dev.png', foreground: './assets/brand/app-icon-android-foreground-dev.png',
  },
} as const;

export const appVariant = (value: string | undefined): AppVariant => (value === 'production' ? 'production' : 'development');

export function variantConfig<T extends AppConfig>(base: T, variant: AppVariant): T {
  const v = VARIANTS[variant];
  return {
    ...base,
    name: v.name,
    scheme: v.scheme,
    icon: v.icon ?? base.icon,
    ios: { ...base.ios, bundleIdentifier: v.id },
    android: {
      ...base.android,
      package: v.id,
      adaptiveIcon: { ...base.android?.adaptiveIcon, foregroundImage: v.foreground ?? base.android?.adaptiveIcon?.foregroundImage },
    },
  };
}

/** app.json 이 바탕이고, 빌드할 때의 APP_VARIANT 로 출시용·개발용을 고른다.
 * 이 파일 하나에 둔다 — Expo 는 설정 파일에서 다른 .ts 파일을 불러오지 못한다 */
export default ({ config }: ConfigContext): ExpoConfig =>
  variantConfig(config as AppConfig, appVariant(process.env.APP_VARIANT)) as unknown as ExpoConfig;
