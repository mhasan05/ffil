import { useState } from 'react';
import { importContent, inviteUser, removeUser, resendInvite, saveSettings, setUserRole, type Invite } from '../../api';
import { getDb, useDb } from '../../api/store';
import type { Link as SiteLink, Settings as SettingsData, SiteContent } from '../../api/types';
import { Field } from '../../components/ui';
import { download, upload, uploadImage } from '../../lib/files';
import { digits, errorText, initials, isEmail } from '../../lib/format';
import { Badge, Dialog, FileButton, RowsEditor, Table, useAdmin, useParam } from '../kit';

const ROLES = ['Super Admin', 'Sales Manager', 'Content Editor', 'Quality Officer', 'HR Manager'];
const PERMS: [string, number[]][] = [['Dashboard', [1, 1, 1, 1, 1]], ['Orders & customers', [1, 1, 0, 0, 0]], ['Dealers', [1, 1, 0, 0, 0]], ['Products & categories', [1, 1, 1, 1, 0]], ['Website content & news', [1, 0, 1, 0, 0]], ['Enquiries', [1, 1, 1, 0, 0]], ['Careers & applications', [1, 0, 0, 0, 1]], ['Users & settings', [1, 0, 0, 0, 0]]];

export function Users() {
  const { users, me } = useDb();
  const [link, setLink] = useState('');
  const { run, ask, toast } = useAdmin();
  const [inv, setInv] = useState<{ name: string; email: string; role: string } | null>(null);
  const send = async () => {
    if (!inv) return;
    if (!inv.name.trim() || !isEmail(inv.email)) return toast('Enter a name and valid email', true);
    await share(inviteUser(inv.name.trim(), inv.email.trim(), inv.role), inv.email.trim(), () => setInv(null));
  };
  const share = async (job: Promise<Invite>, email: string, done?: () => void) => {
    if (!(await run(job))) return;
    done?.();
    const r = await job;
    if (r.sent) toast('Link emailed to ' + email);
    else setLink(r.link ?? '');
  };
  return (
    <div className="stack">
      <div className="bar"><span className="sub" style={{ flex: '1 1 200px' }}>Staff who can sign in to the admin console.</span><button type="button" className="btn btn-green" onClick={() => setInv({ name: '', email: '', role: 'Content Editor' })}>+ Invite user</button></div>
      <div className="card-a clip">
        <Table cols="minmax(200px,1.6fr) 170px 80px 120px 210px" width={900} head={['User', 'Role', 'Status', 'Last active', '']}>
          {users.map(u => (
            <div key={u.id} className="tr">
              <span className="wide two"><span className="avatar" style={{ background: '#ECECF7', color: 'var(--navy)' }}>{initials(u.name)}</span><span><b>{u.name}</b><small>{u.email}</small></span></span>
              <select className="inp wide" aria-label={'Role of ' + u.name} value={u.role} disabled={u.id === me?.id} onChange={e => run(setUserRole(u.id, e.target.value), `${u.name} is now ${e.target.value}`)}>{ROLES.map(r => <option key={r}>{r}</option>)}</select>
              <Badge s={u.status} />
              <span data-l="Last active" style={{ fontSize: 13, color: 'var(--muted)' }}>{u.last}</span>
              <span className="acts wide" style={{ gap: 6 }}>
                {u.id !== me?.id && <button type="button" className="btn btn-line sm" onClick={() => share(resendInvite(u.id), u.email)}>Password link</button>}
                {u.id !== me?.id && <button type="button" className="btn btn-danger sm" onClick={() => ask(`Remove ${u.name}?`, 'They will lose access to the admin console.', 'Remove', () => run(removeUser(u.id), 'User removed'))}>Remove</button>}
              </span>
            </div>
          ))}
        </Table>
      </div>
      <div className="card-a clip">
        <div className="card-head"><h3>Role permissions</h3></div>
        <div className="perm head"><span>Area</span>{ROLES.map(r => <span key={r}>{r}</span>)}</div>
        {PERMS.map(([l, a]) => <div key={l} className="perm"><span>{l}</span>{a.map((v, i) => <b key={i} className={v ? 'y' : ''} aria-label={v ? 'Yes' : 'No'}>{v ? '✓' : '—'}</b>)}</div>)}
      </div>
      {link && (
        <Dialog title="Password link" width={520} onClose={() => setLink('')}>
          <p className="sub">Email is not set up, so please send this link yourself. It works once and expires in 3 days.</p>
          <input className="inp" readOnly aria-label="Password link" value={link} onFocus={e => e.target.select()} />
          <button type="button" className="btn btn-green" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copied'), () => toast('Please copy the link by hand', true))}>Copy link</button>
        </Dialog>
      )}
      {inv && (
        <Dialog title="Invite user" width={440} onClose={() => setInv(null)}>
          <Field label="Full name"><input value={inv.name} onChange={e => setInv({ ...inv, name: e.target.value })} /></Field>
          <Field label="Email"><input type="email" value={inv.email} onChange={e => setInv({ ...inv, email: e.target.value })} /></Field>
          <Field label="Role"><select value={inv.role} onChange={e => setInv({ ...inv, role: e.target.value })}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></Field>
          <button type="button" className="btn btn-green" onClick={send}>Send invitation</button>
        </Dialog>
      )}
    </div>
  );
}

