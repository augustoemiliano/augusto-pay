import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Sale } from '@/lib/api';
import { money, time } from '@/lib/format';
import { STATUS, saleTitle } from '@/lib/labels';
import { Badge, T } from './components';
import { CardIcon, PixIcon } from './icons';
import { radius, space, usePalette } from './theme';

export function SaleRow({ sale, first }: { sale: Sale; first?: boolean }) {
  const c = usePalette();
  const st = STATUS[sale.status];
  const faded = sale.status !== 'approved' && sale.status !== 'pending';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${saleTitle(sale)}, ${money(sale.amount_cents)}, ${st.label}`}
      onPress={() => router.push(`/sales/${sale.id}`)}
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: 1, borderColor: c.line }, pressed && { backgroundColor: c.soft }]}>
      <View style={[styles.icon, { backgroundColor: c.soft }]}>{sale.method === 'pix' ? <PixIcon size={20} color={c.ink} /> : <CardIcon size={20} color={c.ink} />}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="smStrong" lines={1}>
          {saleTitle(sale)}
        </T>
        <T v="xs" color={c.muted} num>
          {time(sale.created_at)} · NSU {sale.nsu}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: space(1) }}>
        <T v="smStrong" num color={faded ? c.muted : c.ink} style={faded && { textDecorationLine: sale.status === 'refunded' ? 'line-through' : 'none' }}>
          {money(sale.amount_cents)}
        </T>
        <Badge label={st.label} tone={st.tone} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingHorizontal: space(4), paddingVertical: space(3.5) },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
