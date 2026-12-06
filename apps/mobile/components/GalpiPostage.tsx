import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GALPI_AVATAR } from '../assets/galpi';

export function GalpiPostage({ portraitUri, compact = false, onOpenPhoto }: {
  portraitUri?: string; compact?: boolean; onOpenPhoto?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const artwork = <View aria-hidden pointerEvents="none" style={[styles.postage, compact && styles.compactPostage]}>
    <View style={[styles.stamp, portraitUri && styles.photoStamp]}>
      <Image accessible={false}
        source={portraitUri ? { uri: portraitUri } : GALPI_AVATAR} contentFit="cover"
        contentPosition={portraitUri ? { left: '64%', top: '50%' } : 'center'} style={styles.portrait} />
    </View>
    <Image accessible={false} source={require('../assets/galpi/postmark.svg')} contentFit="contain" style={StyleSheet.absoluteFill} />
    {portraitUri && <View style={styles.zoomHint}><Ionicons name="expand-outline" size={10} color="white" /></View>}
  </View>;
  if (!portraitUri) return artwork;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="대표 사진 크게 보기" onPress={onOpenPhoto ?? (() => setExpanded(true))}>
      {artwork}
    </Pressable>
    {expanded && <Modal visible transparent animationType="fade" onRequestClose={() => setExpanded(false)}>
      <PostagePhotoViewer uri={portraitUri} onClose={() => setExpanded(false)} />
    </Modal>}
  </>;
}

export function PostagePhotoViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return <View style={styles.viewer} accessibilityViewIsModal>
    <Image accessible accessibilityLabel="대표 사진" source={{ uri }}
      contentFit="contain" style={StyleSheet.absoluteFill} />
    <Pressable accessibilityRole="button" accessibilityLabel="사진 닫기" onPress={onClose}
      style={[styles.close, { top: insets.top + 8 }]}>
      <Ionicons name="close" size={24} color="white" />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  postage: { width: 105, height: 64, alignSelf: 'flex-start' },
  compactPostage: { width: 88, maxWidth: '40%' },
  stamp: { position: 'absolute', right: 3, top: 1, width: 45, height: 52, padding: 4,
    backgroundColor: '#E4EBE1', borderColor: '#B6C4AD', borderWidth: 1.5, borderStyle: 'dashed', transform: [{ rotate: '6deg' }] },
  photoStamp: { width: 54, height: 60, top: 2, backgroundColor: '#FAF8F1', borderColor: '#BDBAAE',
    transform: [{ rotate: '4deg' }] },
  portrait: { flex: 1, width: '100%', borderColor: '#ADBBA4', borderWidth: StyleSheet.hairlineWidth },
  zoomHint: { position: 'absolute', right: 1, bottom: 2, width: 16, height: 16, borderRadius: 8,
    backgroundColor: '#42443F', alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: '#181818' },
  close: { position: 'absolute', right: 12, width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.48)' },
});
