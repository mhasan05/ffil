import { uploadFile } from '../api';
import type { Media } from '../api/types';

/** Large photos are shrunk in the browser before upload, so pages stay fast. Other files go as they are. */
async function shrink(file: File, max: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const img = new Image();
  const src = URL.createObjectURL(file);
  try {
    img.src = src;
    await img.decode().catch(() => { throw new Error('That image could not be opened'); });
    const k = max / Math.max(img.naturalWidth, img.naturalHeight);
    if (k >= 1 && file.size < 600 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * Math.min(1, k));
    c.height = Math.round(img.naturalHeight * Math.min(1, k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const out = await new Promise<Blob | null>(ok => c.toBlob(ok, type, 0.85));
    return out && out.size < file.size ? out : file;
  } finally { URL.revokeObjectURL(src); }
}

/** Upload to the media library. */
export async function upload(file: File, max = 2000): Promise<Media> {
  if (file.size > 80 * 1024 * 1024) throw new Error('This file is too large. The limit is 80 MB.');
  return uploadFile(await shrink(file, max), file.name);
}
/** Same, for places that need a picture. */
export async function uploadImage(file: File, max?: number): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image');
  return (await upload(file, max)).url;
}

export function download(name: string, type: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
