import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, type Method } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCheckout } from '@/lib/checkout';
import { initials, money, today } from '@/lib/format';
import { METHOD_LABEL } from '@/lib/labels';
import { BarChart } from '@/ui/BarChart';
import { Button, Card, FadeIn, Screen, Skeleton, StateView, T, Wordmark } from '@/ui/components';
import { ListIcon, PixIcon, PlusIcon } from '@/ui/icons';
import { SaleRow } from '@/ui/SaleRow';
import { radius, space, usePalette } from '@/ui/theme';

function greeting() {
  const h = (new Date().getUTCHours() + 21) % 24; // Brasilia
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export default function Home() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { merchant } = useAuth();
  const checkout = useCheckout();

  const todayQ = useQuery({ queryKey: ['dashboard', 'today'], queryFn: () => api.dashboard(today(), today()) });
  const weekQ = useQuery({ queryKey: ['dashboard', 'week'], queryFn: () => api.dashboard(today(-6), today()) });
  const recentQ = useQuery({ queryKey: ['sales', 'recent'], queryFn: () => api.sales({ limit: 5 }) });

  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([todayQ.refetch(), weekQ.refetch(), recentQ.refetch()]);
    setRefreshing(false);
  }, [todayQ, weekQ, recentQ]);

  const start = (method?: Method) => {
    checkout.reset();
    if (method) checkout.setMethod(method);
    router.push('/sale');
  };

  const d = todayQ.data;
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = today(i - 6);
    return { date, total_cents: weekQ.data?.by_day.find((x) => x.date === date)?.total_cents ?? 0 };
  });

  return (
    <Screen edges="none" refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.onHero} />}>
      <StatusBar style="light" />
      <View style={[styles.hero, { backgroundColor: c.hero, paddingTop: insets.top + space(4) }]}>
        <View style={styles.heroTop}>
          <Wordmark inverse />
          <Pressable accessibilityRole="button" accessibilityLabel="Conta" onPress={() => router.push('/account')} style={[styles.avatar, { borderColor: c.heroLine }]}>
            <T v="smStrong" color={c.onHero}>
              {initials(merchant?.store_name ?? '')}
            </T>
          </Pressable>
        </View>

        <View style={{ marginTop: space(7), gap: space(1) }}>
          <T v="sm" color={c.onHeroMuted}>
            {greeting()}, {merchant?.store_name}
          </T>
          <T v="sm" color={c.onHeroMuted} style={{ marginTop: space(4) }}>
            Vendido hoje
          </T>
          {d ? (
            <T v="display" color={c.onHero} num>
              {money(d.approved_total_cents)}
            </T>
          ) : todayQ.isError ? (
            <T v="h2" color={c.onHero}>
              --
            </T>
          ) : (
            <Skeleton h={46} w={200} style={{ opacity: 0.2 }} />
          )}
        </View>

        <View style={[styles.kpis, { borderColor: c.heroLine }]}>
          <Kpi label="Vendas" value={d ? String(d.approved_count) : '--'} />
          <View style={[styles.kpiSep, { backgroundColor: c.heroLine }]} />
          <Kpi label="Ticket médio" value={d ? money(d.average_ticket_cents) : '--'} />
          <View style={[styles.kpiSep, { backgroundColor: c.heroLine }]} />
          <Kpi label="Recusadas" value={d ? String(d.declined_count) : '--'} />
        </View>
      </View>

      <View style={styles.body}>
        <FadeIn style={styles.actions}>
          {/* Accent instead of primary: the navy button would blend into the hero it overlaps */}
          <Button label="Nova venda" variant="accent" icon={<PlusIcon size={20} color={c.onAccent} />} onPress={() => start()} style={{ flex: 1.4 }} />
          <Button label="Pix" variant="secondary" icon={<PixIcon size={20} color={c.ink} />} onPress={() => start('pix')} style={{ flex: 1 }} />
        </FadeIn>

        {todayQ.isError && weekQ.isError ? (
          <Card>
            <StateView tone="bad" title="Não deu para carregar o resumo" text={(todayQ.error as Error).message} action="Tentar de novo" onAction={refresh} />
          </Card>
        ) : (
          <>
            <FadeIn delay={60}>
              <Card style={{ gap: space(4) }}>
                <View style={styles.cardHead}>
                  <T v="bodyStrong">Últimos 7 dias</T>
                  <T v="smStrong" num color={c.muted}>
                    {weekQ.data ? money(weekQ.data.approved_total_cents) : ''}
                  </T>
                </View>
                {weekQ.data ? <BarChart days={week} /> : <Skeleton h={150} />}
              </Card>
            </FadeIn>

            <FadeIn delay={120}>
              <Card style={{ gap: space(4) }}>
                <T v="bodyStrong">Hoje por forma de pagamento</T>
                {d ? <MethodSplit data={d.by_method} total={d.approved_total_cents} /> : <Skeleton h={60} />}
              </Card>
            </FadeIn>
          </>
        )}

        <FadeIn delay={180}>
          <Card padded={false}>
            <View style={[styles.cardHead, { padding: space(5), paddingBottom: space(2) }]}>
              <T v="bodyStrong">Últimas vendas</T>
              <Button label="Ver todas" variant="ghost" size="md" onPress={() => router.push('/sales')} style={{ height: 32, paddingHorizontal: 0 }} />
            </View>
            {recentQ.isPending ? (
              <View style={{ padding: space(5), gap: space(4) }}>
                <Skeleton h={40} />
                <Skeleton h={40} />
              </View>
            ) : recentQ.isError ? (
              <StateView tone="bad" title="Não deu para carregar as vendas" action="Tentar de novo" onAction={() => recentQ.refetch()} />
            ) : recentQ.data.items.length === 0 ? (
              <StateView title="Nenhuma venda ainda" text="Toque em Nova venda para fazer a primeira cobrança." icon={<ListIcon color={c.muted} />} />
            ) : (
              recentQ.data.items.map((s, i) => <SaleRow key={s.id} sale={s} first={i === 0} />)
            )}
          </Card>
        </FadeIn>
      </View>
    </Screen>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  const c = usePalette();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T v="xs" color={c.onHeroMuted}>
        {label}
      </T>
      <T v="bodyStrong" color={c.onHero} num lines={1}>
        {value}
      </T>
    </View>
  );
}

