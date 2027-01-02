/** 버튼 · 글자 버튼 · 맨 아래 고정 버튼 — docs/agent/design-system.md */
import { Ionicons } from '@expo/vector-icons';
import { cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BUTTON_SIZES, buttonColors, ctaBottomPadding, type ButtonKind, type ButtonSize } from '../../theme/ds';
import { COLORS, GUTTER, SPACE, TYPE } from '../../theme/tokens';
import { Text } from '../AppText';

export type { ButtonKind, ButtonSize };

/** 불러오는 중 — 글자 대신 점 세 개가 차례로 깜빡인다 (TDS Button loading) */
function LoadingDots({ color }: { color: string }) {
  const values = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.stagger(100, values.map(v => Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: Platform.OS !== 'web' }),
    ]))));
    loop.start();
    return () => loop.stop();
  }, [values]);
  return <View style={styles.dots}>{values.map((opacity, i) =>
    <Animated.View key={i} style={[styles.dot, { backgroundColor: color, opacity }]} />)}</View>;
}

export function Button({
  label, onPress, kind = 'primary', size = 56, display = 'block', disabled = false, loading = false, accessibilityLabel, style,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  size?: ButtonSize;
  /** block 은 부모 폭(가로로 둘 땐 나눠 가짐), inline 은 글자만큼, full 은 둥글기 없이 끝까지 */
  display?: 'block' | 'inline' | 'full';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const spec = BUTTON_SIZES[size];
  const colors = buttonColors(kind, disabled, COLORS);
  const dimmed = disabled && kind !== 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      hitSlop={size <= 38 ? { top: (44 - size) / 2, bottom: (44 - size) / 2 } : undefined}
      style={({ pressed }) => [
        styles.button,
        display === 'block' && styles.block,
        display === 'inline' && styles.inline,
        {
          // block 은 예전 버튼처럼 flex 1 — 세로 줄 안에서도 줄어들지 않게 높이를 최소값으로 둔다
          minHeight: size,
          height: display === 'block' ? undefined : size,
          paddingHorizontal: display === 'block' ? Math.min(spec.paddingX, 16) : spec.paddingX,
          borderRadius: display === 'full' ? 0 : spec.radius,
          backgroundColor: colors.background,
          opacity: dimmed ? 0.4 : 1,
          transform: pressed && display === 'inline' ? [{ scale: 0.96 }] : undefined,
        },
        style,
      ]}
    >
      {({ pressed }) => <>
        {pressed && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: COLORS.press, borderRadius: display === 'full' ? 0 : spec.radius }]} />}
        {loading ? <LoadingDots color={colors.text} /> :
          <Text style={[spec.text, styles.label, { color: colors.text }, pressed && display !== 'inline' && styles.shrink]}>{label}</Text>}
      </>}
    </Pressable>
  );
}

/** 글자 버튼 — 보조 회색 14 굵게. 글자만 · 밑줄 · 오른쪽 화살표. 코랄 글자 버튼은 쓰지 않는다 */
export function TextButton({ label, onPress, variant = 'clear', tone = 'sub', disabled, accessibilityLabel }: {
  label: string;
  onPress: () => void;
  variant?: 'clear' | 'underline' | 'arrow';
  tone?: 'sub' | 'ink' | 'danger';
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const color = { sub: COLORS.sub, ink: COLORS.ink, danger: COLORS.danger }[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} disabled={disabled} onPress={onPress}
    hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
    style={({ pressed }) => [styles.textButton, pressed && styles.textPressed, disabled && styles.textDisabled]}>
    <Text style={[TYPE.action, { color }, variant === 'underline' && styles.underline]}>{label}</Text>
    {variant === 'arrow' && <Ionicons accessible={false} name="chevron-forward" size={14} color={color} />}
  </Pressable>;
}

/** 키보드가 올라와 있는지 — 웹은 늘 false (브라우저가 화면을 줄인다) */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

/**
 * 맨 아래 고정 버튼 칸 — 좌우 20, 아래 max(안전 영역, 18), 위로 흰색 번짐 (TDS BottomCTA).
 * 버튼이 둘이면 가로 1:1, 주 버튼을 오른쪽(secondary 다음 primary)에 둔다.
 * 화면 맨 아래(ScrollView 밖)에 둔다. 키보드가 올라오면 KeyboardAvoidingView 안에서 키보드 위에 붙고, 버튼 하나면 끝까지 채운다.
 */
export function BottomCTA({ children, above, below, fade = true, safeArea = true }: {
  children: ReactNode;
  /** 버튼 위 짧은 안내 한 줄 */
  above?: ReactNode;
  /** 버튼 아래 짧은 안내 한 줄 또는 글자 버튼 */
  below?: ReactNode;
  fade?: boolean;
  /** 화면이 이미 아래 안전 영역을 비웠으면 false */
  safeArea?: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  const single = items.length === 1 && !above && !below;
  if (keyboard && single && isValidElement(items[0])) return <View style={styles.keyboardSingle}>{cloneElement(items[0] as ReactElement<{ display?: string }>, { display: 'full' })}</View>;
  return <View style={[styles.cta, { paddingBottom: safeArea ? ctaBottomPadding(bottom) : 18 }]}>
    {fade && <View pointerEvents="none" style={styles.fade}>
      {[0.25, 0.5, 0.75, 0.92].map(o => <View key={o} style={[styles.fadeStep, { opacity: o }]} />)}
    </View>}
    {typeof above === 'string' ? <Text style={styles.accessory}>{above}</Text> : above}
    <View style={styles.ctaRow}>{items}</View>
    {typeof below === 'string' ? <Text style={styles.accessory}>{below}</Text> : below}
  </View>;
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  block: { flex: 1 },
  inline: { alignSelf: 'flex-start' },
  label: { textAlign: 'center' },
  shrink: { transform: [{ scale: 0.96 }] },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  textButton: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 8 },
  textPressed: { backgroundColor: COLORS.fill },
  textDisabled: { opacity: 0.38 },
  underline: { textDecorationLine: 'underline' },
  cta: { paddingHorizontal: GUTTER.cta, paddingTop: SPACE.m, gap: SPACE.l, backgroundColor: COLORS.bg },
  ctaRow: { flexDirection: 'row', gap: SPACE.s },
  fade: { position: 'absolute', left: 0, right: 0, top: -37, height: 37 },
  fadeStep: { flex: 1, backgroundColor: COLORS.bg },
  accessory: { ...TYPE.supporting, color: COLORS.sub, textAlign: 'center' },
  /** 세로로 두어 전체 폭 버튼이 옆으로 늘어나게 한다 — 가로로 두면 글자 폭만큼 줄어든다 */
  keyboardSingle: { alignItems: 'stretch' },
});
