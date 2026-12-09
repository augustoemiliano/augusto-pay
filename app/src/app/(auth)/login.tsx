import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AuthShell } from '@/ui/AuthShell';
import { Button, Field, T } from '@/ui/components';
import { space, usePalette } from '@/ui/theme';

export default function Login() {
  const c = usePalette();
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Preencha e-mail e senha.');
    setLoading(true);
    setError(null);
    try {
      await signIn(await api.login({ email: email.trim(), password }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Entrar"
      subtitle="Acesse sua loja para vender e acompanhar seus recebimentos."
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) }}>
          <T v="sm" color={c.muted}>
            Ainda não tem conta?
          </T>
          <Button label="Criar conta" variant="ghost" size="md" onPress={() => router.push('/signup')} style={{ paddingHorizontal: space(2) }} />
        </View>
      }>
      {notice ? (
        <View style={{ backgroundColor: c.warnSoft, borderRadius: 10, padding: space(3) }}>
          <T v="sm" color={c.warn}>
            {notice}
          </T>
        </View>
      ) : null}
      <Field label="E-mail" value={email} onChangeText={setEmail} placeholder="voce@sualoja.com.br" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <Field label="Senha" value={password} onChangeText={setPassword} secret autoComplete="current-password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" />
      {error ? (
        <T v="sm" color={c.bad} style={{ marginTop: -space(2) }}>
          {error}
        </T>
      ) : null}
      <Button label="Entrar" onPress={submit} loading={loading} />
    </AuthShell>
  );
}
