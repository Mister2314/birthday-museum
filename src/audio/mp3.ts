export const maxVoice = 10 * 1024 * 1024;

// Skip ID3v2 artwork and look for the first MPEG Layer III frame.
export async function isMp3(file: File) {
  if (!/\.mp3$/i.test(file.name) || !file.size) return false;
  try {
    const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    let offset = 0;
    if (header[0] === 73 && header[1] === 68 && header[2] === 51) {
      offset = 10 + header.slice(6, 10).reduce((size, b) => size * 128 + (b & 127), 0);
      if (header[3] === 4 && header[5] & 16) offset += 10;
    }
    const bytes = new Uint8Array(await file.slice(offset, offset + 4096).arrayBuffer());
    for (let i = 0; i + 3 < bytes.length; i++) {
      if (bytes[i] === 0) continue;
      const b = bytes[i + 1],
        c = bytes[i + 2];
      return (
        bytes[i] === 255 &&
        (b & 0xe6) === 0xe2 &&
        (b & 24) !== 8 &&
        (c & 12) !== 12 &&
        c >> 4 !== 15
      );
    }
  } catch {
    return false;
  }
  return false;
}
