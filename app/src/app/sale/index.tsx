import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { MAX_CENTS, useCheckout } from '@/lib/checkout';
import { money } from '@/lib/format';
import { Button, Screen, T, TopBar } from '@/ui/components';
import { BackspaceIcon } from '@/ui/icons';
import { radius, space, usePalette } from '@/ui/theme';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'] as const;

export default function Amount() {
  const c = usePalette();
  const { amountCents, setAmount } = useCheckout();

  // Digits push in from the right, like a card terminal: 1, 2, 5 -> R$ 1,25.
  const press = (k: (typeof KEYS)[number]) => {
    Haptics.selectionAsync().catch(() => {});
    if (k === 'del') return setAmount(Math.floor(amountCents / 10));
    const next = Number(String(amountCents) + k);
    if (next <= MAX_CENTS) setAmount(next);
  };

  return (
    <Screen scroll={false}>
      <TopBar title="Nova venda" onBack={() => router.back()} close />
      <View style={styles.display}>
        <T v="sm" color={c.muted}>
          Valor da venda
        </T>
        <T v="display" num color={amountCents ? c.ink : c.faint} style={{ fontSize: 48, lineHeight: 56 }} lines={1}>
          {money(amountCents)}
        </T>
        <T v="xs" color={c.faint}>
          Segure o apagar para limpar
        </T>
      </View>

      <View style={styles.pad}>
        {KEYS.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Apagar' : k}
            onPress={() => press(k)}
            onLongPress={k === 'del' ? () => setAmount(0) : undefined}
            style={({ pressed }) => [styles.key, pressed && { backgroundColor: c.soft }]}>
            {k === 'del' ? (
              <BackspaceIcon color={c.ink} />
            ) : (
              <T v="h1" style={{ fontSize: 28 }}>
                {k}
              </T>
            )}
          </Pressable>
        ))}
      </View>

      <View style={{ padding: space(5), paddingTop: space(2) }}>
        <Button label="Continuar" disabled={amountCents === 0} onPress={() => router.push('/sale/method')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  display: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(2), paddingHorizontal: space(6) },
  pad: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space(4), maxWidth: 480, width: '100%', alignSelf: 'center' },
  key: { width: '33.333%', height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg },
});
