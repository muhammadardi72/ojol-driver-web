export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  const callbackToken = (process.env.XENDIT_CALLBACK_TOKEN || '').trim();
  if (callbackToken) {
    const incomingToken = String(req.headers['x-callback-token'] || '').trim();
    if (incomingToken !== callbackToken) {
      return res.status(401).json({ ok: false, message: 'Invalid callback token' });
    }
  }

  const body = req.body || {};
  return res.status(200).json({
    ok: true,
    received: true,
    event: body?.event || 'qr.payment',
    data: body?.data || null
  });
}
