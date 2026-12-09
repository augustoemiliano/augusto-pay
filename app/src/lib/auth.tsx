import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { API_URL, api, ApiError, setToken, setUnauthorizedHandler, type Merchant, type Session } from './api';

const KEY = 'augustopay.session';

// SecureStore keeps the token in the Android Keystore. It doesn't exist on web,
// where the browser build (only used for testing) falls back to sessionStorage.
const storage = {
  get: () => (Platform.OS === 'web' ? Promise.resolve(globalThis.sessionStorage?.getItem(KEY) ?? null) : SecureStore.getItemAsync(KEY)),
  set: (v: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.sessionStorage?.setItem(KEY, v)) : SecureStore.setItemAsync(KEY, v)),
  clear: () => (Platform.OS === 'web' ? Promise.resolve(globalThis.sessionStorage?.removeItem(KEY)) : SecureStore.deleteItemAsync(KEY)),
};

type AuthState = {
  ready: boolean;
  merchant: Merchant | null;
  /** Set when the session ended on its own, so the login screen can say why. */
  notice: string | null;
  signIn: (s: Session) => Promise<void>;
  signOut: (notice?: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signOut = useCallback(async (why?: string) => {
    setToken(null);
    setMerchant(null);
    setNotice(why ?? null);
    await storage.clear();
  }, []);

  const signIn = useCallback(async (s: Session) => {
    setToken(s.token);
    setMerchant(s.merchant);
    setNotice(null);
    // The merchant is stored too, so the app can open offline and let each screen show its own error.
    await storage.set(JSON.stringify({ token: s.token, merchant: s.merchant }));
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut('Sua sessão expirou. Entre de novo.'));
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  // The demo API sleeps when idle (free hosting) and takes up to a minute to wake.
  // Poke it right away so it is usually up by the time the login form is filled in.
  useEffect(() => {
    fetch(`${API_URL}/health`).catch(() => {});
  }, []);

  // On start, reuse the stored session. Only a 401 ends it: being offline or a server
  // hiccup shouldn't log the merchant out.
  useEffect(() => {
    (async () => {
      const saved = parseSaved(await storage.get().catch(() => null));
      if (saved) {
        setToken(saved.token);
        try {
          setMerchant(await api.me());
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await signOut('Sua sessão expirou. Entre de novo.');
          else setMerchant(saved.merchant);
        }
      }
      setReady(true);
    })();
  }, [signOut]);

  const value = useMemo(() => ({ ready, merchant, notice, signIn, signOut }), [ready, merchant, notice, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function parseSaved(raw: string | null): { token: string; merchant: Merchant } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return typeof v?.token === 'string' && v.merchant ? v : null;
  } catch {
    return null;
  }
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
