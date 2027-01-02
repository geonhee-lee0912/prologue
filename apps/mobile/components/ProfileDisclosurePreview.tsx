import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { profileDisclosure, type SignupProfile } from '../domain/signup-profile';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { GalpiPostage, PostagePhotoViewer } from './GalpiPostage';
import { LetterProfileOpening } from './LetterProfileOpening';
import { profileSheetEdges } from './profile-sheet-insets';
import { Segmented } from './ds';
import { IconButton } from './ui';

const stages = ['첫 편지', '서로 동의한 뒤'] as const;
type Stage = typeof stages[number];

export function ProfileDisclosurePreview({ draft, age, onClose }: {
  draft: SignupProfile; age: number; onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>('첫 편지');
  const [enlarged, setEnlarged] = useState(false);
  const { firstLetter, sharedProfile } = profileDisclosure(draft, age);
  const close = () => enlarged ? setEnlarged(false) : onClose();
  return <Modal visible transparent animationType="fade" onRequestClose={close}>
    {enlarged && firstLetter.photoUri ? <PostagePhotoViewer uri={firstLetter.photoUri} onClose={close} /> :
      <View style={s.overlay}>
        <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView accessibilityViewIsModal edges={profileSheetEdges} style={[s.sheet, stage === '서로 동의한 뒤' && s.tallSheet]}>
          <View aria-hidden style={s.handle} />
          <View style={s.heading}>
            <Text accessibilityRole="header" style={s.title}>상대에게 보이는 모습</Text>
            <IconButton name="close" label="미리보기 닫기" onPress={onClose} />
          </View>
          <Segmented items={stages.map(key => ({ key, label: key }))} value={stage} onChange={setStage} />
          <ScrollView key={stage} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
            {stage === '첫 편지' ? <>
              <View style={s.postcard}>
                <View style={s.address}>
                  <Text style={s.to}>받는 분께</Text>
                  <GalpiPostage portraitUri={firstLetter.photoUri ?? undefined} onOpenPhoto={() => setEnlarged(true)} />
                </View>
                <Text style={s.message}>제가 소개해 드리고 싶은 분은{' '}
                  <Text style={s.introName}>{firstLetter.name || '[소개용 이름]'}</Text> 님이에요.</Text>
                <Text style={s.signature}>갈피 드림</Text>
              </View>
              <View style={s.noteRow}>
                <Ionicons accessible={false} name="eye-outline" color={c.sub} size={17} />
                <Text style={s.note}>첫 편지에는 대표 사진과 소개용 이름이 담겨요. 상대는 우표를 눌러 사진을 크게 볼 수 있어요.</Text>
              </View>
            </> : <>
              <Text style={s.muted}>두 분이 프로필 공개에 동의하면 이렇게 보여요.</Text>
              <LetterProfileOpening profile={sharedProfile} />
            </>}
          </ScrollView>
        </SafeAreaView>
      </View>}
  </Modal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.dim },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '88%', alignSelf: 'center', flexShrink: 1,
    paddingHorizontal: SPACE.xl, paddingTop: SPACE.s, backgroundColor: c.bg,
    borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, overflow: 'hidden' },
  tallSheet: { height: '85%' },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: c.lineStrong, alignSelf: 'center', marginBottom: SPACE.s },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACE.s },
  title: { ...TYPE.heading, flex: 1, color: c.ink },
  content: { gap: SPACE.l, paddingTop: SPACE.l, paddingBottom: SPACE.xl },
  postcard: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D7DED9', padding: SPACE.l },
  address: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.s,
    paddingBottom: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DBE1DC' },
  to: { ...TYPE.heading, color: c.ink, flex: 1 }, message: { ...TYPE.body, color: c.ink, marginTop: SPACE.l },
  introName: { ...TYPE.label, color: c.ink }, signature: { ...TYPE.action, color: c.ink, textAlign: 'right', marginTop: SPACE.l },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.s },
  muted: { ...TYPE.supporting, color: c.sub }, note: { ...TYPE.supporting, flex: 1, color: c.sub },
});
