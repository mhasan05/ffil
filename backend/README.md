# FFIL backend

API, database and web server for the FFIL website and admin console.
Node 24 + Fastify + SQLite (built into Node, so there is no database server to install).

## First run

```bash
npm install
cp .env.example .env                  # then edit it
npm run create-admin -- you@example.com "Your Name"
cd ../frontend && npm install && npm run build && cd ../backend
npm start                             # website and admin on http://localhost:4000
```

`create-admin` prints a link. Open it while the server is running to set your password.
Running it again for the same email gives a new link, if you are ever locked out.

| Command | What it does |
|---|---|
| `npm start` | Run the server |
| `npm run dev` | Run and restart on changes |
| `npm run create-admin -- email "Name"` | Create a Super Admin, or get a new password link |
| `npm run demo-data` | Add sample orders, enquiries and dealers (refused in production) |
| `npm run backup` | Copy the database and uploads to `data/backups/`; safe while running |
| `npm test` / `npm run typecheck` | Tests / types |

**Working on the website:** run `npm run dev` here and in `../frontend`, then open http://localhost:5173.
Vite forwards `/api` and `/uploads` to port 4000.

## How it fits together

| File | Purpose |
|---|---|
| `src/types.ts` | Shape and limits of everything the API accepts |
| `src/db.ts` | Tables, migrations, queries |
| `src/auth.ts` | Passwords, sessions, and which role may do what (`AREAS`) |
| `src/routes/` | `public` (site, orders, enquiries), `auth`, `admin`, `media` |
| `src/web.ts` | Serves the built website with live titles, share previews, sitemap, robots |
| `src/seed/` | Content for an empty database |

- Prices, delivery fee and totals are always calculated on the server.
- Sending the same checkout twice makes one order.
- Sessions are http-only cookies; only a hash is stored. Passwords use scrypt.
- Uploads: JPG, PNG, WebP (10 MB), PDF (25 MB), MP4 (80 MB), checked by content. SVG is refused.
- Page saves carry a revision, so two editors cannot overwrite each other.

## Going live

1. A server with Node 24 and a **disk that keeps its files** (a small VPS works; serverless hosting does not).
2. Put nginx or Caddy in front for https, forwarding to port 4000. Allow request bodies up to 80 MB.
3. In `.env`: `NODE_ENV=production`, `SITE_URL=https://your-domain`, `TRUST_PROXY=1` (the number of proxies).
   Without `TRUST_PROXY` every visitor looks like one address and shares one rate limit.
4. Fill in the `SMTP_*` values, or no alerts, replies, invitations or password emails are sent.
5. Run one copy of the server only, kept alive by systemd or pm2.
6. Schedule `npm run backup` daily and copy the result to another machine.
   To restore: stop the server, put `ffil.db`, `uploads/` and `cv/` back into `DATA_DIR`, start it.
   `cv/` holds job applicants' CVs: keep backups private, and delete old applications in the admin when no longer needed.
