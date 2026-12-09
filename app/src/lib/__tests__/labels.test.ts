import { declineText, saleTitle } from '../labels';

describe('saleTitle', () => {
  it('describes each method', () => {
    expect(saleTitle({ method: 'credit', installments: 3, amount_cents: 12500 })).toBe('Crédito 3x de R$ 41,66');
    expect(saleTitle({ method: 'credit', installments: 1, amount_cents: 12500 })).toBe('Crédito à vista');
    expect(saleTitle({ method: 'debit', installments: 1, amount_cents: 12500 })).toBe('Débito');
    expect(saleTitle({ method: 'pix', installments: 1, amount_cents: 12500 })).toBe('Pix');
  });
});

describe('declineText', () => {
  it('maps known reasons and falls back for unknown ones', () => {
    expect(declineText('insufficient_funds').title).toBe('Saldo insuficiente');
    expect(declineText('something_new').title).toBe('Pagamento recusado');
    expect(declineText(null).title).toBe('Pagamento recusado');
  });
});
