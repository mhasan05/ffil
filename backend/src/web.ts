/** Serves the built website, with live data, per-page titles and share previews, sitemap and robots. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { App } from './app.ts';
import { isOpen, openJobs } from './routes/careers.ts';
import { siteData } from './routes/public.ts';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
type Head = { title: string; desc: string; image: string; status: number; index: boolean };

export function webRoutes({ app, db, config }: App) {
  const uploads = join(config.dataDir, 'uploads');
  app.register(fastifyStatic, {
    root: uploads, prefix: '/uploads/', index: false, maxAge: '365d', immutable: true,
    setHeaders: (res, path) => { res.header('content-security-policy', "default-src 'none'; sandbox"); if (path.endsWith('.pdf')) res.header('content-disposition', 'inline'); },
  });

  const indexFile = join(config.webDir, 'index.html');
  if (!existsSync(indexFile)) { app.log.warn(`No built website in ${config.webDir}; serving the API only.`); return; }
  app.register(fastifyStatic, {
    root: join(config.webDir, 'assets'), prefix: '/assets/', index: false, decorateReply: false,
    // Built files have a hash in their name; the images do not.
    setHeaders: (res, path) => { res.header('cache-control', /-[\w-]{8}\.(js|css)$/.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'); },
  });

  let template = '';
  let stamp = 0;
  const page = () => {
    const at = statSync(indexFile).mtimeMs;
    if (at !== stamp) { template = readFileSync(indexFile, 'utf8'); stamp = at; }
    return template;
  };

  function head(path: string): Head {
    const { company } = db.settings();
    const name = company.name;
    const found = (title: string, desc: string, image: string): Head => ({ title, desc, image, status: 200, index: true });
    const missing: Head = { title: `Page not found | ${name}`, desc: '', image: '', status: 404, index: false };
    if (path === '/admin' || path.startsWith('/admin/')) return { title: 'FFIL Admin', desc: '', image: '', status: 200, index: false };
    const [, area, a, b, extra] = path.split('/');
    if (area === 'products' && a === 'category' && b && !extra) {
      const c = db.docs.find('category', b);
      return c?.status === 'Active' ? found(`${c.name} | ${name}`, c.short, c.img) : missing;
    }
    if (area === 'products' && a && !b) {
      const p = db.docs.find('product', a);
      const c = p && db.docs.find('category', p.cat);
      return p?.status === 'Published' && c?.status === 'Active' ? found(`${p.name} — ${c.name} | ${name}`, p.overview || p.short, p.image || c.img) : missing;
    }
    if (area === 'news' && a && !b) {
      const n = db.docs.find('news', a);
      return n?.status === 'Published' ? found(`${n.title} | ${name}`, n.excerpt, n.img) : missing;
    }
    if (area === 'careers' && a && !b) {
      const j = db.docs.find('job', a);
      return j && isOpen(j) ? found(`${j.title} — Careers | ${name}`, j.summary || `${j.type} · ${j.location}`, '') : missing;
    }
    const p = db.docs.list('page').find(x => x.slug === path);
    if (!p || p.status !== 'Published' || p.id === 'not-found') return missing;
    if (p.id === 'order') return { ...found(p.seoTitle || p.title, p.seoDesc, ''), index: false };
    const lead = p.sections.find(s => s.enabled && ['hero', 'slider', 'newsIndex'].includes(s.type))?.fields ?? {};
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const slide = Array.isArray(lead.slides) ? lead.slides[0] : undefined;
    return found(p.seoTitle || p.title, p.seoDesc || str(lead.desc) || slide?.desc || '', str(lead.media) || slide?.poster || '');
  }

  app.get('/robots.txt', async (_req, reply) => reply.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /order\nDisallow: /api\n\nSitemap: ${config.siteUrl}/sitemap.xml\n`));
  app.get('/sitemap.xml', async (_req, reply) => {
    const d = siteData(db, config.siteUrl);
    const paths = [
      ...d.pages.filter(p => p.id !== 'order' && p.id !== 'not-found').map(p => p.slug),
      ...d.categories.map(c => '/products/category/' + c.id), ...d.products.map(p => '/products/' + p.id), ...d.news.map(n => '/news/' + n.id), ...openJobs(db).map(j => '/careers/' + j.id),
    ];
    return reply.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p => `  <url><loc>${esc(config.siteUrl + p)}</loc></url>`).join('\n')}\n</urlset>\n`);
  });

  // A normal route rather than a not-found handler, so pages are compressed too.
  app.get('/*', async (req, reply) => {
    const path = decodeURI(req.url.split('?')[0]).replace(/\/+$/, '') || '/';
    if (path === '/api' || path.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' });
    if (/\.\w{1,5}$/.test(path)) return reply.code(404).type('text/plain').send('Not found');
    const h = head(path);
    const url = config.siteUrl + path;
    const image = /^https?:/.test(h.image) && !/\.(mp4|webm)/.test(h.image) ? h.image : config.siteUrl + (h.image.startsWith('/') && !/\.(mp4|webm)/.test(h.image) ? h.image : '/assets/hero-poultry.jpg');
    const tags = [
      `<title>${esc(h.title)}</title>`, `<meta name="description" content="${esc(h.desc)}" />`, `<meta name="robots" content="${h.index ? 'index, follow' : 'noindex'}" />`,
      `<link rel="canonical" href="${esc(url)}" />`, '<meta property="og:type" content="website" />', `<meta property="og:site_name" content="${esc(db.settings().company.name)}" />`,
      `<meta property="og:title" content="${esc(h.title)}" />`, `<meta property="og:description" content="${esc(h.desc)}" />`,
      `<meta property="og:url" content="${esc(url)}" />`, `<meta property="og:image" content="${esc(image)}" />`, '<meta name="twitter:card" content="summary_large_image" />',
    ].join('\n    ');
    // Data the page needs, so it paints without another request. "<" is escaped so content cannot close the tag.
    const data = `<script id="ffil-data" type="application/json">${JSON.stringify(siteData(db, config.siteUrl)).replace(/</g, '\\u003c')}</script>`;
    const html = page().replace(/<meta name="description"[^>]*>\s*/, '').replace(/<title>[\s\S]*?<\/title>/, () => tags).replace('</body>', () => data + '\n  </body>');
    return reply.code(h.status).header('cache-control', 'no-cache').type('text/html').send(html);
  });
}
