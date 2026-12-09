import { View } from 'react-native';

import type { Sale } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { STATUS, saleTitle } from '@/lib/labels';
import { Badge, Card, Divider, Row, T, Wordmark } from './components';
import { space, usePalette } from './theme';

export function ReceiptCard({ sale, store }: { sale: Sale; store: string }) {
  const c = usePalette();
  const st = STATUS[sale.status];
  return (
    <Card style={{ padding: space(5) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Wordmark />
        <Badge label={st.label} tone={st.tone} />
      </View>
      <View style={{ alignItems: 'center', paddingVertical: space(5), gap: space(1) }}>
        <T v="sm" color={c.muted}>
          Valor
        </T>
        <T v="display" num style={{ fontSize: 34, lineHeight: 40 }}>
          {money(sale.amount_cents)}
        </T>
      </View>
      <Divider dashed />
      <View style={{ paddingTop: space(2) }}>
        <Row label="Loja" value={store} />
        <Row label="Forma" value={saleTitle(sale)} />
        <Row label="Data" value={dateTime(sale.created_at)} />
        <Row label="NSU" value={sale.nsu} />
        {sale.auth_code ? <Row label="Autorização" value={sale.auth_code} /> : null}
        {sale.refunded_at ? <Row label="Estornada em" value={dateTime(sale.refunded_at)} /> : null}
      </View>
    </Card>
  );
}
