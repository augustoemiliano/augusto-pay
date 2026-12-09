import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/format';
import { declineText } from '@/lib/labels';
import { shareReceipt } from '@/lib/receipt';
import { Button, Card, ConfirmDialog, Screen, Skeleton, StateView, T, TopBar } from '@/ui/components';
import { ShareIcon } from '@/ui/icons';
import { ReceiptCard } from '@/ui/ReceiptCard';
import { space, usePalette } from '@/ui/theme';

const REFUND_WINDOW_DAYS = 90;

export default function SaleDetail() {
  const c = usePalette();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { merchant } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const q = useQuery({ queryKey: ['sale', id], queryFn: () => api.sale(id) });

  const refund = useMutation({
    mutationFn: () => api.refund(id),
    onSuccess: (s) => {
      qc.setQueryData(['sale', id], s);
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['receivables'] });
      setConfirm(false);
    },
  });

  const sale = q.data;
  const ageDays = sale ? (Date.now() - new Date(sale.created_at).getTime()) / 86_400_000 : 0;
  const canRefund = sale?.status === 'approved' && ageDays <= REFUND_WINDOW_DAYS;

  return (
    <Screen scroll={false}>
      <TopBar title="Detalhe da venda" onBack={() => router.back()} />
      {q.isPending ? (
        <View style={{ padding: space(5) }}>
          <Skeleton h={360} r={16} />
        </View>
      ) : q.isError ? (
        <StateView tone="bad" title="Não deu para abrir a venda" text={(q.error as Error).message} action="Tentar de novo" onAction={() => q.refetch()} />
      ) : (
        <>
          <Screen edges="none" contentStyle={{ padding: space(5), paddingTop: space(2), gap: space(4) }}>
            <ReceiptCard sale={q.data} store={merchant?.store_name ?? ''} />
            {q.data.status === 'declined' ? (
              <Card style={{ backgroundColor: c.badSoft, borderColor: c.badSoft, gap: space(1) }}>
                <T v="smStrong" color={c.bad}>
                  {declineText(q.data.decline_reason).title}
                </T>
                <T v="sm" color={c.bad}>
                  Nada foi cobrado do cliente.
                </T>
              </Card>
            ) : null}
            {q.data.status === 'refunded' ? (
              <T v="sm" color={c.muted} center>
                O valor foi devolvido ao cliente e os recebíveis desta venda foram cancelados.
              </T>
            ) : null}
            {refund.isError ? (
              <T v="sm" color={c.bad} center>
                {(refund.error as Error).message}
              </T>
            ) : null}
          </Screen>

          <View style={{ padding: space(5), gap: space(3) }}>
            {q.data.status !== 'declined' && q.data.status !== 'expired' && q.data.status !== 'pending' ? (
              <Button
                label="Compartilhar comprovante"
                variant="secondary"
                icon={<ShareIcon color={c.ink} />}
                onPress={() => merchant && shareReceipt(q.data, merchant).catch(() => {})}
              />
            ) : null}
            {canRefund ? <Button label="Estornar venda" variant="danger" onPress={() => setConfirm(true)} /> : null}
          </View>

          <ConfirmDialog
            visible={confirm}
            title="Estornar venda?"
            text={`${money(q.data.amount_cents)} voltam para o cliente e os recebíveis desta venda são cancelados. Não dá para desfazer.`}
            confirm="Estornar"
            danger
            loading={refund.isPending}
            onConfirm={() => refund.mutate()}
            onCancel={() => setConfirm(false)}
          />
        </>
      )}
    </Screen>
  );
}