const TABS = [['company', 'Company'], ['content', 'Site content'], ['order', 'Ordering & Payments'], ['notify', 'Notifications'], ['data', 'Data & Backup']];
const COMPANY: [keyof SettingsData['company'], string, boolean?][] = [['name', 'Company name'], ['short', 'Short name'], ['phone', 'Phone'], ['email', 'Email'], ['address', 'Office address', true], ['hours', 'Office hours'], ['facebook', 'Facebook URL'], ['linkedin', 'LinkedIn URL'], ['youtube', 'YouTube URL']];
const ALERTS: ['newOrder' | 'newEnquiry' | 'dealerApp' | 'jobApp' | 'lowStock', string][] = [['newOrder', 'New order placed'], ['newEnquiry', 'New enquiry received'], ['dealerApp', 'New dealer application'], ['jobApp', 'New job application'], ['lowStock', 'Low stock alert']];
const TEXTS: [string, [keyof SiteContent, string, 'area'?][]][] = [
  ['Header', [['brand1', 'Brand line 1'], ['brand2', 'Brand line 2'], ['headerButton', 'Button label'], ['headerButtonLink', 'Button link']]],
  ['Product pages', [['productNote', 'Description note', 'area'], ['usageNote', 'Usage note', 'area'], ['analysisNote', 'Nutrition note'], ['feedingNote', 'Feeding note', 'area'], ['productCtaTitle', 'Bottom banner heading'], ['productCtaText', 'Bottom banner text']]],
  ['Category pages', [['categoryCtaTitle', 'Bottom banner heading'], ['categoryCtaText', 'Bottom banner text']]],
  ['News articles', [['newsAuthor', 'Author name'], ['newsAuthorNote', 'Author note']]],
];
const LISTS: ['perks' | 'districts' | 'inquiryTypes' | 'newsCategories', string][] = [['perks', 'Order box notes on product pages'], ['districts', 'Delivery districts'], ['inquiryTypes', 'Contact form inquiry types'], ['newsCategories', 'News categories']];
const PAYMENTS: ['cod' | 'bkash' | 'bank', string][] = [['cod', 'Cash on Delivery'], ['bkash', 'bKash / Nagad'], ['bank', 'Bank Transfer']];

/** Old backups hold pictures as text. Turn them into real uploads. */
async function uploadEmbedded<T>(x: T): Promise<T> {
  if (typeof x === 'string') {
    const m = /^data:image\/(png|jpeg|webp);base64,/.exec(x);
    if (!m) return x;
    const bytes = Uint8Array.from(atob(x.slice(m[0].length)), c => c.charCodeAt(0));
    return (await upload(new File([bytes], 'restored.' + m[1], { type: 'image/' + m[1] }))).url as T;
  }
  if (Array.isArray(x)) { const out = []; for (const y of x) out.push(await uploadEmbedded(y)); return out as T; }
  if (x && typeof x === 'object') { const out: Record<string, unknown> = {}; for (const [k, v] of Object.entries(x)) out[k] = await uploadEmbedded(v); return out as T; }
  return x;
}

/** Drop blank lines from list settings. */
const tidy = (s: SettingsData): SettingsData => {
  const content = { ...s.content };
  for (const [k] of LISTS) content[k] = [...new Set(content[k].map(x => x.trim()).filter(Boolean))];
  return { ...s, content };
};

