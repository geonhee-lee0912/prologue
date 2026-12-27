/**
 * 올라오는 창 · 확인창 · 토스트 — docs/agent/design-system.md
 * 확인창과 토스트는 어디서나 부른다: `await confirm({...})`, `showToast('보냈어요')`. 그리는 곳은 앱 뿌리의 <OverlayHost />.
 */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { Text } from '../AppText';
import { Button } from './Button';

/**
 * 올라오는 창 — 양옆·아래 10 띄운 떠 있는 카드, 둥글기 28, 손잡이, 최대 화면 70%. 바깥을 누르면 닫힌다.
 * footer 에는 버튼(56)을 하나 또는 둘(1:1) 둔다.
 */
export function Sheet({ visible, onClose, title, description, children, footer, scroll = true, height }: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** 고정 높이 비율(예: 0.58). 없으면 내용만큼, 최대 70% */
  height?: number;
}) {
  const { bottom } = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="닫기" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, { marginBottom: Math.max(bottom, 10), maxHeight: screen * 0.7 }, height ? { height: screen * height } : null]}>
        <View accessible={false} style={styles.grabber} />
        {(!!title || !!description) && <View style={styles.sheetHeader}>
          {!!title && <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>}
          {!!description && <Text style={styles.sheetDescription}>{description}</Text>}
        </View>}
        {scroll ? <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={height ? styles.flex : styles.shrink} contentContainerStyle={styles.sheetBody}>{children}</ScrollView>
          : <View style={[styles.sheetBody, height ? styles.flex : null]}>{children}</View>}
        {footer && <View style={styles.sheetFooter}>{footer}</View>}
      </View>
    </View>
  </Modal>;
}

type DialogRequest = {
  title: string;
  message?: string;
  confirmLabel?: string;
  /** 없으면 버튼 하나짜리 알림 */
  cancelLabel?: string;
  /** 되돌릴 수 없는 일 — 오른쪽 버튼이 위험 빨강 */
  danger?: boolean;
};
type Pending = DialogRequest & { resolve: (ok: boolean) => void };
type Toast = { id: number; message: string; icon: 'check' | 'alert'; duration: number };

let dialogListener: ((p: Pending | null) => void) | null = null;
let toastListener: ((t: Toast | null) => void) | null = null;
let toastSeq = 0;

/** 확인창 — 오른쪽 버튼을 누르면 true. 바깥을 눌러도 닫히지 않는다 */
export function confirm(request: DialogRequest): Promise<boolean> {
  return new Promise(resolve => {
    if (!dialogListener) { resolve(false); return; }
    dialogListener({ cancelLabel: '취소', confirmLabel: '확인', ...request, resolve });
  });
}

/** 버튼 하나짜리 알림 */
export function alertDialog(title: string, message?: string): Promise<void> {
  return confirm({ title, message, cancelLabel: undefined, confirmLabel: '확인' }).then(() => undefined);
}

/** 토스트 — 아래에 잠깐 떴다 사라진다. 3초 */
export function showToast(message: string, options: { icon?: 'check' | 'alert'; duration?: number } = {}) {
  toastListener?.({ id: ++toastSeq, message, icon: options.icon ?? 'check', duration: options.duration ?? 3000 });
}

function Dialog({ pending, done }: { pending: Pending; done: (ok: boolean) => void }) {
  const [shake, setShake] = useState(false);
  useEffect(() => { if (!shake) return; const t = setTimeout(() => setShake(false), 240); return () => clearTimeout(t); }, [shake]);
  return <Modal visible transparent animationType="fade" onRequestClose={() => done(false)} statusBarTranslucent>
    <View style={styles.dialogOverlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setShake(true)} />
      <View accessibilityViewIsModal accessibilityRole="alert" style={[styles.dialog, shake && styles.dialogShake]}>
        <Text accessibilityRole="header" style={styles.dialogTitle}>{pending.title}</Text>
        {!!pending.message && <Text style={styles.dialogMessage}>{pending.message}</Text>}
        <View style={styles.dialogButtons}>
          {pending.cancelLabel !== undefined && <Button size={48} kind="secondary" label={pending.cancelLabel} onPress={() => done(false)} />}
          <Button size={48} kind={pending.danger ? 'danger' : 'primary'} label={pending.confirmLabel ?? '확인'} onPress={() => done(true)} />
        </View>
      </View>
    </View>
  </Modal>;
}

/** 토스트 한 장 — 먹색 바탕, 아래 안전 영역 + 20, 한 줄이면 알약 */
export function ToastView({ message, icon = 'alert' }: { message: string; icon?: 'check' | 'alert' }) {
  const { bottom } = useSafeAreaInsets();
  return <View pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toastWrap, { bottom: bottom + SPACE.lx }]}>
    <View style={styles.toast}>
      <Ionicons accessible={false} name={icon === 'check' ? 'checkmark-circle' : 'alert-circle'} size={20} color={COLORS.onInk} />
      <Text style={styles.toastText}>{message}</Text>
    </View>
  </View>;
}

/** 앱 뿌리에 한 번 둔다 */
export function OverlayHost() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    dialogListener = p => setPending(p);
    toastListener = t => setToast(t);
    return () => { dialogListener = null; toastListener = null; };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(current => current?.id === toast.id ? null : current), toast.duration);
    return () => clearTimeout(timer);
  }, [toast]);
  return <>
    {pending && <Dialog pending={pending} done={ok => { setPending(null); pending.resolve(ok); }} />}
    {toast && <ToastView key={toast.id} message={toast.message} icon={toast.icon} />}
  </>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  overlay: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 10, backgroundColor: COLORS.dim },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: COLORS.bg, borderRadius: RADIUS.sheet, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 48, height: 4, borderRadius: 2, backgroundColor: COLORS.line, marginTop: SPACE.s, marginBottom: SPACE.xs },
  sheetHeader: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.m, paddingBottom: SPACE.m, gap: SPACE.s },
  sheetTitle: { ...TYPE.heading, color: COLORS.ink },
  sheetDescription: { ...TYPE.supporting, color: COLORS.sub },
  sheetBody: { paddingBottom: SPACE.s },
  sheetFooter: { flexDirection: 'row', gap: SPACE.s, paddingHorizontal: SPACE.lx, paddingTop: SPACE.s, paddingBottom: 18 },
  dialogOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.dim, padding: SPACE.xl },
  dialog: { width: '100%', maxWidth: 312, backgroundColor: COLORS.bg, borderRadius: RADIUS.dialog, paddingTop: 22, paddingHorizontal: 22, paddingBottom: SPACE.l },
  dialogShake: { transform: [{ translateX: 4 }] },
  dialogTitle: { ...TYPE.heading, color: COLORS.ink },
  dialogMessage: { fontSize: 15, lineHeight: 22, color: COLORS.sub, marginTop: SPACE.s },
  dialogButtons: { flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.lx },
  toastWrap: { position: 'absolute', left: SPACE.lx, right: SPACE.lx, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, maxWidth: 500, paddingVertical: 14, paddingHorizontal: SPACE.lx, borderRadius: 24, backgroundColor: COLORS.ink },
  toastText: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: COLORS.onInk, flexShrink: 1 },
});
