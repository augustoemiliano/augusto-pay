import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Method } from './api';

// The sale being typed in, shared by the amount, method and tap screens.
type Checkout = {
  amountCents: number;
  method: Method;
  installments: number;
  setAmount: (cents: number) => void;
  setMethod: (m: Method) => void;
  setInstallments: (n: number) => void;
  reset: () => void;
};

const CheckoutContext = createContext<Checkout | null>(null);

export const MAX_CENTS = 9_999_999;
export const MIN_INSTALLMENT_CENTS = 500;

/** Installment counts allowed for an amount: up to 12, each at least R$ 5,00 (same rule as the API). */
export function allowedInstallments(cents: number): number[] {
  const max = Math.max(1, Math.min(12, Math.floor(cents / MIN_INSTALLMENT_CENTS)));
  return Array.from({ length: max }, (_, i) => i + 1);
}

export function CheckoutProvider({ children }: { children: ReactNode }) {
  const [amountCents, setAmount] = useState(0);
  const [method, setMethodState] = useState<Method>('credit');
  const [installments, setInstallments] = useState(1);

  const value = useMemo<Checkout>(
    () => ({
      amountCents,
      method,
      installments,
      setAmount,
      setMethod: (m) => {
        setMethodState(m);
        if (m !== 'credit') setInstallments(1);
      },
      setInstallments,
      reset: () => {
        setAmount(0);
        setMethodState('credit');
        setInstallments(1);
      },
    }),
    [amountCents, method, installments],
  );

  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>;
}

export function useCheckout(): Checkout {
  const ctx = useContext(CheckoutContext);
  if (!ctx) throw new Error('useCheckout outside CheckoutProvider');
  return ctx;
}
