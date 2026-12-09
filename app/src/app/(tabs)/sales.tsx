import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, type Method, type SaleStatus } from '@/lib/api';
import { Card, Chip, Skeleton, StateView, T } from '@/ui/components';
import { ListIcon } from '@/ui/icons';
import { SaleRow } from '@/ui/SaleRow';
import { radius, space, usePalette } from '@/ui/theme';

const METHODS: [Method | undefined, string][] = [[undefined, 'Todas'], ['credit', 'Crédito'], ['debit', 'Débito'], ['pix', 'Pix']];
const STATUSES: [SaleStatus | undefined, string][] = [[undefined, 'Qualquer status'], ['approved', 'Aprovadas'], ['declined', 'Recusadas'], ['refunded', 'Estornadas']];

export default function Sales() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState<Method | undefined>();
  const [status, setStatus] = useState<SaleStatus | undefined>();

  const q = useInfiniteQuery({
    queryKey: ['sales', 'list', method ?? 'all', status ?? 'all'],
    queryFn: ({ pageParam }) => api.sales({ method, status, cursor: pageParam, limit: 20 }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: space(5), paddingTop: space(4), gap: space(4) }}>
        <T v="h1">Vendas</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsContent}>
          {METHODS.map(([m, label]) => (
            <Chip key={label} label={label} active={method === m} onPress={() => setMethod(m)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsContent}>
          {STATUSES.map(([s, label]) => (
            <Chip key={label} label={label} active={status === s} onPress={() => setStatus(s)} />
          ))}
        </ScrollView>
      </View>

      {q.isPending ? (
        <Card style={{ margin: space(4), gap: space(5) }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={40} />
          ))}
        </Card>
      ) : q.isError ? (
        <StateView tone="bad" title="Não deu para carregar as vendas" text={(q.error as Error).message} action="Tentar de novo" onAction={() => q.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ padding: space(4), paddingBottom: space(8) }}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => { q.refetch(); }} />}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          onEndReachedThreshold={0.4}
          renderItem={({ item, index }) => (
            <View
              style={{
                backgroundColor: c.surface,
                borderColor: c.line,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderTopWidth: index === 0 ? 1 : 0,
                borderBottomWidth: index === items.length - 1 ? 1 : 0,
                borderTopLeftRadius: index === 0 ? radius.lg : 0,
                borderTopRightRadius: index === 0 ? radius.lg : 0,
                borderBottomLeftRadius: index === items.length - 1 ? radius.lg : 0,
                borderBottomRightRadius: index === items.length - 1 ? radius.lg : 0,
                overflow: 'hidden',
              }}>
              <SaleRow sale={item} first={index === 0} />
            </View>
          )}
          ListEmptyComponent={
            <StateView
              title={method || status ? 'Nenhuma venda com esses filtros' : 'Nenhuma venda ainda'}
              text={method || status ? 'Tente outro filtro.' : 'As vendas aparecem aqui assim que forem feitas.'}
              icon={<ListIcon color={c.muted} />}
            />
          }
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={{ marginTop: space(4) }} color={c.muted} /> : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginHorizontal: -space(5) },
  chipsContent: { gap: space(2), paddingHorizontal: space(5) },
});
