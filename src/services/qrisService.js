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
  const cleanAmount = Math.max(1000, Math.round(Number(amount) || 0));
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

  const checksum = crc16Ccitt(rawWithoutCrc);
  return rawWithoutCrc + checksum;
}

export function renderQrisSvg(payload, size = 196) {
  const N = 31;
  const grid = Array.from({ length: N }, () => Array(N).fill(null));

  const placeFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rr][cc] = inOuter && (onBorder || inCore) ? 1 : 0;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, N - 7);
  placeFinder(N - 7, 0);

  const ar = N - 9;
  const ac = N - 9;
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const isDark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      grid[ar + r][ac + c] = isDark ? 1 : 0;
    }
  }

  for (let i = 8; i < N - 8; i++) {
    if (grid[6][i] === null) grid[6][i] = i % 2 === 0 ? 1 : 0;
    if (grid[i][6] === null) grid[i][6] = i % 2 === 0 ? 1 : 0;
  }

  const mid = Math.floor(N / 2);
  for (let r = mid - 3; r <= mid + 3; r++) {
    for (let c = mid - 5; c <= mid + 5; c++) {
      if (r >= 0 && r < N && c >= 0 && c < N && grid[r][c] === null) {
        grid[r][c] = 0;
      }
    }
  }

  let h1 = 0x811c9dc5;
  const bytes = [];
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    bytes.push(ch, (h1 >>> 8) & 0xff, h1 & 0xff);
  }

  let bitIdx = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] !== null) continue;
      const b = bytes[Math.floor(bitIdx / 8) % bytes.length];
      const bit = (b >> (bitIdx % 8)) & 1;
      grid[r][c] = ((r * 3 + c) % 2 === 0 ? bit ^ 1 : bit);
      bitIdx++;
    }
  }

  const cell = size / (N + 2);
  let rects = `<rect width="${size}" height="${size}" rx="14" fill="#FFFFFF"/>`;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] === 1) {
        const x = ((c + 1) * cell).toFixed(2);
        const y = ((r + 1) * cell).toFixed(2);
        const w = (cell + 0.18).toFixed(2);
        rects += `<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="#0F172A"/>`;
      }
    }
  }

  const badgeW = cell * 10.6;
  const badgeH = cell * 4.4;
  const bx = (size - badgeW) / 2;
  const by = (size - badgeH) / 2;
  rects += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${badgeW.toFixed(1)}" height="${badgeH.toFixed(1)}" rx="6" fill="#FFFFFF" stroke="#0A84FF" stroke-width="1.6"/>`;
  rects += `<text x="${(size / 2).toFixed(1)}" y="${(size / 2 + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="900" font-size="10" fill="#0A84FF">OJOL QRIS</text>`;

  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QRIS Dinamis Buatan Aplikasi">${rects}</svg>`;
}


export async function requestDanaSnapDynamicQris({ amount, partnerReferenceNo, walletId }) {
  try {
    const resp = await fetch('/api/dana-qris', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, partnerReferenceNo, walletId })
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  }
}