export function Settings() {
  const db = useDb();
  const { run, ask, toast } = useAdmin();
  const [tab, setTab] = useParam('tab', 'company');
  const [s, setS] = useState(db.settings);
  const company = (p: Partial<SettingsData['company']>) => setS({ ...s, company: { ...s.company, ...p } });
  const order = (p: Partial<SettingsData['order']>) => setS({ ...s, order: { ...s.order, ...p } });
  const content = (p: Partial<SiteContent>) => setS({ ...s, content: { ...s.content, ...p } });
  const notify = (p: Partial<SettingsData['notify']>) => setS({ ...s, notify: { ...s.notify, ...p } });
  const logo = async (f: File) => { try { const url = await uploadImage(f, 600); company({ logo: url }); toast('Logo uploaded. Save settings to publish it.'); } catch (x) { toast(errorText(x), true); } };
  const [legacy] = useState(() => { try { return localStorage.getItem('ffil-db-v2') ?? ''; } catch { return ''; } });
  const restore = async (text: string) => {
    try {
      await importContent(await uploadEmbedded(JSON.parse(text)));
      setS(getDb().settings);
      toast('Content restored');
    } catch (x) { toast(x instanceof SyntaxError ? 'That is not a backup file' : errorText(x), true); }
  };
  const src = s.company.logo || '/assets/ffil-logo.png';
  const dirty = JSON.stringify(s) !== JSON.stringify(db.settings);
  return (
    <div className="stack">
      <div className="bar end" style={{ borderBottom: '1px solid var(--aline)' }}>
        <div className="line-tabs">{TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab !== 'data' && <button type="button" className="btn btn-green" style={{ marginBottom: 8 }} onClick={() => run(saveSettings(tidy(s)), 'Settings saved').then(good => good && setS(tidy(s)))}>Save settings{dirty ? ' •' : ''}</button>}
      </div>

      {tab === 'company' && (
        <div className="card-a pad grid" style={{ '--min': '280px', maxWidth: 900 }}>
          <div className="full stack" style={{ '--gap': '10px', paddingBottom: 16, borderBottom: '1px solid var(--line)' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Company logo</span>
            <div className="acts" style={{ gap: 16 }}>
              <div className="logo-box"><img src={src} alt="Logo preview" /></div>
              <div className="logo-box dark"><img src={src} alt="Logo on dark" /></div>
              <div className="stack" style={{ '--gap': '8px', flex: '1 1 220px' }}>
                <div className="acts"><FileButton label="Upload new logo" className="btn btn-green" onFile={logo} />{s.company.logo && <button type="button" className="btn btn-line" onClick={() => company({ logo: '' })}>Restore original</button>}</div>
                <span className="faint" style={{ lineHeight: 1.5 }}>PNG or WebP with transparent background, at least 400 px wide. Used in the website header and footer.</span>
              </div>
            </div>
          </div>
          {COMPANY.map(([k, label, full]) => <Field key={k} label={label} full={full}><input placeholder={/URL/.test(label) ? 'https://' : undefined} value={s.company[k]} onChange={e => company({ [k]: e.target.value })} /></Field>)}
        </div>
      )}

      {tab === 'content' && (
        <div className="stack" style={{ maxWidth: 900 }}>
          {TEXTS.map(([title, fields]) => (
            <div key={title} className="card-a pad grid" style={{ '--min': '280px' }}>
              <h3 className="full">{title}</h3>
              {fields.map(([k, label, kind]) => {
                const p = { value: s.content[k] as string, onChange: (e: { target: { value: string } }) => content({ [k]: e.target.value }) };
                return <Field key={k} label={label} full={kind === 'area'}>{kind === 'area' ? <textarea {...p} /> : <input {...p} />}</Field>;
              })}
            </div>
          ))}
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Footer</h3>
            <Field label="Paragraph under the logo"><textarea value={s.content.footerText} onChange={e => content({ footerText: e.target.value })} /></Field>
            <Field label="Column 1 heading"><input value={s.content.footerTitle1} onChange={e => content({ footerTitle1: e.target.value })} /></Field>
            <RowsEditor columns={[['label', 'Label'], ['to', 'Link']]} value={s.content.footerLinks1} onChange={v => content({ footerLinks1: v as SiteLink[] })} />
            <Field label="Column 2 heading"><input value={s.content.footerTitle2} onChange={e => content({ footerTitle2: e.target.value })} /></Field>
            <RowsEditor columns={[['label', 'Label'], ['to', 'Link']]} value={s.content.footerLinks2} onChange={v => content({ footerLinks2: v as SiteLink[] })} />
            <h3>Bottom line links</h3>
            <RowsEditor columns={[['label', 'Label'], ['to', 'Link']]} value={s.content.legalLinks} onChange={v => content({ legalLinks: v as SiteLink[] })} />
          </div>
          <div className="card-a pad grid" style={{ '--min': '280px' }}>
            <h3 className="full">Lists (one per line)</h3>
            {LISTS.map(([k, label]) => <Field key={k} label={label}><textarea style={{ minHeight: 140 }} value={s.content[k].join('\n')} onChange={e => content({ [k]: e.target.value.split('\n') })} /></Field>)}
          </div>
        </div>
      )}

      {tab === 'order' && (
        <div className="grid" style={{ '--min': '320px', maxWidth: 900 }}>
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Online ordering</h3>
            <label className="switch">Accept orders on website<input type="checkbox" checked={s.order.enabled} onChange={e => order({ enabled: e.target.checked })} /></label>
            <Field label="Delivery charge (৳)"><input inputMode="numeric" value={s.order.fee} onChange={e => order({ fee: Number(digits(e.target.value)) })} /></Field>
            <Field label="Free delivery above (৳)"><input inputMode="numeric" value={s.order.free} onChange={e => order({ free: Number(digits(e.target.value)) })} /></Field>
            <Field label="Order number prefix"><input value={s.order.prefix} onChange={e => order({ prefix: e.target.value })} /></Field>
          </div>
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Payment methods</h3>
            {PAYMENTS.map(([k, l]) => <label key={k} className="switch boxed">{l}<input type="checkbox" checked={s.order[k]} onChange={e => order({ [k]: e.target.checked })} /></label>)}
          </div>
        </div>
      )}

      {tab === 'notify' && (
        <div className="card-a pad stack" style={{ '--gap': '4px', maxWidth: 640 }}>
          <Field label="Send alerts to"><input type="email" value={s.notify.email} onChange={e => notify({ email: e.target.value })} /></Field>
          {ALERTS.map(([k, l]) => <label key={k} className="switch ruled">{l}<input type="checkbox" checked={s.notify[k]} onChange={e => notify({ [k]: e.target.checked })} /></label>)}
          <label className="switch" style={{ paddingTop: 12 }}>Low stock threshold (bags)<input className="inp" style={{ width: 90, height: 40 }} inputMode="numeric" value={s.notify.lowStockAt} onChange={e => notify({ lowStockAt: Number(digits(e.target.value)) })} /></label>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid stretch" style={{ '--min': '280px', maxWidth: 900 }}>
          <div className="card-a pad stack" style={{ '--gap': '10px', alignItems: 'flex-start' }}><h3>Download backup</h3><p className="sub">Export all products, orders, content and settings as a JSON file.</p><button type="button" className="btn btn-line" onClick={() => { download('ffil-backup.json', 'application/json', JSON.stringify(db, null, 2)); toast('Backup downloaded'); }}>Download backup</button></div>
          <div className="card-a pad stack" style={{ '--gap': '10px', alignItems: 'flex-start' }}>
            <h3>Restore content</h3>
            <p className="sub">Replace products, categories, news, pages, menu and settings from a backup file. Orders, enquiries, dealers and users are not changed.</p>
            <FileButton label="Choose backup file" className="btn btn-line" accept="application/json,.json" onFile={f => f.text().then(t => ask('Replace website content?', `Content will be replaced by ${f.name}.`, 'Replace', () => restore(t)))} />
          </div>
          {legacy && (
            <div className="card-a pad stack" style={{ '--gap': '10px', alignItems: 'flex-start' }}>
              <h3>Edits saved in this browser</h3>
              <p className="sub">Content you edited before the server existed is still stored in this browser. Copy it to the server to keep it.</p>
              <button type="button" className="btn btn-line" onClick={() => ask('Copy browser edits to the server?', 'Website content on the server will be replaced by the copy in this browser.', 'Copy', () => restore(legacy))}>Copy to server</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
