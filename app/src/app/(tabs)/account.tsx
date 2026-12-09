import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { initials, maskCnpj } from '@/lib/format';
import { Button, Card, ConfirmDialog, Divider, Row, Screen, T } from '@/ui/components';
import { LogoutIcon } from '@/ui/icons';
import { radius, space, usePalette } from '@/ui/theme';

const TEST_AMOUNTS: [string, string][] = [
  ['Final ,51', 'Saldo insuficiente'],
  ['Final ,52', 'Cartão bloqueado'],
  ['Final ,53', 'Cartão vencido'],
  ['Outros', 'Aprovada'],
];

export default function Account() {
  const c = usePalette();
  const { merchant, signOut } = useAuth();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);

  const logout = async () => {
    setConfirm(false);
    qc.clear();
    await signOut();
  };

  return (
    <Screen edges="top" contentStyle={{ padding: space(5), gap: space(4) }}>
      <T v="h1" style={{ marginTop: space(4) }}>
        Conta
      </T>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space(4) }}>
        <View style={[styles.avatar, { backgroundColor: c.accentSoft }]}>
          <T v="h2" color={c.accent}>
            {initials(merchant?.store_name ?? '')}
          </T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="bodyStrong" lines={1}>
            {merchant?.store_name}
          </T>
          <T v="sm" color={c.muted} lines={1}>
            {merchant?.email}
          </T>
        </View>
      </Card>

      <Card style={{ paddingVertical: space(2) }}>
        <Row label="CNPJ" value={maskCnpj(merchant?.cnpj ?? '')} />
        <Divider />
        <Row label="Servidor" value={API_URL.replace(/^https?:\/\//, '')} />
      </Card>

      <View style={{ gap: space(2) }}>
        <T v="smStrong" color={c.muted}>
          Valores de teste no cartão
        </T>
        <Card style={{ paddingVertical: space(2) }}>
          {TEST_AMOUNTS.map(([k, v], i) => (
            <View key={k}>
              {i > 0 ? <Divider /> : null}
              <Row label={k} value={v} />
            </View>
          ))}
        </Card>
        <T v="xs" color={c.muted}>
          É uma demonstração: os centavos escolhem o resultado da venda e nenhum valor é cobrado de verdade.
        </T>
      </View>

      <Button label="Sair da conta" variant="danger" icon={<LogoutIcon color={c.bad} />} onPress={() => setConfirm(true)} style={{ marginTop: space(2) }} />

      <ConfirmDialog
        visible={confirm}
        title="Sair da conta?"
        text="Você vai precisar do e-mail e da senha para entrar de novo."
        confirm="Sair"
        danger
        onConfirm={logout}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
