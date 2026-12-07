import { renderQrCodeDataUrl } from './qrGenerator.js';

export const APP_QRIS_CONFIG = {
  nmid: 'ID0000000000000',
  merchantName: 'OJOL PAYMENT APP',
  merchantCity: 'JABODETABEK',
  postalCode: '16411',
  acquirerDomain: 'ID.CO.QRIS.WWW',
  pan: '9360000000000000000',
  mcc: '4121'
};

export function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag, value) {
  const val = String(value);
  const len = String(val.length).padStart(2, '0');
  return `${tag}${len}${val}`;
}

export function verifyEmvcoCrc(payload) {
  if (!payload || payload.length < 8) return false;
  const body = payload.slice(0, -4);
  const provided = payload.slice(-4).toUpperCase();
  return crc16Ccitt(body) === provided;
}

export function buildDynamicQrisPayload({
  amount,
  referenceId,
  merchantName = APP_QRIS_CONFIG.merchantName,
  merchantCity = APP_QRIS_CONFIG.merchantCity,
  nmid = APP_QRIS_CONFIG.nmid
}) {
  const cleanAmount = Math.max(1500, Math.round(Number(amount) || 0));
  const cleanRef = String(referenceId || 'OJOLQR')
    .replace(/[^A-Za-z0-9-]/g, '')
    .slice(0, 20)
    .toUpperCase();
  const cleanNmid = String(nmid || APP_QRIS_CONFIG.nmid).trim().toUpperCase();

  const mai26 =
    tlv('00', APP_QRIS_CONFIG.acquirerDomain) +
    tlv('01', APP_QRIS_CONFIG.pan) +
    tlv('02', cleanNmid) +
    tlv('03', 'UMI');

  const mai51 =
    tlv('00', APP_QRIS_CONFIG.acquirerDomain) +
    tlv('02', cleanNmid) +
    tlv('03', 'UMI');

  const add62 = tlv('05', cleanRef);

  const rawWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('26', mai26) +
    tlv('51', mai51) +
    tlv('52', APP_QRIS_CONFIG.mcc) +
    tlv('53', '360') +
    tlv('54', String(cleanAmount)) +
    tlv('58', 'ID') +
    tlv('59', String(merchantName).slice(0, 25).toUpperCase()) +
    tlv('60', String(merchantCity).slice(0, 15).toUpperCase()) +
    tlv('61', APP_QRIS_CONFIG.postalCode) +
    tlv('62', add62) +
    '6304';

  return rawWithoutCrc + crc16Ccitt(rawWithoutCrc);
}

export async function generateScannableQrDataUrl(qrPayload, width = 240) {
  return renderQrCodeDataUrl(qrPayload, width);
}

export async function requestDurianPayDynamicQris({
  amount,
  orderRefId,
  customerName,
  customerEmail,
  customerMobile,
  walletId
}) {
  try {
    const resp = await fetch('/api/durianpay-qris', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        orderRefId,
        customerName,
        customerEmail,
        customerMobile,
        walletId
      })
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  }
}

export async function checkDurianPayQrisStatus({ paymentId, dpOrderId }) {
  try {
    const qs = new URLSearchParams();
    if (paymentId) qs.set('paymentId', paymentId);
    if (dpOrderId) qs.set('dpOrderId', dpOrderId);
    const resp = await fetch(`/api/durianpay-status?${qs.toString()}`);
    if (!resp.ok) return { paid: false };
    return await resp.json();
  } catch (_) {
    return { paid: false };
  }
}
