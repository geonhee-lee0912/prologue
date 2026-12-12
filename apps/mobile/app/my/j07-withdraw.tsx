import { useLocalSearchParams } from 'expo-router';
import { Withdrawal } from '../../components/Withdrawal';

/** J07 — 회원 탈퇴. 개발 미리보기(mode=preview)는 실제 계정 대신 예시 계정을 초기화한다 */
export default function J07Withdraw() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return <Withdrawal preview={__DEV__ && mode === 'preview'} />;
}
