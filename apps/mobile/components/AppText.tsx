/**
 * 앱의 모든 글자 — Pretendard (theme/fonts.ts).
 * react-native 의 Text·TextInput 대신 이것을 쓴다. 굵기(fontWeight)는 글꼴 파일로 바뀌고,
 * 안쪽 Text 는 RN 처럼 바깥 굵기를 물려받는다.
 */
import { createContext, useContext, type Ref } from 'react';
import {
  Platform,
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { fontFamilyFor } from '../theme/fonts';
import { TYPE } from '../theme/tokens';

/** 한국어를 단어 단위로 줄바꿈한다 — iOS 는 hangul-word, 웹은 keep-all (운영자 검토 2026-12-06). 안드로이드는 아직 글자 단위다 */
const keepWords = (Platform.OS === 'web' ? { wordBreak: 'keep-all' } : undefined) as TextStyle | undefined;

const InheritedWeight = createContext<TextStyle['fontWeight']>(undefined);

function fontStyle(weight: TextStyle['fontWeight']): TextStyle {
  return { fontFamily: fontFamilyFor(weight), fontWeight: 'normal' };
}

export function Text({ style, children, ...rest }: TextProps) {
  const inherited = useContext(InheritedWeight);
  const flat = StyleSheet.flatten(style);
  const weight = flat?.fontWeight ?? inherited ?? TYPE.body.fontWeight;
  const defaultStyle = inherited === undefined && flat?.fontSize === undefined ? TYPE.body : undefined;
  return (
    <RNText lineBreakStrategyIOS="hangul-word" {...rest} style={[defaultStyle, keepWords, style, fontStyle(weight)]}>
      <InheritedWeight.Provider value={weight}>{children}</InheritedWeight.Provider>
    </RNText>
  );
}

/** ref 로 입력창을 열 수 있다 (갈피 "직접 말할래요") */
export function TextInput({ style, ref, ...rest }: TextInputProps & { ref?: Ref<RNTextInput> }) {
  return <RNTextInput ref={ref} {...rest} style={[TYPE.body, style, fontStyle(StyleSheet.flatten(style)?.fontWeight)]} />;
}
