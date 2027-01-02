import { POLICY } from '@prologue/shared/policy';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { introductionLimit } from '../domain/signup-profile';
import { saveResumeIntro, validResumeIntro } from '../domain/resume-profile-intro';
import { api, sessionReadFailure } from '../lib/api';
import { authStorage } from '../lib/auth-storage';
import { COLORS, SPACE, TYPE, RADIUS } from '../theme/tokens';
import { Text, TextInput } from './AppText';
import { Button } from './ui';

/** 서버의 profile_intro 단계에서 기존 계정의 소개문 한 필드만 이어 쓴다. */
export function ResumeProfileIntro({ onSaved, onLogin }: { onSaved: () => void; onLogin: () => void }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'saving' | 'readError' | 'saveError' | 'expired'>('loading');
  const [intro, setIntro] = useState('');
  const [attempt, setAttempt] = useState(0);
  const session = useRef<string | null>(null);
  const writeRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setPhase('loading');
    const timeout = setTimeout(() => { if (active) { setPhase('readError'); active = false; controller.abort(); } }, 12_000);
    void (async () => {
      try {
        const token = await authStorage.getAccessToken();
        if (!active) return;
        if (!token) { setPhase('expired'); return; }
        const result = await api.getMyProfile(token, controller.signal);
        if (!active) return;
        const value = result.profile?.intro;
        if (!('profile' in result) || (value != null && typeof value !== 'string')) { setPhase('readError'); return; }
        session.current = token;
        setIntro(value ?? '');
        setPhase('ready');
      } catch (error) {
        if (active) setPhase(sessionReadFailure(error) === 'expired' ? 'expired' : 'readError');
      } finally { clearTimeout(timeout); }
    })();
    return () => { active = false; session.current = null; controller.abort(); writeRequest.current?.abort(); clearTimeout(timeout); };
  }, [attempt]);
  const save = async () => {
    const token = session.current;
    if (!token || writeRequest.current) return;
    const controller = new AbortController();
    writeRequest.current = controller;
    setPhase('saving');
    const timeout = setTimeout(() => {
      controller.abort();
      if (writeRequest.current === controller && session.current === token) { writeRequest.current = null; setPhase('saveError'); }
    }, 12_000);
    const result = await saveResumeIntro(intro, token, authStorage.getAccessToken, (current, patch) => api.updateMyProfile(current, patch, controller.signal), controller.signal);
    clearTimeout(timeout);
    if (writeRequest.current !== controller || session.current !== token) return;
    writeRequest.current = null;
    if (result === 'saved') onSaved();
    else setPhase(result === 'expired' ? 'expired' : 'saveError');
  };
  if (phase === 'loading') return <ActivityIndicator accessibilityLabel="기존 소개 불러오는 중" color={COLORS.ink} />;
  if (phase === 'readError' || phase === 'expired') return <View style={styles.body}>
    <Text style={styles.hint}>{phase === 'expired' ? '계정 확인을 위해 다시 로그인해 주세요.' : '기존 소개를 불러오지 못했어요.'}</Text>
    <View style={styles.action}><Button variant="secondary" label={phase === 'expired' ? '로그인' : '다시 불러오기'} onPress={phase === 'expired' ? onLogin : () => setAttempt(n => n + 1)} /></View>
  </View>;
  const valid = validResumeIntro(intro);
  return <View style={styles.body}>
    <Text style={styles.hint}>소개에 담고 싶은 내 이야기를 {POLICY.profile.minIntroLength}자 이상 적어 주세요.</Text>
    <TextInput style={styles.input} accessibilityLabel="내 소개" value={intro} onChangeText={setIntro}
      editable={phase !== 'saving'} maxLength={introductionLimit} multiline textAlignVertical="top" />
    <Text style={styles.count}>{intro.length}/{introductionLimit}</Text>
    {phase === 'saveError' && <Text style={styles.hint} accessibilityLiveRegion="polite">저장 결과를 확인하지 못했어요. 내용을 확인하고 다시 저장해 주세요.</Text>}
    <View style={styles.action}><Button label={phase === 'saving' ? '저장 중' : '저장하고 계속'} disabled={!valid || phase === 'saving'} onPress={() => void save()} /></View>
  </View>;
}
const styles = StyleSheet.create({
  body: { gap: SPACE.s },
  action: { flexDirection: 'row' },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  input: { ...TYPE.body, minHeight: 120, padding: SPACE.m, backgroundColor: COLORS.fill, color: COLORS.ink, borderRadius: RADIUS.chip },
  count: { ...TYPE.caption, color: COLORS.sub, textAlign: 'right' },
});
