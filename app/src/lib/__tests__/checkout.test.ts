import { allowedInstallments } from '../checkout';

describe('allowedInstallments', () => {
  it('needs at least R$ 5,00 per installment', () => {
    expect(allowedInstallments(100)).toEqual([1]);
    expect(allowedInstallments(999)).toEqual([1]);
    expect(allowedInstallments(1000)).toEqual([1, 2]);
  });

  it('caps at 12 installments', () => {
    expect(allowedInstallments(1_000_000)).toHaveLength(12);
  });
});
