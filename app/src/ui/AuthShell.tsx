import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { Card, FadeIn, T, Wordmark } from './components';
import { radius, space, usePalette } from './theme';

/** Navy band with the brand on top, form in a card that overlaps it. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + space(6) }}>
        <View style={[styles.band, { backgroundColor: c.hero, paddingTop: insets.top + space(6) }]}>
          <View style={styles.column}>
            <Wordmark inverse />
            <View style={{ marginTop: space(8), gap: space(2) }}>
              <T v="h1" color={c.onHero}>
                {title}
              </T>
              <T v="sm" color={c.onHeroMuted}>
                {subtitle}
              </T>
            </View>
          </View>
        </View>
        <FadeIn style={styles.cardWrap}>
          <Card style={{ padding: space(6), gap: space(5), borderRadius: radius.xl }}>{children}</Card>
        </FadeIn>
        <View style={{ marginTop: space(6), alignItems: 'center' }}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  band: { paddingHorizontal: space(4), paddingBottom: space(16) },
  // Header text lines up with the card edge on any width
  column: { width: '100%', maxWidth: 480 - space(8), alignSelf: 'center' },
  cardWrap: { marginTop: -space(10), width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: space(4) },
});
