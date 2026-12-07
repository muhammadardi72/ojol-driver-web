function xenditAuthHeader(secretKey) {
  return 'Basic ' + Buffer.from(`${secretKey.trim()}:`).toString('base64');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const qrId = String(req.query?.qrId || '').trim();
  const referenceId = String(req.query?.referenceId || '').trim();
  const secretKey = (process.env.XENDIT_SECRET_KEY || '').trim();
  const baseUrl = (process.env.XENDIT_BASE_URL || 'https://api.xendit.co').replace(/\/$/, '');

  if (!secretKey || (!qrId && !referenceId)) {
    return res.status(200).json({ ok: true, paid: false, status: 'PENDING' });
  }

  try {
    const endpoint = qrId
      ? `${baseUrl}/qr_codes/${encodeURIComponent(qrId)}/payments`
      : `${baseUrl}/qr_codes?reference_id=${encodeURIComponent(referenceId)}`;

    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'api-version': '2022-07-31',
        'Authorization': xenditAuthHeader(secretKey)
      }
    });
    const data = await resp.json().catch(() => ({}));
    const list = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
    const paid = list.some(item =>
      ['SUCCEEDED', 'COMPLETED', 'PAID', 'SETTLED'].includes(String(item?.status || '').toUpperCase())
    );

    return res.status(200).json({
      ok: true,
      paid,
      status: paid ? 'PAID' : 'PENDING',
      raw: data
    });
  } catch (err) {
    return res.status(200).json({ ok: false, paid: false, message: err?.message || 'Status check failed' });
  }
}
