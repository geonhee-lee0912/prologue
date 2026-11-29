import { StyleSheet, useWindowDimensions, View } from 'react-native';

export function ChatStationery({ ruling }: { ruling: string }) {
  const { height } = useWindowDimensions();
  const spacing = 36;
  return <View accessible={false} aria-hidden pointerEvents="none"
    style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
    {Array.from({ length: Math.ceil(height / spacing) }, (_, i) =>
      <View key={i} style={{ position: 'absolute', top: (i + 1) * spacing, left: 0, right: 0,
        height: StyleSheet.hairlineWidth, backgroundColor: ruling }} />)}
  </View>;
}
