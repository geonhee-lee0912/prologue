import { StyleSheet, View } from 'react-native';
import type { SignupProfile } from '../domain/signup-profile';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { Photo } from './Photo';

/** 내 소개 편지와 홈 미리보기에서 같은 사진 순서와 소개글을 사용한다. */
export function LetterProfileOpening({ profile }: { profile: SignupProfile }) {
  const t = useTheme();
  const [cover, ...more] = profile.photos;
  return <View style={styles.opening}>
    {cover && <View style={styles.photos}>
      <Photo uri={cover} name="내 사진" width={152} height={152} rounded={16} />
      {more.length > 0 && <View style={styles.additional}>
        {more.map((uri, index) => <Photo key={index} uri={uri} name="내 사진" width={72} height={72} />)}
      </View>}
    </View>}
    {!!profile.selfIntroduction?.trim() && <Text style={[TYPE.body, { color: t.ink }]}>{profile.selfIntroduction}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  opening: { gap: SPACE.l },
  photos: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.s },
  additional: { gap: SPACE.s },
});
