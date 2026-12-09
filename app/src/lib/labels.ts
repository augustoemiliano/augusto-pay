import type { Method, Sale, SaleStatus } from './api';
import { installmentValue, money } from './format';

export const METHOD_LABEL: Record<Method, string> = { credit: 'Crédito', debit: 'Débito', pix: 'Pix' };

export type Tone = 'ok' | 'bad' | 'warn' | 'neutral';

export const STATUS: Record<SaleStatus, { label: string; tone: Tone }> = {
  approved: { label: 'Aprovada', tone: 'ok' },
  declined: { label: 'Recusada', tone: 'bad' },
  pending: { label: 'Aguardando', tone: 'warn' },
  expired: { label: 'Expirada', tone: 'neutral' },
  refunded: { label: 'Estornada', tone: 'neutral' },
};

const DECLINE: Record<string, { title: string; hint: string }> = {
  insufficient_funds: { title: 'Saldo insuficiente', hint: 'Peça outro cartão ou outra forma de pagamento.' },
  card_blocked: { title: 'Cartão bloqueado', hint: 'O cliente precisa falar com o banco dele.' },
  expired_card: { title: 'Cartão vencido', hint: 'Peça outro cartão ou outra forma de pagamento.' },
};

export function declineText(reason: string | null) {
  return (reason && DECLINE[reason]) || { title: 'Pagamento recusado', hint: 'Tente outra forma de pagamento.' };
}

/** "Crédito 3x de R$ 41,66", "Débito", "Pix". */
export function saleTitle(s: Pick<Sale, 'method' | 'installments' | 'amount_cents'>): string {
  if (s.method === 'credit' && s.installments > 1) {
    return `Crédito ${s.installments}x de ${money(installmentValue(s.amount_cents, s.installments))}`;
  }
  if (s.method === 'credit') return 'Crédito à vista';
  return METHOD_LABEL[s.method];
}
