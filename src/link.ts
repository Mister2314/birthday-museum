import pages from './pages.json';
import { language } from './i18n';
import { unpack } from './gift';

const limit = 32 * 1024 ** 2;
const binary = 'application/octet-stream';
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const storage = /^([a-z0-9-]+)\.public\.blob\.vercel-storage\.com$/i;
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const localPath = '/api/local-gifts/';
let last: { digest: string; link: Promise<string> } | undefined;

async function store(data: ArrayBuffer) {
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  const blob = new Blob([iv, ciphertext], { type: binary });
  if (blob.size > limit) throw Error('size');
  let host = 'local',
    id: string;
  if (local) {
    id = crypto.randomUUID();
    const r = await fetch(localPath + id, {
      method: 'POST',
      body: blob,
      headers: { 'X-Museum': '1' },
    });
    if (!r.ok) throw Error('local');
  } else {
    const r = await fetch('/api/gift', {
      method: 'POST',
      headers: { 'X-Museum': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ size: blob.size }),
    });
    if (!r.ok) throw Error(String(r.status));
    const { clientToken, pathname } = await r.json();
    if (!clientToken || !/^gifts\/[\da-f-]{36}\.bin$/.test(pathname)) throw Error('storage');
    const { put } = await import('@vercel/blob/client');
    const result = await put(pathname, blob, {
      token: clientToken,
      access: 'public',
      contentType: binary,
    });
    const uploaded = new URL(result.url);
    const storeId = uploaded.hostname.match(storage)?.[1];
    if (!storeId || uploaded.pathname !== '/' + pathname) throw Error('storage');
    host = storeId;
    id = pathname.slice(6, -4);
  }
  // Only the ciphertext goes to storage. The fragment stays in the browser.
  return (
    location.origin +
    (local ? location.pathname : pages[language].path) +
    '?lang=' +
    language +
    '#gift=' +
    host +
    '.' +
    id +
    '.' +
    hex(secret)
  );
}

export async function publish(file: File) {
  const data = await file.arrayBuffer();
  const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
  if (last?.digest === digest) return last.link;
  const link = store(data);
  last = { digest, link };
  try {
    return await link;
  } catch (error) {
    if (last?.link === link) last = undefined;
    throw error;
  }
}

export async function openLink(fragment: string) {
  const match = /^#gift=([a-z0-9-]{1,63})\.([0-9a-f-]{36})\.([0-9a-f]{64})$/i.exec(fragment);
  if (!match) throw Error();
  const [, host, id, password] = match;
  if (host === 'local' && !local) throw Error();
  const address =
    host === 'local'
      ? localPath + id
      : 'https://' + host + '.public.blob.vercel-storage.com/gifts/' + id + '.bin';
  const response = await fetch(address, {
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
    redirect: 'error',
  });
  if (!response.ok || Number(response.headers.get('content-length')) > limit) throw Error();
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 29 || bytes.byteLength > limit) throw Error();
  const raw = Uint8Array.from(password.match(/../g)!, (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(bytes, 0, 12) },
    key,
    new Uint8Array(bytes, 12),
  );
  return unpack(new TextDecoder().decode(decrypted));
}
