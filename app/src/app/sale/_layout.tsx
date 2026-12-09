import { Stack } from 'expo-router/stack';

import { usePalette } from '@/ui/theme';

// The charge flow: amount -> method -> tap (or Pix) -> result.
export default function SaleLayout() {
  const c = usePalette();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="method" />
      <Stack.Screen name="tap" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="pix" options={{ gestureEnabled: false }} />
      <Stack.Screen name="result" options={{ animation: 'fade', gestureEnabled: false }} />
    </Stack>
  );
}
