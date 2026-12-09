import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCheckout } from '@/lib/checkout';
import { money } from '@/lib/format';
import { declineText, saleTitle } from '@/lib/labels';
import { shareReceipt } from '@/lib/receipt';
import { Button, FadeIn, NATIVE_DRIVER, Screen, StateView, T, TopBar, useReducedMotion } from '@/ui/components';
import { AlertIcon, CheckIcon, ShareIcon } from '@/ui/icons';
import { ReceiptCard } from '@/ui/ReceiptCard';
import { radius, space, usePalette } from '@/ui/theme';

export default function Result() {
  const c = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { merchant } = useAuth();
  const checkout = useCheckout();
  const q = useQuery({ queryKey: ['sale', id], queryFn: () => api.sale(id) });

  const close = () => router.dismissTo('/');
  const again = () => {
    checkout.reset();
    router.dismissTo('/sale');
  };

  if (!q.data) {
    return (
      <Screen scroll={false}>
        <TopBar onBack={close} close />
        {q.isError ? <StateView tone="bad" title="Não deu para abrir a venda" text={(q.error as Error).message} action="Tentar de novo" onAction={() => q.refetch()} /> : null}
      </Screen>
    );
  }

  const sale = q.data;
  const ok = sale.status === 'approved';
  const decline = declineText(sale.decline_reason);

  return (
    <Screen scroll={false}>
      <TopBar onBack={close} close />
      <Animated.ScrollView contentContainerStyle={{ padding: space(5), paddingTop: space(2), gap: space(6) }}>
        <View style={styles.hero} accessibilityLiveRegion="polite">
          <Pop color={ok ? c.ok : c.bad}>{ok ? <CheckIcon size={36} color={c.surface} /> : <AlertIcon size={36} color={c.surface} />}</Pop>
          <T v="h1" center>
            {ok ? 'Pagamento aprovado' : decline.title}
          </T>
          <T v="sm" color={c.muted} center style={{ maxWidth: 300 }}>
            {saleTitle(sale)} · {money(sale.amount_cents)}
          </T>
          {ok ? null : (
            <T v="body" center style={{ maxWidth: 300, marginTop: space(2) }}>
              {decline.hint}
            </T>
          )}
        </View>
        {ok && merchant ? (
          <FadeIn delay={150}>
            <ReceiptCard sale={sale} store={merchant.store_name} />
          </FadeIn>
        ) : null}
      </Animated.ScrollView>

      <View style={{ padding: space(5), gap: space(3) }}>
        {ok ? (
          <>
            <Button label="Nova venda" onPress={again} />
            <View style={{ flexDirection: 'row', gap: space(3) }}>
              <Button
                label="Comprovante"
                variant="secondary"
                icon={<ShareIcon color={c.ink} />}
                onPress={() => merchant && shareReceipt(sale, merchant).catch(() => {})}
                style={{ flex: 1 }}
              />
              <Button label="Concluir" variant="secondary" onPress={close} style={{ flex: 1 }} />
            </View>
          </>
        ) : (
          <>
            <Button label="Tentar outra forma" onPress={() => router.dismissTo('/sale/method')} />
            <Button label="Cancelar venda" variant="secondary" onPress={close} />
          </>
        )}
      </View>
    </Screen>
  );
}

function Pop({ color, children }: { color: string; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const s = useRef(new Animated.Value(reduced ? 1 : 0.6)).current;
  useEffect(() => {
    Animated.spring(s, { toValue: 1, friction: 5, tension: 140, useNativeDriver: NATIVE_DRIVER }).start();
  }, [s]);
  return <Animated.View style={[styles.badge, { backgroundColor: color, transform: [{ scale: s }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space(2), paddingTop: space(4) },
  badge: { width: 76, height: 76, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', marginBottom: space(3) },
});
