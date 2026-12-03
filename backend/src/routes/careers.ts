/** Job openings (public) and applications (staff with the careers area). CVs are private files. */
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { MultipartFile } from '@fastify/multipart';
import { z } from 'zod';
import type { App } from '../app.ts';
import { guard } from '../auth.ts';
import type { Db } from '../db.ts';
import { HttpError } from '../errors.ts';
import { applicationFields, jobFields, type Application, type Job } from '../types.ts';
import { digits, slugify, today, uid, uniqueId } from '../util.ts';

type P = { Params: { id: string } };
const MB = 1024 * 1024;

/** A job visitors can see and apply to. */
export const isOpen = (j: Job) => j.status === 'Published' && (!j.deadline || j.deadline >= today());
export const openJobs = (db: Db) => db.docs.list('job').filter(isOpen);

/** CVs: PDF, or Word (.docx, older .doc). Checked by content, not by name. */
function cvType(b: Buffer): string | null {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return 'doc';
  if (b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && b.subarray(0, 4000).includes('word/')) return 'docx';
  return null;
}
const MIME: Record<string, string> = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

export function careerRoutes({ app, db, config, mailer }: App) {
  const { docs } = db;
  const cvDir = join(config.dataDir, 'cv');
  const removeCv = async (a: Application) => { if (/^[a-f0-9]+\.(pdf|docx?)$/.test(a.cvFile)) await rm(join(cvDir, a.cvFile), { force: true }); };

  /* ---------- public: apply ---------- */
  app.post<P>('/api/careers/:id/apply', { config: { rateLimit: { max: 6, timeWindow: '10 minutes' } }, bodyLimit: 6 * MB }, async (req, reply) => {
    const fields: Record<string, string> = {};
    let file: { data: Buffer; name: string } | null = null;
    for await (const part of req.parts({ limits: { fileSize: 5 * MB, files: 1, fields: 20, fieldSize: 10_000 } })) {
      if (part.type === 'file') {
        const f = part as MultipartFile;
        file = { data: await f.toBuffer(), name: f.filename };
      } else fields[part.fieldname] = String(part.value ?? '');
    }
    if (fields.website) throw new HttpError(400, 'Could not send the application'); // only bots fill this
    const a = applicationFields.parse({ ...fields, consent: fields.consent === 'true' });
    if (!a.consent) throw new HttpError(400, 'Please agree to the use of your details');
    if (!file?.data.length) throw new HttpError(400, 'Please attach your CV');
    const ext = cvType(file.data);
    if (!ext) throw new HttpError(400, 'Your CV must be a PDF or Word file');

    const job = docs.find('job', req.params.id);
    if (!job || !isOpen(job)) throw new HttpError(409, 'This position is no longer open');
    const same = docs.list('application').find(x => x.jobId === job.id && (x.email.toLowerCase() === a.email.toLowerCase() || digits(x.phone) === digits(a.phone)));
    if (same) throw new HttpError(409, 'You have already applied for this position. We will contact you.');

    mkdirSync(cvDir, { recursive: true });
    const cvFile = randomBytes(12).toString('hex') + '.' + ext;
    writeFileSync(join(cvDir, cvFile), file.data);
    const { consent: _, ...who } = a;
    const made: Application = {
      ...who, id: uid('A'), jobId: job.id, jobTitle: job.title, cvFile, cvName: file.name.replace(/[^\w .()-]/g, '_').slice(-120) || 'cv.' + ext,
      cvSize: Math.max(1, Math.round(file.data.length / 1024)) + ' KB', status: 'New', notes: '', date: today(),
    };
    docs.insert('application', made);

    const { notify, company } = db.settings();
    if (notify.jobApp !== false) void mailer.send(notify.email, `Application: ${job.title} — ${a.name}`, `${a.name}\n${a.phone}\n${a.email}\n${a.location || '-'}\nExperience: ${a.experience || '-'}\n\n${config.siteUrl}/admin/careers/applications?id=${made.id}`);
    void mailer.send(a.email, `We received your application: ${job.title}`, `Dear ${a.name},\n\nThank you for applying for ${job.title} at ${company.name}. Our team will review your application and contact you if you are shortlisted.\n\n${company.name}\n${company.phone}`, company.email);
    reply.code(201);
    return { ok: true };
  });

  /* ---------- staff: jobs ---------- */
  const careers = { preHandler: guard('careers') };
  app.post('/api/admin/jobs', careers, async (req, reply) => {
    const j = jobFields.parse(req.body);
    reply.code(201);
    return docs.insert('job', { ...j, id: uniqueId(slugify(j.title).slice(0, 60), docs.ids('job')), posted: today() });
  });
  app.put<P>('/api/admin/jobs/:id', careers, async req => {
    const before = docs.need('job', req.params.id);
    return docs.save('job', { ...jobFields.parse(req.body), id: before.id, posted: before.posted });
  });
  app.delete<P>('/api/admin/jobs/:id', careers, async req => { docs.remove('job', req.params.id); return { ok: true }; });

  /* ---------- staff: applications ---------- */
  app.patch<P>('/api/admin/applications/:id', careers, async req => {
    const patch = z.object({ status: z.enum(['New', 'Shortlisted', 'Interview', 'Hired', 'Rejected']), notes: z.string().max(5000) }).partial().parse(req.body);
    return docs.save('application', { ...docs.need('application', req.params.id), ...patch });
  });
  app.delete<P>('/api/admin/applications/:id', careers, async req => {
    const a = docs.need('application', req.params.id);
    docs.remove('application', a.id);
    await removeCv(a);
    return { ok: true };
  });
  app.get<P>('/api/admin/applications/:id/cv', careers, async (req, reply) => {
    const a = docs.need('application', req.params.id);
    const path = join(cvDir, a.cvFile);
    if (!/^[a-f0-9]+\.(pdf|docx?)$/.test(a.cvFile) || !existsSync(path)) throw new HttpError(404, 'The CV file is missing');
    const ext = a.cvFile.split('.').pop()!;
    const name = a.cvName.replace(/["\\\r\n]/g, '_');
    reply.header('content-type', MIME[ext]).header('cache-control', 'private, no-store').header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; sandbox")
      .header('content-disposition', `${ext === 'pdf' && (req.query as { view?: string }).view ? 'inline' : 'attachment'}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(a.cvName)}`);
    return reply.send(createReadStream(path));
  });
}
