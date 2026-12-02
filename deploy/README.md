# Deploying ffil.teamerror.net

**Double-click `deploy.cmd`.** The first time it asks for your server login (for example `root@1.2.3.4`) and your
email, and remembers them in `target.txt`. Run it again whenever you want to publish changes.

It needs a Linux server with systemd that you can reach by SSH as root or as a user with sudo.

## Before the first time: DNS

In Cloudflare → `teamerror.net` → DNS, add:

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `ffil` | your server's IP address | Proxied (orange) |

Do this first: the https certificate needs it. If you deploy before adding it, just deploy again afterwards.

## What it does

1. On this computer: checks and tests the backend, builds the website, packs both.
2. On the server: installs its own private Node, picks a free port, backs up the data, starts the new version and
   checks that it answers. If it does not, the previous version is put back.
3. Adds the domain to nginx and gets a certificate if `certbot` is installed (this accepts the Let's Encrypt terms).
   Without one it uses a temporary certificate; see "Error 526" below.

### Error 526

`teamerror.net` uses Cloudflare's SSL mode Full (strict), which refuses temporary certificates. If the server has no
`certbot`, do not change the SSL mode (that affects your other projects). Give FFIL its own certificate instead:

1. Cloudflare → `teamerror.net` → SSL/TLS → Origin Server → Create Certificate, for the hostname `ffil.teamerror.net`.
2. On the server, save the certificate as `/opt/ffil/tls/origin.pem` and the private key as `/opt/ffil/tls/origin.key`.
3. Run `deploy.cmd` again.

## Other projects are left alone

- **Port:** the first one between 4100 and 4999 that nothing is using and that no nginx, Apache, Caddy, systemd or
  Docker configuration mentions. It is kept for later deployments and is reachable only from the server itself.
- **Files:** only `/opt/ffil`, `ffil*.service` and `ffil-backup.timer`, and one nginx file, `zz-ffil.teamerror.net.conf`
  (plus its certificate). If any of these names already belongs to something else, it stops before changing anything.
- **nginx:** tested before use, then reloaded, never restarted. If nginx rejects the file it is taken out again.
- The server's own Node, packages and firewall are not changed. nginx and certbot are installed only when ports 80 and
  443 are both free.
- Apache, Caddy or Traefik instead of nginx: the app is started and the script shows the port to point your server at.

## Afterwards

| Task | On the server |
|---|---|
| Email | fill in `SMTP_*` in `/opt/ffil/.env`, then `systemctl restart ffil` |
| Log | `journalctl -u ffil -f` |
| Lost admin password | `cd /opt/ffil/current/backend && runuser -u ffil -- /opt/ffil/node-*/bin/node --env-file=/opt/ffil/.env src/cli.ts create-admin you@example.com "Your Name"` |
| Backups | daily in `/opt/ffil/data/backups` (14 kept). Copy them to another machine too. |

**Remove everything** (deletes all FFIL data):

```bash
systemctl disable --now ffil ffil-backup.timer
rm -f /etc/systemd/system/ffil.service /etc/systemd/system/ffil-backup.*
rm -f /etc/nginx/sites-enabled/zz-ffil.teamerror.net.conf /etc/nginx/sites-available/zz-ffil.teamerror.net.conf /etc/nginx/conf.d/zz-ffil.teamerror.net.conf
nginx -t && systemctl reload nginx; systemctl daemon-reload
rm -rf /opt/ffil; userdel ffil
```
