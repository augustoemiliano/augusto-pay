import { dateTime, initials, installmentValue, isCnpj, maskCnpj, money, time, weekdayShort } from '../format';

describe('money', () => {
  it('formats cents as BRL with thousand separators', () => {
    expect(money(0)).toBe('R$ 0,00');
    expect(money(5)).toBe('R$ 0,05');
    expect(money(12345)).toBe('R$ 123,45');
    expect(money(123456789)).toBe('R$ 1.234.567,89');
  });

  it('keeps the sign for negative values', () => {
    expect(money(-1050)).toBe('-R$ 10,50');
  });
});

describe('installmentValue', () => {
  it('rounds down, leftover goes to the first installment on the API side', () => {
    expect(installmentValue(12500, 3)).toBe(4166);
    expect(installmentValue(10000, 1)).toBe(10000);
  });
});

describe('cnpj', () => {
  it('masks while typing and ignores extra digits', () => {
    expect(maskCnpj('11')).toBe('11');
    expect(maskCnpj('11222')).toBe('11.222');
    expect(maskCnpj('11222333')).toBe('11.222.333');
    expect(maskCnpj('112223330001')).toBe('11.222.333/0001');
    expect(maskCnpj('1122233300018199')).toBe('11.222.333/0001-81');
  });

  it('validates check digits', () => {
    expect(isCnpj('11.222.333/0001-81')).toBe(true);
    expect(isCnpj('11222333000181')).toBe(true);
    expect(isCnpj('11222333000182')).toBe(false);
    expect(isCnpj('11111111111111')).toBe(false);
    expect(isCnpj('1122233300018')).toBe(false);
  });
});

describe('dates', () => {
  it('shows UTC timestamps in Brasilia time', () => {
    expect(dateTime('2026-12-09T15:04:05.000000Z')).toBe('09/12/2026 às 12:04');
    expect(dateTime('2026-12-10T01:30:00Z')).toBe('09/12/2026 às 22:30');
    expect(time('2026-12-09T15:04:05Z')).toBe('12:04');
  });

  it('names the weekday of a calendar date', () => {
    expect(weekdayShort('2026-12-09')).toBe('qua');
    expect(weekdayShort('2026-12-13')).toBe('dom');
  });
});

describe('initials', () => {
  it('takes the first letters of up to two words', () => {
    expect(initials('Padaria Bom Dia')).toBe('PB');
    expect(initials('  café ')).toBe('C');
    expect(initials('')).toBe('AP');
  });
});