function MethodSplit({ data, total }: { data: { method: Method; total_cents: number }[]; total: number }) {
  const c = usePalette();
  const order: Method[] = ['credit', 'debit', 'pix'];
  const colors: Record<Method, string> = { credit: c.chart[0], debit: c.chart[1], pix: c.chart[2] };
  const value = (m: Method) => data.find((x) => x.method === m)?.total_cents ?? 0;
  return (
    <View style={{ gap: space(4) }}>
      <View style={[styles.split, { backgroundColor: c.soft }]}>
        {total > 0 ? order.map((m) => <View key={m} style={{ flex: value(m), backgroundColor: colors[m] }} />) : null}
      </View>
      <View style={{ gap: space(2.5) }}>
        {order.map((m) => (
          <View key={m} style={styles.legend}>
            <View style={[styles.dot, { backgroundColor: colors[m] }]} />
            <T v="sm" color={c.muted} style={{ flex: 1 }}>
              {METHOD_LABEL[m]}
            </T>
            <T v="smStrong" num>
              {money(value(m))}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: space(5), paddingBottom: space(14) },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatar: { width: 40, height: 40, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  kpis: { flexDirection: 'row', marginTop: space(6), paddingTop: space(4), borderTopWidth: 1, gap: space(4) },
  kpiSep: { width: 1 },
  body: { paddingHorizontal: space(4), marginTop: -space(7), gap: space(4), paddingBottom: space(6) },
  actions: { flexDirection: 'row', gap: space(3) },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  split: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', gap: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space(2.5) },
  dot: { width: 10, height: 10, borderRadius: 3 },
});
