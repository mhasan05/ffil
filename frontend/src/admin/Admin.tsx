import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import { refresh, signOut } from '../api';
import type { Area } from '../api/types';
import { useDb } from '../api/store';
import { useSeo } from '../components/layout';
import { Modal } from '../components/ui';
import { errorText, initials } from '../lib/format';
import '../styles/admin.css';
import { Login, SetPassword } from './Login';
import { AdminContext, type AdminTools } from './kit';
import { Categories, ProductEditor, Products } from './screens/catalogue';
import { ArticleEditor, Enquiries, MediaLibrary, NewsList } from './screens/content';
import { PageBuilder, Pages } from './screens/pages';
import { Customers, Dashboard, Dealers, OrderDetail, Orders } from './screens/sales';
import { Settings, Users } from './screens/system';
import { Applications, JobEditor, Jobs } from './screens/careers';

export default function Admin() {
  const signed = !!useDb().me;
  return (
    <div className="adm">
      <Routes>
        <Route path="login" element={signed ? <Navigate to="/admin" replace /> : <Login />} />
        <Route path="set-password" element={<SetPassword />} />
        <Route element={signed ? <Shell /> : <Navigate to="/admin/login" replace />}>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<Need area="orders"><Orders /></Need>} />
          <Route path="orders/:no" element={<Need area="orders"><OrderDetail /></Need>} />
          <Route path="customers" element={<Need area="orders"><Customers /></Need>} />
          <Route path="dealers" element={<Need area="dealers"><Dealers /></Need>} />
          <Route path="products" element={<Need area="catalogue"><Products /></Need>} />
          <Route path="products/:id" element={<Need area="catalogue"><ProductEditor /></Need>} />
          <Route path="categories" element={<Need area="catalogue"><Categories /></Need>} />
          <Route path="pages" element={<Need area="content"><Pages /></Need>} />
          <Route path="pages/:id" element={<Need area="content"><PageBuilder /></Need>} />
          <Route path="news" element={<Need area="content"><NewsList /></Need>} />
          <Route path="news/:id" element={<Need area="content"><ArticleEditor /></Need>} />
          <Route path="media" element={<Need area="content"><MediaLibrary /></Need>} />
          <Route path="enquiries" element={<Need area="enquiries"><Enquiries /></Need>} />
          <Route path="careers" element={<Need area="careers"><Jobs /></Need>} />
          <Route path="careers/applications" element={<Need area="careers"><Applications /></Need>} />
          <Route path="careers/:id" element={<Need area="careers"><JobEditor /></Need>} />
          <Route path="users" element={<Need area="system"><Users /></Need>} />
          <Route path="settings" element={<Need area="system"><Settings /></Need>} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </div>
  );
}

/** The server enforces roles; this only avoids showing screens that would be empty. */
function Need({ area, children }: { area: Area; children: ReactNode }) {
  return useDb().me?.areas.includes(area) ? children : <p className="none card-a">Your role does not include this area.</p>;
}

const TITLES: Record<string, string> = { orders: 'Orders', customers: 'Customers', dealers: 'Dealers', products: 'Products', categories: 'Categories', pages: 'Pages', news: 'News & Updates', media: 'Media Library', enquiries: 'Enquiries', users: 'Users & Roles', settings: 'Settings', careers: 'Careers' };

