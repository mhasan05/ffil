import { Link, useParams } from 'react-router';
import { setDealerStatus, setOrderStatus } from '../../api';
import { useDb } from '../../api/store';
import type { Area, Order, OrderStatus } from '../../api/types';
import { download } from '../../lib/files';
import { initials, taka, telHref, today } from '../../lib/format';
import { Badge, Search, Table, Tabs, statusColor, useAdmin, useParam } from '../kit';

const FLOW: OrderStatus[] = ['Pending', 'Confirmed', 'Dispatched', 'Delivered'];
const STATUSES: OrderStatus[] = [...FLOW, 'Cancelled'];
const monthName = (ym: string, style: 'short' | 'long') => new Date(ym + '-01T00:00:00').toLocaleDateString('en-US', { month: style });
const prevMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

export function Dashboard() {
  const db = useDb();
  const { lowStockAt } = db.settings.notify;
  const live = db.orders.filter(o => o.status !== 'Cancelled');

  // The last 12 months, ending with the current one.
  const inMonth = (m: string) => live.filter(o => o.date.startsWith(m));
  const months = [today().slice(0, 7)];
  while (months.length < 12) months.unshift(prevMonth(months[0]));
  const bars = months.map(month => ({ month, lakh: inMonth(month).reduce((a, o) => a + o.total, 0) / 100000 }));
  const max = Math.max(...bars.map(b => b.lakh), 1);
  const now = bars[11];
  const prev = bars[10];
  const change = prev.lakh ? ((now.lakh - prev.lakh) / prev.lakh) * 100 : 0;
  const orderChange = inMonth(now.month).length - inMonth(prev.month).length;
  const signed = (n: number, d = 0) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(d);

  const catOf = new Map(db.products.map(p => [p.id, p.cat]));
  const cats = db.categories.map(c => ({ ...c, v: live.reduce((a, o) => a + o.items.filter(i => catOf.get(i.id) === c.id).reduce((b, i) => b + i.qty * i.price, 0), 0) })).filter(c => c.v > 0);
  const total = cats.reduce((a, c) => a + c.v, 0) || 1;
  const low = db.products.filter(p => p.stock < lowStockAt);
  const pending = db.orders.filter(o => o.status === 'Pending').length;
  const hour = new Date().getHours();
  const label = monthName(now.month, 'long');
  const before = monthName(prev.month, 'short');
  const may = (a: Area) => !!db.me?.areas.includes(a);

  return (
    <div className="stack" style={{ '--gap': '20px' }}>
      <div className="stack" style={{ '--gap': '12px' }}>
        <p className="sub" style={{ fontSize: 15 }}>Good {hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, <strong style={{ color: 'var(--ink)' }}>{db.me?.name}</strong>. Here's what's happening today.</p>
        <div className="acts quick">
          {may('catalogue') && <Link to="/admin/products/new">+ Add product</Link>}{may('content') && <Link to="/admin/news/new">+ Write news</Link>}{may('content') && <Link to="/admin/pages/home">+ Edit homepage</Link>}{may('dealers') && <Link to="/admin/dealers">+ Review dealers</Link>}
        </div>
      </div>
      <div className="grid" style={{ '--min': '220px' }}>
        {may('orders') && <>
        <div className="card-a kpi"><span>Revenue · {label}</span><b>৳{now.lakh.toFixed(1)}L</b><em className={change >= 0 ? 'up' : ''}>{prev.lakh ? `${signed(change, 1)}% vs ${before}` : `No sales in ${before}`}</em></div>
        <div className="card-a kpi"><span>Orders · {label}</span><b>{inMonth(now.month).length}</b><em className={orderChange >= 0 ? 'up' : ''}>{signed(orderChange)} vs {before}</em></div>
        <Link to="/admin/orders?tab=Pending" className="card-a kpi"><span>Pending orders</span><b>{pending}</b><em>Needs confirmation</em></Link>
        </>}
        {may('enquiries') && <Link to="/admin/enquiries" className="card-a kpi"><span>New enquiries</span><b>{db.enquiries.filter(e => e.status === 'New').length}</b><em>{may('dealers') ? `${db.dealers.filter(d => d.status === 'Pending').length} dealer applications` : 'In the inbox'}</em></Link>}
      </div>
      {may('orders') && <div className="grid stretch" style={{ '--min': '420px' }}>
        <div className="card-a pad stack" style={{ '--gap': '18px' }}>
          <div className="bar"><h3>Monthly revenue</h3><span className="faint">Last 12 months · ৳ lakh</span></div>
          <div className="bars">
            {bars.map(b => {
              const h = Math.round((b.lakh / max) * 82);
              return (
                <button key={b.month} type="button" className={b === now ? 'now' : ''} aria-label={`${monthName(b.month, 'long')}: ${b.lakh.toFixed(1)} lakh taka`} style={{ '--h': h + '%' }}>
                  <span className="tip">{monthName(b.month, 'short')} {b.month.slice(0, 4)} · ৳{b.lakh.toFixed(1)}L</span>
                  <i style={{ height: h + '%' }} /><span className="m">{monthName(b.month, 'short')[0]}<span>{monthName(b.month, 'short').slice(1)}</span></span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="card-a pad stack">
          <h3>Sales by category</h3>
          <div className="split" aria-hidden="true">{cats.map(c => <span key={c.id} title={c.name} style={{ width: (c.v / total) * 100 + '%', background: c.color }} />)}</div>
          {cats.length === 0 && <p className="sub">No sales yet.</p>}
          {cats.map(c => <div key={c.id} className="legend"><span><i style={{ background: c.color }} />{c.name}</span><span><b>{taka(c.v)}</b> <span style={{ color: 'var(--muted)' }}>· {Math.round((c.v / total) * 100)}%</span></span></div>)}
          <h3 style={{ paddingTop: 12, borderTop: '1px solid var(--line)' }}>Orders by status</h3>
          {STATUSES.map(s => { const n = db.orders.filter(o => o.status === s).length; return <div key={s} className="status-row">{s}<span><i style={{ width: (n / (db.orders.length || 1)) * 100 + '%', background: statusColor(s)[1] }} /></span><b>{n}</b></div>; })}
        </div>
      </div>}
      <div className="grid stretch" style={{ '--min': '420px' }}>
        {may('orders') && <div className="card-a clip">
          <div className="card-head"><h3>Recent orders</h3><Link to="/admin/orders" className="link-btn" style={{ fontSize: 13, textDecoration: 'none' }}>View all →</Link></div>
          <Table cols="110px minmax(0,1fr) 100px 110px" width={500} head={['Order', 'Customer', 'Total', 'Status']}>
            {db.orders.slice(0, 6).map(o => <Link key={o.no} to={'/admin/orders/' + o.no} className="tr"><span className="key">{o.no}</span><span>{o.name}<small>{o.district} · {o.date}</small></span><b style={{ fontWeight: 600 }}>{taka(o.total)}</b><Badge s={o.status} /></Link>)}
          </Table>
          {db.orders.length === 0 && <p className="none">No orders yet.</p>}
        </div>}
        <div className="card-a clip">
          <div className="card-head"><h3>Low stock</h3><span className="faint">Below {lowStockAt} bags</span></div>
          {low.length === 0 && <p className="sub" style={{ padding: 20 }}>All products are well stocked.</p>}
          {low.map(p => <Link key={p.id} to={'/admin/products/' + p.id} className="low"><span>{p.name}</span><b>{p.stock} bags</b></Link>)}
        </div>
      </div>
    </div>
  );
}

const bags = (o: Order) => o.items.reduce((a, i) => a + i.qty, 0);
const csv = (v: string | number) => {
  const s = String(v);
  // A leading = + - @ would run as a formula in Excel.
  return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

export function Orders() {
  const db = useDb();
  const { toast } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const [q, setQ] = useParam('q');
  const needle = q.trim().toLowerCase();
  const list = db.orders.filter(o => (tab === 'All' || o.status === tab) && (!needle || `${o.no} ${o.name} ${o.district} ${o.phone}`.toLowerCase().includes(needle)));
  const exportCsv = () => {
    const out = [['Order', 'Date', 'Customer', 'Phone', 'District', 'Total', 'Payment', 'Status'], ...list.map(o => [o.no, o.date, o.name, o.phone, o.district, o.total, o.pay, o.status])];
    download('ffil-orders.csv', 'text/csv;charset=utf-8', '﻿' + out.map(r => r.map(csv).join(',')).join('\r\n'));
    toast(`Exported ${list.length} orders`);
  };
  return (
    <div className="stack">
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', ...STATUSES].map(t => ({ id: t, label: t, n: t === 'All' ? db.orders.length : db.orders.filter(o => o.status === t).length }))} />
        <div className="acts"><Search value={q} onChange={setQ} placeholder="Search order, customer, district" /><button type="button" className="btn btn-line" onClick={exportCsv}>Export CSV</button></div>
      </div>
      <div className="card-a clip">
        <Table cols="110px 95px minmax(180px,1.4fr) 110px 80px 100px 130px 110px" width={1060} head={['Order', 'Date', 'Customer', 'District', 'Items', 'Total', 'Payment', 'Status']}>
          {list.map(o => (
            <Link key={o.no} to={'/admin/orders/' + o.no} className="tr">
              <span className="key">{o.no}</span><span data-l="Date">{o.date}</span><span className="wide">{o.name}<small>{o.phone} · {o.type}</small></span>
              <span data-l="District">{o.district}</span><span data-l="Items">{bags(o)} bags</span><b data-l="Total">{taka(o.total)}</b><span data-l="Payment">{o.pay}</span><Badge s={o.status} />
            </Link>
          ))}
        </Table>
        {list.length === 0 && <p className="none">No orders match your filters.</p>}
        <div className="tbl-foot"><span>{list.length} orders</span><span>Open a row to view and update</span></div>
      </div>
    </div>
  );
}

const NEXT: Partial<Record<OrderStatus, [OrderStatus, string]>> = { Pending: ['Confirmed', 'Confirm order'], Confirmed: ['Dispatched', 'Mark dispatched'], Dispatched: ['Delivered', 'Mark delivered'] };

export function OrderDetail() {
  const { no } = useParams();
  const { run, ask } = useAdmin();
  const o = useDb().orders.find(x => x.no === no);
  if (!o) return <div className="stack"><Link to="/admin/orders" className="back">← All orders</Link><p className="none card-a">This order was not found.</p></div>;
  const set = (s: OrderStatus) => run(setOrderStatus(o.no, s), `Order ${o.no} marked ${s}`);
  const at = FLOW.indexOf(o.status);
  const next = NEXT[o.status];
  return (
    <div className="stack">
      <div className="bar no-print">
        <Link to="/admin/orders" className="back">← All orders</Link>
        <div className="acts">
          <button type="button" className="btn btn-line" onClick={() => window.print()}>Print invoice</button>
          {at >= 0 && o.status !== 'Delivered' && <button type="button" className="btn btn-danger" onClick={() => ask(`Cancel order ${o.no}?`, 'This can be changed later.', 'Cancel order', () => set('Cancelled'))}>Cancel order</button>}
          {next && <button type="button" className="btn btn-green" onClick={() => set(next[0])}>{next[1]}</button>}
        </div>
      </div>
      <div className="card-a pad stack">
        <div className="bar">
          <div className="acts" style={{ width: 'auto' }}><h2 style={{ fontSize: 22, color: 'var(--navy)' }}>{o.no}</h2><Badge s={o.status} /></div>
          <label className="acts no-print sub" style={{ width: 'auto' }}>Set status<select className="inp" style={{ width: 150 }} value={o.status} onChange={e => set(e.target.value as OrderStatus)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
        </div>
        <div className={'track-a' + (o.status === 'Cancelled' ? ' off' : '')}>{FLOW.map((s, i) => <span key={s} className={i <= at ? 'on' : ''}>{s}</span>)}</div>
      </div>
      <div className="grid" style={{ '--min': '380px' }}>
        <div className="card-a clip">
          <div className="card-head"><h3>Items</h3></div>
          {o.items.map(l => <div key={l.id + l.pack} className="od-line"><span><b style={{ fontWeight: 600 }}>{l.name}</b><small>{l.pack} bag</small></span><span>× {l.qty}</span><span className="u" style={{ color: 'var(--muted)' }}>{taka(l.price)}</span><span>{taka(l.qty * l.price)}</span></div>)}
          <div className="od-sum">
            <div>Subtotal<span>{taka(o.sub)}</span></div>
            <div>Delivery<span>{o.fee ? taka(o.fee) : 'Free'}</span></div>
            <div className="t">Total<span>{taka(o.total)}</span></div>
          </div>
        </div>
        <div className="stack">
          <div className="card-a pad stack" style={{ '--gap': '10px', fontSize: 14, overflowWrap: 'anywhere' }}>
            <h3>Customer</h3>
            <span><b style={{ fontWeight: 600 }}>{o.name}</b> <span style={{ color: 'var(--faint)' }}>· {o.type}</span></span>
            {o.business && <span>{o.business}</span>}
            <a href={telHref(o.phone)} style={{ fontWeight: 600 }}>{o.phone}</a>
            <span>{o.address}, {o.district}</span>
            <div className="stack" style={{ '--gap': '6px', paddingTop: 10, borderTop: '1px solid var(--line)', color: 'var(--muted)' }}>
              <span>Payment: <strong style={{ color: 'var(--ink)' }}>{o.pay}</strong></span><span>Placed: <strong style={{ color: 'var(--ink)' }}>{o.date}</strong></span><span>Note: <span style={{ color: 'var(--ink)' }}>{o.note || '—'}</span></span>
            </div>
          </div>
          <div className="card-a pad stack no-print" style={{ '--gap': '12px' }}>
            <h3>Activity</h3>
            {o.log.map((g, i) => <div key={i} className="log"><i /><span>{g.s}<small>{g.t}</small></span></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Customers() {
  const db = useDb();
  const [q, setQ] = useParam('q');
  const map = new Map<string, { name: string; phone: string; district: string; type: string; n: number; spent: number; last: string }>();
  for (const o of db.orders) {
    const key = o.name.trim().toLowerCase();
    const c = map.get(key) ?? { name: o.name, phone: o.phone, district: o.district, type: o.type, n: 0, spent: 0, last: o.date };
    c.n++;
    if (o.status !== 'Cancelled') c.spent += o.total;
    if (o.date > c.last) c.last = o.date;
    map.set(key, c);
  }
  const needle = q.trim().toLowerCase();
  const list = [...map.values()].filter(c => !needle || `${c.name} ${c.phone} ${c.district}`.toLowerCase().includes(needle)).sort((a, b) => b.spent - a.spent);
  return (
    <div className="stack">
      <div className="bar"><span className="sub">{list.length} customers from website orders</span><Search value={q} onChange={setQ} placeholder="Search name, phone, district" /></div>
      <div className="card-a clip">
        <Table cols="minmax(200px,1.6fr) 130px 120px 110px 70px 120px 110px" width={960} head={['Customer', 'Phone', 'District', 'Type', 'Orders', 'Total spent', '']}>
          {list.map(c => (
            <div key={c.name} className="tr">
              <span className="wide two"><span className="avatar">{initials(c.name)}</span><span><b>{c.name}</b><small>Last order {c.last}</small></span></span>
              <span data-l="Phone"><a href={telHref(c.phone)} style={{ color: 'inherit', textDecoration: 'none' }}>{c.phone}</a></span><span data-l="District">{c.district}</span><span data-l="Type">{c.type}</span><span data-l="Orders">{c.n}</span><b data-l="Total spent">{taka(c.spent)}</b>
              <Link to={'/admin/orders?q=' + encodeURIComponent(c.name)} className="link-btn" style={{ fontSize: 13, textDecoration: 'none' }}>View orders</Link>
            </div>
          ))}
        </Table>
        {list.length === 0 && <p className="none">No customers match.</p>}
      </div>
    </div>
  );
}

export function Dealers() {
  const db = useDb();
  const { run, ask } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const [q, setQ] = useParam('q');
  const needle = q.trim().toLowerCase();
  const list = db.dealers.filter(d => (tab === 'All' || d.status === tab) && (!needle || `${d.biz} ${d.name} ${d.district}`.toLowerCase().includes(needle)));
  return (
    <div className="stack">
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', 'Pending', 'Approved', 'Rejected'].map(t => ({ id: t, label: t, n: t === 'All' ? db.dealers.length : db.dealers.filter(d => d.status === t).length }))} />
        <Search value={q} onChange={setQ} placeholder="Search business, name, district" />
      </div>
      <div className="grid fill stretch" style={{ '--min': '300px' }}>
        {list.map(d => (
          <div key={d.id} className="card-a pad stack" style={{ '--gap': '12px' }}>
            <div className="bar" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}><div style={{ minWidth: 0 }}><h3 style={{ fontSize: 17 }}>{d.biz}</h3><span className="sub" style={{ fontSize: 13 }}>{d.name} · {d.district}</span></div><Badge s={d.status} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13, fontWeight: 600 }}>
              {[['Phone', d.phone], ['Expected volume', d.volume], ['Applied', d.date], ['ID', d.id]].map(([k, v]) => <span key={k} style={{ overflowWrap: 'anywhere' }}><span className="faint" style={{ display: 'block', fontWeight: 400 }}>{k}</span>{v}</span>)}
            </div>
            {d.status === 'Pending' && (
              <div className="acts" style={{ paddingTop: 10, borderTop: '1px solid var(--line)', marginTop: 'auto' }}>
                <button type="button" className="btn btn-green" style={{ flex: 1 }} onClick={() => run(setDealerStatus(d.id, 'Approved'), 'Dealer approved')}>Approve</button>
                <button type="button" className="btn btn-danger" style={{ flex: 1 }} onClick={() => ask(`Reject ${d.biz}?`, 'The application will be marked as rejected.', 'Reject', () => run(setDealerStatus(d.id, 'Rejected'), 'Dealer rejected'))}>Reject</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {list.length === 0 && <p className="none card-a">No dealers match.</p>}
    </div>
  );
}
