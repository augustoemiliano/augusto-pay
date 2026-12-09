import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { useCheckout } from '@/lib/checkout';
import { money } from '@/lib/format';
import { saleTitle } from '@/lib/labels';
import { useCardTap } from '@/lib/useCardTap';
import { Button, NATIVE_DRIVER, T, TopBar, useReducedMotion } from '@/ui/components';
import { ContactlessIcon } from '@/ui/icons';
import { radius, space, usePalette } from '@/ui/theme';

const HINT = {
  checking: 'Encoste o cartão na parte de trás do celular',
  ready: 'Encoste o cartão na parte de trás do celular',
  off: 'O NFC está desligado. Ative para ler o cartão.',
  unsupported: 'Toque no símbolo para simular a aproximação',
};

// Short pause so "Processando" is readable even when the API answers instantly.
const MIN_PROCESSING_MS = 1200;

export default function Tap() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { amountCents, method, installments } = useCheckout();
  // Same key for every retry of this charge: a resend after a network error can't charge twice.
  const key = useRef(Crypto.randomUUID());

  const charge = useMutation({
    mutationFn: async () => {
      const [sale] = await Promise.all([
        api.createSale({ amount_cents: amountCents, method, installments }, key.current),
        new Promise((r) => setTimeout(r, MIN_PROCESSING_MS)),
      ]);
      return sale;
    },
    onSuccess: (sale) => {
      qc.setQueryData(['sale', sale.id], sale);
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['receivables'] });
      Haptics.notificationAsync(sale.status === 'approved' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
      router.replace({ pathname: '/sale/result', params: { id: sale.id } });
    },
  });

  const onCard = () => {
    if (charge.isPending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    charge.mutate();
  };
  const nfc = useCardTap(onCard, !charge.isPending && !charge.isError);

  const busy = charge.isPending || charge.isSuccess;

  return (
    <View style={{ flex: 1, backgroundColor: c.hero, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <StatusBar style="light" />
      <TopBar title={saleTitle({ method, installments, amount_cents: amountCents })} tone="hero" onBack={busy ? undefined : () => router.back()} />

      <View style={styles.center}>
        <View style={{ alignItems: 'center', gap: space(1) }}>
          <T v="sm" color={c.onHeroMuted}>
            Total
          </T>
          <T v="display" color={c.onHero} num>
            {money(amountCents)}
          </T>
        </View>

        {busy ? (
          <View style={styles.processing} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={c.onHero} />
            <T v="h2" color={c.onHero}>
              Processando
            </T>
            <T v="sm" color={c.onHeroMuted}>
              Não remova o cartão
            </T>
          </View>
        ) : charge.isError ? (
          <View style={styles.processing}>
            <T v="h2" color={c.onHero} center>
              Não foi possível concluir
            </T>
            <T v="sm" color={c.onHeroMuted} center style={{ maxWidth: 280 }}>
              {(charge.error as Error).message}
            </T>
            <Button label="Tentar de novo" variant="onHero" size="md" onPress={() => charge.mutate()} style={{ marginTop: space(3), paddingHorizontal: space(6) }} />
          </View>
        ) : (
          <>
            {/* Tapping the symbol also charges, so the demo works on phones without NFC. */}
            <Pressable accessibilityRole="button" accessibilityLabel="Simular aproximação do cartão" onPress={onCard}>
              <Waves />
            </Pressable>
            <View style={{ alignItems: 'center', gap: space(2) }}>
              <T v="h1" color={c.onHero}>
                Aproxime o cartão
              </T>
              <T v="sm" color={c.onHeroMuted} center style={{ maxWidth: 280 }}>
                {HINT[nfc.state]}
              </T>
            </View>
            {nfc.state === 'off' ? <Button label="Ativar NFC" variant="onHero" size="md" onPress={nfc.openSettings} style={{ paddingHorizontal: space(6) }} /> : null}
          </>
        )}
      </View>

      <View style={{ padding: space(5) }}>
        <Button label="Cancelar" variant="onHero" disabled={busy} onPress={() => router.back()} />
      </View>
    </View>
  );
}

function Waves() {
  const c = usePalette();
  const reduced = useReducedMotion();
  const rings = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (reduced) return;
    const loops = rings.map((v, i) =>
      Animated.loop(Animated.sequence([Animated.delay(i * 600), Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER })])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduced, rings]);

  return (
    <View style={styles.waves}>
      {rings.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            { borderColor: c.onHero, opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.4, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] },
          ]}
        />
      ))}
      <View style={[styles.core, { backgroundColor: c.onHero }]}>
        <ContactlessIcon size={44} color={c.hero} />
      </View>
    </View>
  );
}

const CORE = 112;

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(8), paddingHorizontal: space(6) },
  processing: { alignItems: 'center', gap: space(3), minHeight: CORE * 2 },
  waves: { width: CORE * 2, height: CORE * 2, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: CORE, height: CORE, borderRadius: radius.full, borderWidth: 1.5 },
  core: { width: CORE, height: CORE, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
