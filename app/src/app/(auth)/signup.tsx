import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isCnpj, maskCnpj } from '@/lib/format';
import { AuthShell } from '@/ui/AuthShell';
import { Button, Field, T } from '@/ui/components';
import { CheckIcon } from '@/ui/icons';
import { space, usePalette } from '@/ui/theme';

type Errors = Partial<Record<'store' | 'cnpj' | 'email' | 'password' | 'form', string>>;

export default function Signup() {
  const c = usePalette();
  const { signIn } = useAuth();
  const [store, setStore] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  const rules = [
    { ok: password.length >= 8, label: 'Pelo menos 8 caracteres' },
    { ok: /[A-Za-zÀ-ÿ]/.test(password) && /\d/.test(password), label: 'Letras e números' },
  ];

  const submit = async () => {
    const next: Errors = {};
    if (store.trim().length < 2) next.store = 'Informe o nome da loja.';
    if (!isCnpj(cnpj)) next.cnpj = 'CNPJ inválido.';
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'E-mail inválido.';
    if (!rules.every((r) => r.ok)) next.password = 'A senha não atende às regras.';
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await signIn(await api.signup({ store_name: store.trim(), cnpj, email: email.trim(), password }));
    } catch (e) {
      // Field-specific codes from the API go next to the field; anything else on top of the button.
      const msg = e instanceof ApiError ? e.message : 'Não foi possível criar a conta.';
      const code = e instanceof ApiError ? e.code : '';
      setErrors(
        code === 'invalid_cnpj' ? { cnpj: msg } : code === 'invalid_email' ? { email: msg } : code === 'weak_password' ? { password: msg } : { form: msg },
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Criar conta"
      subtitle="O nome da loja aparece no topo do app e nos comprovantes."
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) }}>
          <T v="sm" color={c.muted}>
            Já tem conta?
          </T>
          <Button label="Entrar" variant="ghost" size="md" onPress={() => router.back()} style={{ paddingHorizontal: space(2) }} />
        </View>
      }>
      <Field label="Nome da loja" value={store} onChangeText={setStore} placeholder="Padaria Bom Dia" error={errors.store} maxLength={60} />
      <Field label="CNPJ" value={cnpj} onChangeText={(v) => setCnpj(maskCnpj(v))} placeholder="00.000.000/0000-00" keyboardType="number-pad" error={errors.cnpj} />
      <Field label="E-mail" value={email} onChangeText={setEmail} placeholder="voce@sualoja.com.br" keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={errors.email} />
      <View style={{ gap: space(2) }}>
        <Field label="Senha" value={password} onChangeText={setPassword} secret autoComplete="new-password" error={errors.password} />
        {rules.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: r.ok ? c.ok : c.soft }}>
              {r.ok ? <CheckIcon size={12} color="#FFFFFF" /> : null}
            </View>
            <T v="xs" color={r.ok ? c.ink : c.muted}>
              {r.label}
            </T>
          </View>
        ))}
      </View>
      {errors.form ? (
        <T v="sm" color={c.bad}>
          {errors.form}
        </T>
      ) : null}
      <Button label="Criar conta" onPress={submit} loading={loading} />
    </AuthShell>
  );
}
