import { randomUUID } from 'node:crypto';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';

// A visitor can authorize one new binary object, never list or overwrite a gift.
const attempts = new Map();
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (req.headers.origin !== 'https://' + req.headers.host || req.headers['x-museum'] !== '1')
    return res.status(403).end();
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return res.status(503).json({ error: 'storage' });
  const now = Date.now();
  for (const [key, record] of attempts) if (record.until <= now) attempts.delete(key);
  const ip =
    req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || 'unknown';
  const record = attempts.get(ip) || { until: now + 600000, count: 0 };
  attempts.set(ip, record);
  if (++record.count > 8) return res.status(429).end();
  const size = req.body?.size;
  if (!Number.isSafeInteger(size) || size < 100 || size > 32 * 1024 ** 2)
    return res.status(413).end();
  const pathname = 'gifts/' + randomUUID() + '.bin';
  try {
    const clientToken = await generateClientTokenFromReadWriteToken({
      token,
      pathname,
      validUntil: now + 300000,
      maximumSizeInBytes: size,
      allowedContentTypes: ['application/octet-stream'],
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    return res.status(200).json({ pathname, clientToken });
  } catch {
    return res.status(503).json({ error: 'storage' });
  }
}
