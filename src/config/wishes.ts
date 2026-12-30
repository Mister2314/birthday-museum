import { msg } from '../i18n';
type Photo = { url: string; caption: string; clean: boolean };
type Album = {
  name: string;
  photos: Record<string, Photo>;
  messages: string[];
  note: string;
};
const key = location.hash === '#create' ? 'birthday-museum/own/v1' : 'birthday-museum/v1';
const empty = (): Album => ({ name: '', photos: {}, messages: ['', '', ''], note: '' });

function read(): Album {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (
      typeof data?.name !== 'string' ||
      typeof data.note !== 'string' ||
      !Array.isArray(data.messages) ||
      data.messages.length < 1 ||
      data.messages.length > 3 ||
      !data.messages.every((line: unknown) => typeof line === 'string')
    )
      return empty();
    const photos: Album['photos'] = {};
    for (let i = 1; i <= 5; i++) {
      const id = 'painting-' + i;
      const item = data.photos?.[id];
      if (
        typeof item?.url === 'string' &&
        item.url.startsWith('data:image/jpeg;base64,') &&
        typeof item.caption === 'string'
      )
        photos[id] = item;
    }
    return { name: data.name, photos, messages: data.messages, note: data.note };
  } catch {
    return empty();
  }
}

export const album = read();
export const wishes = album.messages.map((text) => ({
  text,
  file: undefined as File | undefined,
}));
export let visiting = false;
export function setWishes(messages: string[], files: (File | undefined)[]) {
  album.messages = messages;
  wishes.splice(0, wishes.length, ...messages.map((text, i) => ({ text, file: files[i] })));
}
export function beginVisit(data: Album, files: (File | undefined)[]) {
  visiting = true;
  Object.assign(album, data);
  setWishes(data.messages, files);
}
export function createOwn() {
  location.hash = 'create';
  location.reload();
}
export const star = () => msg('star', album.name);

export function persist() {
  if (visiting) return true;
  try {
    sessionStorage.setItem(key, JSON.stringify(album));
    return true;
  } catch {
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* In-memory only. */
    }
    return false;
  }
}

export function resetAlbum() {
  Object.assign(album, empty());
  wishes.forEach((item) => {
    item.text = '';
    item.file = undefined;
  });
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* In-memory only. */
  }
}

export function restart() {
  if (visiting) return createOwn();
  resetAlbum();
  location.reload();
}

export async function resizePhoto(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 ** 2)
    throw Error();
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error();
    ctx.fillStyle = '#fff2d7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = canvas.toDataURL('image/jpeg', 0.85);
    if (!encoded.startsWith('data:image/jpeg;')) throw Error();
    return encoded.length > 650000 ? canvas.toDataURL('image/jpeg', 0.65) : encoded;
  } finally {
    URL.revokeObjectURL(url);
  }
}
