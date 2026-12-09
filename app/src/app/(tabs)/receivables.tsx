import { useQuery } from '@tanstack/react-query';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { dayLabel, money, today } from '@/lib/format';
import { Card, FadeIn, Screen, Skeleton, StateView, T } from '@/ui/components';
import { CalendarIcon } from '@/ui/icons';
import { space, usePalette } from '@/ui/theme';

const DAYS_AHEAD = 60;

export default function ReceivablesTab() {
  const c = usePalette();
  const q = useQuery({ queryKey: ['receivables'], queryFn: () => api.receivables(today(), today(DAYS_AHEAD)) });

  return (
    <Screen edges="top" refresh={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />} contentStyle={{ padding: space(5), gap: space(4) }}>
      <View style={{ gap: space(1), marginTop: space(4) }}>
        <T v="h1">Recebíveis</T>
        <T v="sm" color={c.muted}>
          Pix cai no mesmo dia, débito no dia seguinte e crédito a cada 30 dias por parcela.
        </T>
      </View>

      <Card style={{ gap: space(1), backgroundColor: c.hero, borderColor: c.hero }}>
        <T v="sm" color={c.onHeroMuted}>
          A receber nos próximos {DAYS_AHEAD} dias
        </T>
        {q.data ? (
          <T v="display" color={c.onHero} num style={{ fontSize: 34, lineHeight: 40 }}>
            {money(q.data.total_cents)}
          </T>
        ) : (
          <Skeleton h={40} w={180} style={{ opacity: 0.2 }} />
        )}
      </Card>

      {q.isPending ? (
        <Card style={{ gap: space(5) }}>
          <Skeleton h={22} />
          <Skeleton h={22} />
          <Skeleton h={22} />
        </Card>
      ) : q.isError ? (
        <StateView tone="bad" title="Não deu para carregar os recebíveis" text={(q.error as Error).message} action="Tentar de novo" onAction={() => q.refetch()} />
      ) : q.data.days.length === 0 ? (
        <StateView title="Nada a receber por enquanto" text="Quando você vender, os valores aparecem aqui na data em que caem na conta." icon={<CalendarIcon color={c.muted} />} />
      ) : (
        <FadeIn>
          <Card padded={false}>
            {q.data.days.map((d, i) => (
              <View key={d.date} style={[styles.row, i > 0 && { borderTopWidth: 1, borderColor: c.line }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="smStrong">{dayLabel(d.date)}</T>
                  <T v="xs" color={c.muted}>
                    {d.count} {d.count === 1 ? 'lançamento' : 'lançamentos'}
                  </T>
                </View>
                <T v="bodyStrong" num>
                  {money(d.total_cents)}
                </T>
              </View>
            ))}
          </Card>
        </FadeIn>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(5), paddingVertical: space(4) },
});
