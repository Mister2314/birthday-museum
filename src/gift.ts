import { album, wishes, beginVisit } from './config/wishes';

const marker = '<script id="museum-data" type="application/json">';
const endTag = '</script>';
const MB = 1024 * 1024;
export const maxMusic = 12 * MB;

async function encode(file?: File) {
  if (!file) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 24576)
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  return { type: file.type, bytes: blocks.join('') };
}

async function player(): Promise<{ js: string; css: string }> {
  // Reuse only the runtime, never the previous recipient's payload.
  const js = document.getElementById('museum-runtime')?.textContent;
  const css = document.getElementById('museum-style')?.textContent;
  if (js && css) return { js, css };
  const result = await fetch('./museum-player.json', { cache: 'no-cache' });
  if (!result.ok) throw Error();
  return result.json();
}

export async function snapshot(music?: File) {
  const [song, voices] = await Promise.all([
    encode(music),
    Promise.all(wishes.map((item) => encode(item.file))),
  ]);
  const payload = JSON.stringify({
    format: 'museum-1',
    name: album.name,
    note: album.note,
    photos: Array.from({ length: 5 }, (_, i) => {
      const { caption, url } = album.photos['painting-' + (i + 1)];
      return { caption, url };
    }),
    messages: wishes.map((item) => item.text),
    voices,
    song,
  }).replaceAll('<', '\\u003c');
  return new File([payload], 'xatire-muzeyi.json', { type: 'application/json' });
}

export async function offlineCopy(data: File) {
  const runtime = await player();
  const payload = await data.text();
  if (!runtime.css || !runtime.js) throw Error();
  const html = new File(
    [
      '<!doctype html><html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Xatirə muzeyi</title>',
      '<style id="museum-style">',
      runtime.css.replace(/<\/style/gi, '<\\/style'),
      '</style></head>',
      '<body><div id="root"><p>Hədiyyəni brauzerdə aç. Alınmasa, Xatirə muzeyində “Mənə gələn muzeyi aç” seç.</p></div>',
      marker,
      payload,
      endTag,
      '<script id="museum-runtime">',
      runtime.js.replace(/<\/script/gi, '<\\/script'),
      endTag,
      '</body></html>',
    ],
    'xatire-muzeyi.html',
    { type: 'text/html' },
  );
  return html;
}

function text(value: unknown, length: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > length) throw Error();
  return value;
}

function decode(value: unknown, max: number) {
  if (value === null) return undefined;
  if (!value || typeof value !== 'object' || !('bytes' in value) || !('type' in value))
    throw Error();
  const bytes = atob(text(value.bytes, Math.ceil(max / 3) * 4));
  if (bytes.length > max) throw Error();
  const type =
    typeof value.type === 'string' && /^audio\/[a-z0-9.+-]+$/i.test(value.type)
      ? value.type
      : 'audio/mpeg';
  return new File([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], 'audio', { type });
}

// Read only the data block. Never insert imported markup into the page.
export function unpack(raw: string) {
  const pos = raw.indexOf(marker);
  const start = pos + marker.length;
  const data = JSON.parse(pos < 0 ? raw : raw.slice(start, raw.indexOf(endTag, start)));
  if (
    data?.format !== 'museum-1' ||
    !Array.isArray(data.photos) ||
    data.photos.length !== 5 ||
    !Array.isArray(data.messages) ||
    data.messages.length < 1 ||
    data.messages.length > 3 ||
    !Array.isArray(data.voices) ||
    data.voices.length !== data.messages.length
  )
    throw Error();
  const photos: typeof album.photos = {};
  for (let i = 0; i < 5; i++) {
    const { url, caption } = data.photos[i];
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(text(url, 1800000))) throw Error();
    photos['painting-' + (i + 1)] = { url, caption: text(caption, 140), clean: false };
  }
  const messages = data.messages.map((item: unknown) => text(item, 76));
  const files = data.voices.map((item: unknown) => decode(item, 300000));
  const music = decode(data.song, maxMusic);
  beginVisit(
    { name: text(data.name, 18), photos, messages, note: text(data.note, Infinity) },
    files,
  );
  return { music };
}

export async function readGift(file: File) {
  if (file.size > 32 * MB) throw Error();
  return unpack(await file.text());
}

export function save(file: File) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
