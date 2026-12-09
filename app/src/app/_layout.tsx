import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router/stack';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CheckoutProvider } from '@/lib/checkout';
import { LogoMark } from '@/ui/icons';
import { useIsDark, usePalette } from '@/ui/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Retrying a 4xx never helps; network blips get one more try.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <CheckoutProvider>
            <PhoneColumn>{fontsLoaded ? <Routes /> : <Splash />}</PhoneColumn>
          </CheckoutProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Routes() {
  const { ready, merchant } = useAuth();
  const c = usePalette();
  const dark = useIsDark();
  if (!ready) return <Splash />;

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={!merchant}>
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!merchant}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="sale" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
          <Stack.Screen name="sales/[id]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

/** On a desktop browser the web demo is a phone-width column instead of a stretched app. */
function PhoneColumn({ children }: { children: ReactNode }) {
  const c = usePalette();
  if (Platform.OS !== 'web') return children;
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: c.soft }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 440, overflow: 'hidden', borderLeftWidth: 1, borderRightWidth: 1, borderColor: c.line }}>{children}</View>
    </View>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: '#0B1E3A', alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar style="light" />
      <LogoMark size={56} tile="#FFFFFF" color="#0B1E3A" />
    </View>
  );
}
