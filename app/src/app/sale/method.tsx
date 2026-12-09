import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { api, type Method } from '@/lib/api';
import { allowedInstallments, useCheckout } from '@/lib/checkout';
import { installmentValue, money } from '@/lib/format';
import { Button, Screen, Sheet, T, TopBar } from '@/ui/components';
import { CardIcon, CheckIcon, ChevronDownIcon, PixIcon } from '@/ui/icons';
import { radius, space, usePalette } from '@/ui/theme';

const OPTIONS: { method: Method; title: string; text: string }[] = [
  { method: 'credit', title: 'Crédito', text: 'À vista ou parcelado em até 12x' },
  { method: 'debit', title: 'Débito', text: 'Cai na conta no dia seguinte' },
  { method: 'pix', title: 'Pix', text: 'O cliente lê o QR Code no app do banco' },
];

export default function MethodScreen() {
  const c = usePalette();
  const qc = useQueryClient();
  const { amountCents, method, installments, setMethod, setInstallments } = useCheckout();
  const [sheet, setSheet] = useState(false);
  // One key per Pix charge on this screen, so a double tap returns the same sale.
  const pixKey = useRef(Crypto.randomUUID());

  const pix = useMutation({
    mutationFn: () => api.createSale({ amount_cents: amountCents, method: 'pix', installments: 1 }, pixKey.current),
    onSuccess: (sale) => {
      qc.setQueryData(['sale', sale.id], sale);
      router.push({ pathname: '/sale/pix', params: { id: sale.id } });
      pixKey.current = Crypto.randomUUID();
    },
  });

  const charge = () => (method === 'pix' ? pix.mutate() : router.push('/sale/tap'));
  const options = allowedInstallments(amountCents);

  return (
    <Screen scroll={false}>
      <TopBar title="Forma de pagamento" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3) }}>
        <View style={{ marginBottom: space(3), gap: space(1) }}>
          <T v="sm" color={c.muted}>
            Valor a cobrar
          </T>
          <T v="h1" num>
            {money(amountCents)}
          </T>
        </View>

        {OPTIONS.map((o) => {
          const active = method === o.method;
          return (
            <Pressable
              key={o.method}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => setMethod(o.method)}
              style={[styles.option, { backgroundColor: c.surface, borderColor: active ? c.accent : c.line }, active && { borderWidth: 1.5 }]}>
              <View style={[styles.optionIcon, { backgroundColor: active ? c.accentSoft : c.soft }]}>
                {o.method === 'pix' ? <PixIcon color={active ? c.accent : c.ink} /> : <CardIcon color={active ? c.accent : c.ink} />}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong">{o.title}</T>
                <T v="sm" color={c.muted}>
                  {o.text}
                </T>
              </View>
              <View style={[styles.radio, { borderColor: active ? c.accent : c.line, backgroundColor: active ? c.accent : 'transparent' }]}>
                {active ? <CheckIcon size={14} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}

        {method === 'credit' ? (
          <View style={{ gap: space(2), marginTop: space(3) }}>
            <T v="smStrong">Parcelas</T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Escolher parcelas"
              onPress={() => setSheet(true)}
              style={[styles.select, { backgroundColor: c.surface, borderColor: c.line }]}>
              <T v="body" num>
                {installments === 1 ? 'À vista' : `${installments}x de ${money(installmentValue(amountCents, installments))}`}
              </T>
              <ChevronDownIcon color={c.muted} />
            </Pressable>
            {options.length < 12 ? (
              <T v="xs" color={c.muted}>
                Cada parcela precisa ser de pelo menos R$ 5,00.
              </T>
            ) : null}
          </View>
        ) : null}

        {pix.isError ? (
          <T v="sm" color={c.bad}>
            {(pix.error as Error).message}
          </T>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderColor: c.line, backgroundColor: c.surface }]}>
        <Button label={`Cobrar ${money(amountCents)}`} onPress={charge} loading={pix.isPending} />
      </View>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Parcelas">
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingHorizontal: space(3) }}>
          {options.map((n) => {
            const active = n === installments;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => {
                  setInstallments(n);
                  setSheet(false);
                }}
                style={({ pressed }) => [styles.sheetRow, (active || pressed) && { backgroundColor: c.soft }]}>
                <T v={active ? 'bodyStrong' : 'body'} num style={{ flex: 1 }}>
                  {n === 1 ? 'À vista' : `${n}x de ${money(installmentValue(amountCents, n))}`}
                </T>
                <T v="xs" color={c.muted}>
                  {n === 1 ? money(amountCents) : 'sem juros'}
                </T>
                {active ? <CheckIcon size={18} color={c.accent} /> : <View style={{ width: 18 }} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: space(3.5), padding: space(4), borderRadius: radius.lg, borderWidth: 1 },
  optionIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  select: { height: 52, borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space(4) },
  footer: { padding: space(5), paddingTop: space(4), borderTopWidth: 1 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), height: 52, paddingHorizontal: space(3), borderRadius: radius.md },
});
