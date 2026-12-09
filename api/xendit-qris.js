function xenditAuthHeader(secretKey) {
  return 'Basic ' + Buffer.from(`${secretKey.trim()}:`).toString('base64');
}

function buildXenditReadyEmvco(amount, referenceId) {
  const amtStr = String(Math.max(1500, Math.round(Number(amount) || 0)));
  const refStr = String(referenceId || 'XNDQR').slice(0, 20).toUpperCase();
  const mai = `0014ID.CO.QRIS.WWW0215XENDIT.OJOL.APP0303UMI`;
  const add = `05${String(refStr.length).padStart(2, '0')}${refStr}`;
  const tag54 = `54${String(amtStr.length).padStart(2, '0')}${amtStr}`;
  const body = `00020101021226${String(mai.length).padStart(2, '0')}${mai}51${String(mai.length).padStart(2, '0')}${mai}520441215303360${tag54}5802ID5916OJOL PAYMENT XND6011JABODETABEK61051641162${String(add.length).padStart(2, '0')}${add}6304`;
  let crc = 0xffff;
  for (let i = 0; i < body.length; i++) {
    crc ^= body.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xffff) : ((crc << 1) & 0xffff);
    }
  }
  return body + crc.toString(16).toUpperCase().padStart(4, '0');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method Not Allowed' });

  try {
    const {
      amount = 25000,
      referenceId,
      walletId = 'w_ojol_unified_default'
    } = req.body || {};

    const cleanAmount = Math.max(1500, Math.round(Number(amount) || 0));
    const refId = String(referenceId || `XNDQR-${Date.now()}`).slice(0, 64);
    const secretKey = (process.env.XENDIT_SECRET_KEY || '').trim();
    const baseUrl = (process.env.XENDIT_BASE_URL || 'https://api.xendit.co').replace(/\/$/, '');

    if (!secretKey) {
      return res.status(200).json({
        ok: true,
        provider: 'XENDIT',
        mode: 'XENDIT_READY_NO_KEY',
        referenceId: refId,
        amount: cleanAmount,
        walletId,
        qrString: buildXenditReadyEmvco(cleanAmount, refId),
        message: 'Endpoint Xendit aktif. Isi XENDIT_SECRET_KEY di Vercel Environment Variables untuk terhubung langsung ke API Xendit.'
      });
    }

    const resp = await fetch(`${baseUrl}/qr_codes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-version': '2022-07-31',
        'Authorization': xenditAuthHeader(secretKey)
      },
      body: JSON.stringify({
        reference_id: refId,
        type: 'DYNAMIC',
        currency: 'IDR',
        amount: cleanAmount,
        metadata: {
          walletId,
          brand: 'OJOL Payment'
        }
      })
    });

    const data = await resp.json().catch(() => ({}));
    const qrString = data?.qr_string || data?.qrString || '';
    const qrId = data?.id || '';

    return res.status(resp.status || 200).json({
      ok: resp.ok && Boolean(qrString),
      provider: 'XENDIT',
      mode: secretKey.startsWith('xnd_production_') ? 'XENDIT_LIVE' : 'XENDIT_TEST',
      referenceId: refId,
      qrId,
      amount: cleanAmount,
      qrString,
      raw: data
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      provider: 'XENDIT',
      message: err?.message || 'Error pada /api/xendit-qris'
    });
  }
}
