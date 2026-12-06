import { Stack } from 'expo-router';

export const unstable_settings = { initialRouteName: 'friends' };

export default function HomeLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
