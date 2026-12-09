import type { Merchant, Sale } from '../api';
import { receiptHtml } from '../receipt';

jest.mock('expo-print', () => ({}));
jest.mock('expo-sharing', () => ({}));

const merchant: Merchant = { id: 'm1', store_name: 'Café <b>do Zé</b>', cnpj: '11222333000181', email: 'ze@example.com' };
const sale: Sale = {
  id: 's1',
  amount_cents: 12500,
  method: 'credit',
  installments: 3,
  status: 'refunded',
  decline_reason: null,
  nsu: '000123',
  auth_code: 'A1B2C3',
  pix: null,
  created_at: '2026-12-09T15:04:05Z',
  refunded_at: '2026-12-09T16:00:00Z',
};

describe('receiptHtml', () => {
  const html = receiptHtml(sale, merchant);

  it('has the sale details', () => {
    expect(html).toContain('R$ 125,00');
    expect(html).toContain('11.222.333/0001-81');
    expect(html).toContain('Crédito 3x de R$ 41,66');
    expect(html).toContain('A1B2C3');
    expect(html).toContain('Estornada');
    expect(html).toContain('09/12/2026 às 13:00');
  });

  it('escapes merchant-controlled text', () => {
    expect(html).not.toContain('<b>do Zé</b>');
    expect(html).toContain('&#60;b&#62;');
  });
});
