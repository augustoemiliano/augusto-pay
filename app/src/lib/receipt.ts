import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { Merchant, Sale } from './api';
import { dateTime, maskCnpj, money } from './format';
import { STATUS, saleTitle } from './labels';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Receipt as a small HTML page; expo-print turns it into a PDF. */
export function receiptHtml(sale: Sale, merchant: Merchant): string {
  const rows: [string, string][] = [
    ['Loja', merchant.store_name],
    ['CNPJ', maskCnpj(merchant.cnpj)],
    ['Forma', saleTitle(sale)],
    ['Data', dateTime(sale.created_at)],
    ['NSU', sale.nsu],
  ];
  if (sale.auth_code) rows.push(['Autorização', sale.auth_code]);
  if (sale.refunded_at) rows.push(['Estorno', dateTime(sale.refunded_at)]);

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body{font-family:-apple-system,Roboto,Arial,sans-serif;color:#0F1726;margin:0;padding:32px}
  .card{max-width:360px;margin:0 auto;border:1px solid #E4E7EC;border-radius:16px;padding:24px}
  h1{font-size:16px;margin:0 0 4px}.status{font-size:12px;color:#5B6474;margin:0 0 20px}
  .amount{font-size:32px;font-weight:700;margin:0 0 20px}
  table{width:100%;border-collapse:collapse;font-size:13px}td{padding:6px 0;border-top:1px dashed #E4E7EC}
  td:last-child{text-align:right}.foot{margin-top:20px;font-size:11px;color:#5B6474;text-align:center}
  </style></head><body><div class="card">
  <h1>Augusto Pay</h1><p class="status">Comprovante de venda · ${esc(STATUS[sale.status].label)}</p>
  <p class="amount">${esc(money(sale.amount_cents))}</p>
  <table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
  <p class="foot">Demonstração: nenhum valor foi cobrado de verdade.</p>
  </div></body></html>`;
}

export async function shareReceipt(sale: Sale, merchant: Merchant) {
  const html = receiptHtml(sale, merchant);
  // The browser build has no file sharing; it opens the print dialog instead.
  if (Platform.OS === 'web') return Print.printAsync({ html });
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Compartilhar comprovante', UTI: 'com.adobe.pdf' });
}
