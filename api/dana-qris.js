import crypto from 'crypto';

function formatWibTimestamp(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = pad(wib.getUTCMonth() + 1);
  const dd = pad(wib.getUTCDate());
  const hh = pad(wib.getUTCHours());
  const mi = pad(wib.getUTCMinutes());
  const ss = pad(wib.getUTCSeconds());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`;
}

function buildDanaSnapSignature({ httpMethod, endpointPath, bodyString, timestamp, privateKeyPem, clientSecret }) {
  const minifiedBody = JSON.stringify(JSON.parse(bodyString));
  const bodyHashHex = crypto.createHash('sha256').update(minifiedBody, 'utf8').digest('hex').toLowerCase();
  const stringToSign = `${httpMethod.toUpperCase()}:${endpointPath}:${bodyHashHex}:${timestamp}`;

  if (privateKeyPem && privateKeyPem.includes('BEGIN')) {
    const normalizedKey = privateKeyPem.replace(/\\n/g, '\n');
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(stringToSign, 'utf8');
    signer.end();
    return signer.sign(normalizedKey, 'base64');
  }

  const secret = clientSecret || 'SANDBOX_DANA_CLIENT_SECRET';
  return crypto.createHmac('sha512', secret).update(stringToSign, 'utf8').digest('hex');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method Not Allowed. Use POST.' });
  }

  try {
    const {
      amount = 10000,
      partnerReferenceNo,
      walletId = 'w_ojol_unified_default',
      storeId = ''
    } = req.body || {};

    const cleanAmount = Math.max(1000, Math.round(Number(amount) || 0));
    const formattedValue = `${cleanAmount}.00`;
    const refNo = String(partnerReferenceNo || `${Date.now()}${Math.floor(100000 + Math.random() * 900000)}`).slice(0, 32);
    const externalId = `${Date.now()}${Math.floor(100000000000 + Math.random() * 900000000000)}`.slice(0, 32);
    const timestamp = formatWibTimestamp();

    const baseUrl = (process.env.DANA_BASE_URL || 'https://api-sandbox.saas.dana.id').replace(/\/$/, '');
    const endpointPath = '/v1.0/qr/qr-mpm-generate.htm';
    const partnerId = process.env.DANA_PARTNER_ID || '';
    const merchantId = process.env.DANA_MERCHANT_ID || '';
    const channelId = process.env.DANA_CHANNEL_ID || '95221';
    const originHost = process.env.DANA_ORIGIN || req.headers.host || 'ojol-driver-web.vercel.app';

    const payloadObj = {
      merchantId: merchantId || '00000000000000',
      partnerReferenceNo: refNo,
      amount: {
        value: formattedValue,
        currency: 'IDR'
      },
      storeId: storeId || '',
      additionalInfo: {
        terminalSource: 'MER',
        envInfo: {
          terminalType: 'SYSTEM',
          orderTerminalType: 'APP'
        }
      }
    };

    const bodyString = JSON.stringify(payloadObj);
    const signature = buildDanaSnapSignature({
      httpMethod: 'POST',
      endpointPath,
      bodyString,
      timestamp,
      privateKeyPem: process.env.DANA_PRIVATE_KEY || '',
      clientSecret: process.env.DANA_CLIENT_SECRET || ''
    });

    const headers = {
      'Content-Type': 'application/json',
      'X-TIMESTAMP': timestamp,
      'X-SIGNATURE': signature,
      'ORIGIN': originHost,
      'X-PARTNER-ID': partnerId || 'SANDBOX_PARTNER_ID',
      'X-EXTERNAL-ID': externalId,
      'CHANNEL-ID': channelId
    };

    // Call live DANA SNAP API if credentials are configured in Vercel Environment Variables
    if (partnerId && merchantId && (process.env.DANA_PRIVATE_KEY || process.env.DANA_CLIENT_SECRET)) {
      const upstream = await fetch(`${baseUrl}${endpointPath}`, {
        method: 'POST',
        headers,
        body: bodyString
      });
      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json({
        ok: upstream.ok,
        mode: 'DANA_SNAP_LIVE',
        partnerReferenceNo: refNo,
        externalId,
        timestamp,
        qrContent: data.qrContent || data.qrUrl || '',
        raw: data
      });
    }

    // Sandbox / Ready-to-Wire Preview mode when Vercel env vars are not set yet
    return res.status(200).json({
      ok: true,
      mode: 'DANA_SNAP_READY_SANDBOX',
      message: 'Endpoint siap. Isi DANA_PARTNER_ID, DANA_MERCHANT_ID, dan DANA_PRIVATE_KEY di Vercel Environment Variables untuk memanggil server DANA asli.',
      requestPreview: {
        url: `${baseUrl}${endpointPath}`,
        headers: {
          ...headers,
          'X-SIGNATURE': signature.slice(0, 24) + '...'
        },
        body: payloadObj
      },
      partnerReferenceNo: refNo,
      externalId,
      timestamp,
      walletId
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      message: err?.message || 'Internal Server Error pada /api/dana-qris'
    });
  }
}
