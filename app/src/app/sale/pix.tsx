import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api, type Sale } from '@/lib/api';
import { money } from '@/lib/format';
import { Badge, Button, Card, Screen, StateView, T, TopBar } from '@/ui/components';
import { CheckIcon, CopyIcon } from '@/ui/icons';
import { space, usePalette } from '@/ui/theme';

const POLL_MS = 3000;

export default function Pix() {
  const c = usePalette();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Poll while the charge waits, like an app waiting for the bank's confirmation.
  const q = useQuery({
    queryKey: ['sale', id],
    queryFn: () => api.sale(id),
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? POLL_MS : false),
  });

  const pay = useMutation({ mutationFn: () => api.simulatePix(id), onSuccess: (s) => qc.setQueryData(['sale', id], s) });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const sale = q.data;
  useEffect(() => {
    if (sale?.status === 'approved') {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['sales'] });
      qc.invalidateQueries({ queryKey: ['receivables'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace({ pathname: '/sale/result', params: { id } });
    }
  }, [sale?.status, id, qc]);

  if (!sale?.pix) {
    return (
      <Screen scroll={false}>
        <TopBar title="Cobrar com Pix" onBack={() => router.back()} />
        {q.isError ? <StateView tone="bad" title="Não deu para abrir a cobrança" text={(q.error as Error).message} action="Tentar de novo" onAction={() => q.refetch()} /> : null}
      </Screen>
    );
  }

  const left = Math.max(0, Math.floor((new Date(sale.pix.expires_at).getTime() - now) / 1000));
  const expired = sale.status === 'expired' || left === 0;

  const copy = async () => {
    await Clipboard.setStringAsync(sale.pix!.br_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Screen scroll={false}>
      <TopBar title="Cobrar com Pix" onBack={() => router.dismissTo('/')} close />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={{ alignItems: 'center', gap: space(1) }}>
          <T v="sm" color={c.muted}>
            Valor
          </T>
          <T v="h1" num style={{ fontSize: 34, lineHeight: 40 }}>
            {money(sale.amount_cents)}
          </T>
        </View>

        <Card style={[styles.qr, expired && { opacity: 0.35 }]}>
          {/* The QR stays black on white in dark mode too: bank apps read it best that way. */}
          <QRCode value={sale.pix.br_code} size={210} color="#0B1E3A" backgroundColor="#FFFFFF" />
        </Card>

        {expired ? (
          <ExpiredNote sale={sale} />
        ) : (
          <View style={{ alignItems: 'center', gap: space(3) }}>
            <Badge label="Aguardando pagamento" tone="warn" style={{ alignSelf: 'center' }} />
            <T v="sm" color={c.muted} center num style={{ maxWidth: 300 }}>
              Peça para o cliente ler o QR Code no app do banco. Expira em {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}.
            </T>
          </View>
        )}
      </ScrollView>

      {!expired ? (
        <View style={{ padding: space(5), gap: space(3) }}>
          <Button
            label={copied ? 'Código copiado' : 'Copiar código Pix'}
            variant="secondary"
            icon={copied ? <CheckIcon size={20} color={c.ok} /> : <CopyIcon color={c.ink} />}
            onPress={copy}
          />
          <Button label="Simular pagamento (demo)" onPress={() => pay.mutate()} loading={pay.isPending} />
          {pay.isError ? (
            <T v="sm" color={c.bad} center>
              {(pay.error as Error).message}
            </T>
          ) : null}
        </View>
      ) : (
        <View style={{ padding: space(5) }}>
          <Button label="Gerar nova cobrança" onPress={() => router.dismissTo('/sale/method')} />
        </View>
      )}
    </Screen>
  );
}

function ExpiredNote({ sale }: { sale: Sale }) {
  const c = usePalette();
  return (
    <View style={{ alignItems: 'center', gap: space(2) }}>
      <Badge label="Expirada" tone="neutral" style={{ alignSelf: 'center' }} />
      <T v="sm" color={c.muted} center style={{ maxWidth: 300 }}>
        Este QR Code de {money(sale.amount_cents)} não vale mais. Gere uma nova cobrança.
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space(6), padding: space(5) },
  qr: { padding: space(5), backgroundColor: '#FFFFFF', borderColor: '#E4E7EC' },
});