function Shell() {
  const db = useDb();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [side, setSide] = useState(false);
  const [bell, setBell] = useState(false);
  const [gq, setGq] = useState('');
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; text: string; yes: string; fn: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => { setSide(false); setBell(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // New orders and enquiries appear without reloading.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') void refresh(); };
    const every = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', check); };
  }, []);

  const showToast = useCallback((msg: string, err?: boolean) => {
    clearTimeout(timer.current);
    setToast({ msg, err });
    timer.current = setTimeout(() => setToast(null), err ? 5000 : 2400);
  }, []);
  const tools: AdminTools = {
    toast: showToast,
    ask: (title, text, yes, fn) => setConfirm({ title, text, yes, fn }),
    run: async (job, done) => {
      try { await job; if (done) showToast(done); return true; } catch (e) { showToast(errorText(e), true); return false; }
    },
  };

  const me = db.me!;
  const may = (a: Area) => me.areas.includes(a);
  const low = !may('catalogue') ? [] : db.products.filter(p => p.stock < db.settings.notify.lowStockAt);
  const pending = db.orders.filter(o => o.status === 'Pending');
  const fresh = db.enquiries.filter(e => e.status === 'New');
  const all: [string, [string, string, Area | null, number?][]][] = [
    ['OVERVIEW', [['', 'Dashboard', null]]],
    ['SALES', [['orders', 'Orders', 'orders', pending.length], ['customers', 'Customers', 'orders'], ['dealers', 'Dealers', 'dealers', db.dealers.filter(d => d.status === 'Pending').length]]],
    ['CATALOGUE', [['products', 'Products', 'catalogue', low.length], ['categories', 'Categories', 'catalogue']]],
    ['WEBSITE', [['pages', 'Pages', 'content'], ['news', 'News & Updates', 'content'], ['media', 'Media Library', 'content']]],
    ['INBOX', [['enquiries', 'Enquiries', 'enquiries', fresh.length]]],
    ['PEOPLE', [['careers', 'Careers', 'careers', db.applications.filter(a => a.status === 'New').length]]],
    ['SYSTEM', [['users', 'Users & Roles', 'system'], ['settings', 'Settings', 'system']]],
  ];
  const groups = all.map(([label, items]) => [label, items.filter(x => !x[2] || may(x[2]))] as const).filter(g => g[1].length);
  const notifs = [
    ...pending.slice(0, 3).map(o => ({ text: `New order ${o.no} from ${o.name}`, time: o.date, color: 'var(--green)', to: '/admin/orders/' + o.no })),
    ...fresh.slice(0, 2).map(e => ({ text: 'Enquiry: ' + e.subject, time: e.date, color: 'var(--navy)', to: '/admin/enquiries?id=' + e.id })),
    ...db.applications.filter(a => a.status === 'New').slice(0, 2).map(a => ({ text: `Application: ${a.name} for ${a.jobTitle}`, time: a.date, color: 'var(--green)', to: '/admin/careers/applications?id=' + a.id })),
    ...low.slice(0, 2).map(p => ({ text: `Low stock: ${p.name} (${p.stock} bags)`, time: 'Inventory', color: 'var(--red)', to: '/admin/products?tab=low' })),
  ];

  const [, , area = '', sub] = pathname.split('/');
  const parent = TITLES[area];
  const title = !parent ? 'Dashboard'
    : !sub ? parent
    : area === 'orders' ? 'Order Details'
    : area === 'products' ? (sub === 'new' ? 'Add Product' : 'Edit Product')
    : area === 'news' ? (sub === 'new' ? 'New Article' : 'Edit Article')
    : area === 'careers' ? (sub === 'applications' ? 'Applications' : sub === 'new' ? 'New Position' : 'Edit Position')
    : db.pages.find(p => p.id === sub)?.title ?? 'Edit Page';
  useSeo(title + ' | FFIL Admin', '', { noindex: true });

  const search = (e: FormEvent) => {
    e.preventDefault();
    const q = gq.trim();
    if (!q) return;
    const isOrder = /^ff-?\d/i.test(q) || db.orders.some(o => o.name.toLowerCase().includes(q.toLowerCase()));
    setGq('');
    nav(`/admin/${isOrder && may('orders') ? 'orders' : 'products'}?q=${encodeURIComponent(q)}`);
  };

  return (
    <AdminContext.Provider value={tools}>
      <div className="shell">
        <aside className={'side' + (side ? ' open' : '')}>
          <div className="side-brand"><span><img src="/assets/ffil-symbol.png" alt="" /></span><span><b>FFIL Admin</b><small>Foster Feed Industries</small></span></div>
          <nav aria-label="Admin">
            {groups.map(([label, items]) => [
              <span key={label}>{label}</span>,
              ...items.map(([path, text, , n]) => <NavLink key={path} to={'/admin' + (path && '/' + path)} end={!path} onClick={() => setSide(false)}><span>{text}</span>{!!n && <em>{n}</em>}</NavLink>),
            ])}
          </nav>
          <div className="side-me"><span className="avatar">{initials(me.name)}</span><span><b>{me.name}</b><small>{me.role}</small></span><button type="button" onClick={() => void signOut()}>Sign out</button></div>
        </aside>
        {side && <div className="veil" onClick={() => setSide(false)} />}

        <div className="body-a">
          <header className="top">
            <button type="button" className="side-btn" aria-label="Menu" aria-expanded={side} onClick={() => setSide(true)}><span /><span /><span /></button>
            <div className="ttl"><span>FFIL Admin{sub && parent ? ' / ' + parent : ''}</span><h1>{title}</h1></div>
            <form onSubmit={search} style={{ display: 'contents' }}><input className="inp" aria-label="Search orders and products" placeholder="Search orders, products…" value={gq} onChange={e => setGq(e.target.value)} /></form>
            <Link to="/" target="_blank" className="btn btn-line"><span><span className="long">View site</span><span className="short">Site</span> ↗</span></Link>
            <button type="button" className="bell" aria-label={`Notifications (${notifs.length})`} aria-expanded={bell} onClick={() => setBell(!bell)}><i />{notifs.length > 0 && <em>{notifs.length}</em>}</button>
            {bell && (
              <div className="notifs">
                <h3>Notifications</h3>
                {notifs.length === 0 && <p className="none">You're all caught up.</p>}
                {notifs.map((x, i) => <Link key={i} to={x.to} onClick={() => setBell(false)}><i style={{ background: x.color }} /><span>{x.text}<small>{x.time}</small></span></Link>)}
              </div>
            )}
          </header>
          <main className="main-a"><Outlet /></main>
        </div>
      </div>

      {confirm && (
        <Modal label={confirm.title} width={420} onClose={() => setConfirm(null)}>
          <span className="warn-dot" aria-hidden="true">!</span>
          <h3>{confirm.title}</h3>
          <p className="sub">{confirm.text}</p>
          <div className="acts" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-line" onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className="btn btn-red" onClick={() => { const { fn } = confirm; setConfirm(null); fn(); }}>{confirm.yes}</button>
          </div>
        </Modal>
      )}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')} role="status"><i>{toast.err ? '!' : '✓'}</i>{toast.msg}</div>}
    </AdminContext.Provider>
  );
}
