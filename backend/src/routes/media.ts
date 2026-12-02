import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { App } from '../app.ts';
import { guard } from '../auth.ts';
import { HttpError } from '../errors.ts';
import { uid } from '../util.ts';

const MB = 1024 * 1024;
/** Decide the type from the file's first bytes, never from its name or the browser's claim. SVG is refused: it can carry scripts. */
function sniff(b: Buffer): { ext: string; max: number } | null {
  const ascii = (from: number, to: number) => b.subarray(from, to).toString('latin1');
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { ext: 'jpg', max: 10 * MB };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', max: 10 * MB };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { ext: 'webp', max: 10 * MB };
  if (ascii(0, 5) === '%PDF-') return { ext: 'pdf', max: 25 * MB };
  if (ascii(4, 8) === 'ftyp' && !/^(heic|heix|avif|mif1|qt)/.test(ascii(8, 12))) return { ext: 'mp4', max: 80 * MB };
  return null;
}

export function mediaRoutes({ app, db, config }: App) {
  const dir = join(config.dataDir, 'uploads');
  app.post('/api/admin/media', { preHandler: guard('catalogue', 'content', 'system') }, async (req, reply) => {
    const file = await req.file({ limits: { fileSize: 80 * MB, files: 1 } });
    if (!file) throw new HttpError(400, 'Choose a file');
    const data = await file.toBuffer();
    const kind = sniff(data);
    if (!kind) throw new HttpError(400, 'Use a JPG, PNG or WebP image, an MP4 video or a PDF');
    if (data.length > kind.max) throw new HttpError(413, `This file is too large. The limit is ${kind.max / MB} MB.`);
    mkdirSync(dir, { recursive: true });
    const name = randomBytes(12).toString('hex') + '.' + kind.ext;
    writeFileSync(join(dir, name), data);
    reply.code(201);
    const size = data.length >= MB ? (data.length / MB).toFixed(1) + ' MB' : Math.max(1, Math.round(data.length / 1024)) + ' KB';
    return db.docs.insert('media', { id: uid('m'), name: file.filename.replace(/[^\w .()-]/g, '_').slice(-150) || name, url: '/uploads/' + name, size });
  });
  app.delete<{ Params: { id: string } }>('/api/admin/media/:id', { preHandler: guard('catalogue', 'content', 'system') }, async req => {
    const m = db.docs.need('media', req.params.id);
    db.docs.remove('media', m.id);
    if (/^\/uploads\/[a-f0-9]+\.\w+$/.test(m.url)) await rm(join(dir, m.url.slice('/uploads/'.length)), { force: true });
    return { ok: true };
  });
}
