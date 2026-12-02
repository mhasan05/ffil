/** Products, product category and product details. */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { sendEnquiry } from '../api';
import { orderNow } from '../api/cart';
import { photo } from '../api/catalogue';
import { activeCategories, categoryOf, tint, visibleProducts } from '../api/selectors';
import { useDb } from '../api/store';
import type { Product } from '../api/types';
import { CtaBand, PageHero, useSeo } from '../components/layout';
import { CategoryCard, Eyebrow, FeedPack, Field, Modal, Pager, ProductCard } from '../components/ui';
import { digits, errorText, sized, taka, telHref } from '../lib/format';
import NotFound from './NotFound';

export function Catalogue({ perPage }: { perPage: number }) {
  const db = useDb();
  const [params, setParams] = useSearchParams();
  const all = visibleProducts(db);
  const cats = activeCategories(db);
  const cat = cats.some(c => c.id === params.get('c')) ? params.get('c')! : 'all';
  const q = params.get('q') ?? '';
  const set = (changes: Record<string, string>) => setParams(p => {
    Object.entries(changes).forEach(([k, v]) => (v && v !== 'all' ? p.set(k, v) : p.delete(k)));
    return p;
  }, { replace: true, preventScrollReset: true });

  const needle = q.trim().toLowerCase();
  const found = all.filter(p => (cat === 'all' || p.cat === cat) && (!needle || `${p.name} ${categoryOf(db, p.cat).name} ${p.code}`.toLowerCase().includes(needle)));
  const pages = Math.max(1, Math.ceil(found.length / perPage));
  const page = Math.min(Math.max(1, Number(params.get('page')) || 1), pages);
  const items = found.slice((page - 1) * perPage, page * perPage);
  const tabs = [{ id: 'all', name: 'All Products' }, ...cats];
  const go = (n: number) => { set({ page: n === 1 ? '' : String(n) }); document.getElementById('catalogue')?.scrollIntoView(); };

  return (
      <section id="catalogue" className="sec" style={{ paddingTop: 'clamp(40px, 6vw, 72px)', scrollMarginTop: 70 }}>
        <div className="wrap stack" style={{ '--gap': '32px' }}>
          <div className="filter-bar">
            <div className="pills scroll">
              {tabs.map(t => (
                <button key={t.id} type="button" className={t.id === cat ? 'on' : ''} aria-pressed={t.id === cat} onClick={() => set({ c: t.id, page: '' })}>
                  {t.name}<small>{t.id === 'all' ? all.length : all.filter(p => p.cat === t.id).length}</small>
                </button>
              ))}
            </div>
            <div className="search"><input type="search" aria-label="Search products" placeholder="Search products…" value={q} onChange={e => set({ q: e.target.value, page: '' })} /></div>
          </div>
          <div className="spread meta" style={{ fontSize: 14, gap: 8 }}>
            <span>Showing <strong style={{ color: 'var(--ink)' }}>{items.length}</strong> of {found.length} products</span>
            <span>Category: <strong style={{ color: 'var(--navy)' }}>{tabs.find(t => t.id === cat)!.name}</strong></span>
          </div>
          {found.length === 0 && (
            <div className="empty">
              <h3>{q ? `No products match “${q}”` : 'No products here yet'}</h3>
              <p>Try another name or browse all categories.</p>
              <button type="button" className="btn btn-green" style={{ minHeight: 44 }} onClick={() => set({ q: '', c: '', page: '' })}>Clear search</button>
            </div>
          )}
          <div className="cols fill">{items.map(p => <ProductCard key={p.id} p={p} variant="catalogue" />)}</div>
          <Pager page={page} pages={pages} go={go} />
        </div>
      </section>
  );
}

export function CategoryPage() {
  const db = useDb();
  const { id } = useParams();
  const { content } = db.settings;
  const cat = activeCategories(db).find(c => c.id === id);
  useSeo((cat?.name ?? 'Category') + ' | Foster Feed Industries Ltd.', cat?.short, { noindex: !cat, image: cat?.img });
  if (!cat) return <NotFound />;
  const items = visibleProducts(db).filter(p => p.cat === cat.id);
  const related = activeCategories(db).filter(c => c.id !== cat.id);
  return (
    <>
      <PageHero eyebrow="Product Category" title={cat.name} desc={cat.short} img={cat.img} crumb={cat.name} parent={['Products', '/products']} />
      <section style={{ paddingTop: 'clamp(56px, 7vw, 88px)' }}>
        <div className="wrap cols start" style={{ '--min': '380px', '--gap': 'clamp(24px, 5vw, 64px)' }}>
          <div className="stack" style={{ '--gap': '18px' }}><Eyebrow>About this range</Eyebrow><h2 className="h2 sm">{cat.name} by FFIL</h2></div>
          <div className="stack" style={{ '--gap': '20px' }}>
            <p className="lead dark">{cat.desc}</p>
            <div className="btn-row cat-facts" style={{ gap: 28 }}>
              <div><b>{items.length}</b>Products</div>
              <div><b>{new Set(items.map(p => p.form.split(' ')[0])).size}</b>Feed forms</div>
            </div>
          </div>
        </div>
      </section>
      <section className="sec" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <div className="wrap cols fill">{items.map(p => <ProductCard key={p.id} p={p} variant="stage" />)}</div>
      </section>
      {related.length > 0 && (
        <section className="sec tint" style={{ borderBottom: 0 }}>
          <div className="wrap stack" style={{ '--gap': '32px' }}>
            <h2 className="h2 xs">Other Categories</h2>
            <div className="cols" style={{ '--min': '300px' }}>{related.map(c => <CategoryCard key={c.id} c={c} small />)}</div>
          </div>
        </section>
      )}
      <CtaBand title={content.categoryCtaTitle} text={content.categoryCtaText} />
    </>
  );
}

export function ProductPage() {
  const { id } = useParams();
  const p = visibleProducts(useDb()).find(x => x.id === id);
  return p ? <ProductView key={p.id} p={p} /> : <NotFound />;
}

const TABS = [['desc', 'Description'], ['specs', 'Specifications'], ['nut', 'Nutritional Information'], ['feed', 'Feeding Guidelines']] as const;

function ProductView({ p }: { p: Product }) {
  const db = useDb();
  const nav = useNavigate();
  const { company, content, order } = db.settings;
  const cat = categoryOf(db, p.cat);
  const [view, setView] = useState(0);
  const [packIdx, setPackIdx] = useState(0);
  const [qtyText, setQtyText] = useState('1');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('desc');
  const [modal, setModal] = useState(false);
  useSeo(`${p.name} — ${cat.name} | Foster Feed Industries Ltd.`, p.overview || p.short, { image: p.image });

  const pack = p.packs[packIdx] ?? p.packs[0];
  const qty = Math.min(999, Math.max(1, parseInt(qtyText) || 1));
  const photos = ['', cat.img ? sized(cat.img, 1400) : photo('farm1', 1400), photo('warehouse', 1000)];
  const catHref = '/products/category/' + cat.id;
  const related = visibleProducts(db).filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  const specs: [string, string][] = [['Product code', p.code], ['Category', cat.name], ['Feed form', p.form], ['Recommended stage', p.stage], ['Pack sizes', p.packs.map(k => k.size).join(', ')], ...(p.shelfLife ? [['Shelf life', p.shelfLife] as [string, string]] : []), ...(p.storage ? [['Storage', p.storage] as [string, string]] : [])];
  const buy = () => { orderNow({ id: p.id, pack: pack.size, qty }); nav('/order'); };

  return (
    <>
      <div className="crumb-bar"><nav className="wrap crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span>/</span><Link to="/products">Products</Link><span>/</span><Link to={catHref}>{cat.name}</Link><span>/</span><b>{p.name}</b>
      </nav></div>

      <section className="prod" style={{ padding: 'clamp(28px, 5vw, 64px) 0 clamp(56px, 7vw, 88px)' }}>
        <div className="wrap cols start" style={{ '--min': '400px', '--gap': 'clamp(32px, 5vw, 64px)' }}>
          <div className="stack" style={{ '--gap': '14px' }}>
            <div className="shot-main">{view === 0 ? <FeedPack product={p} pack={pack.size} /> : <img src={photos[view]} alt="" />}</div>
            <div className="thumbs">
              {photos.map((src, i) => (
                <button key={i} type="button" className={view === i ? 'on' : ''} aria-label={i === 0 ? 'Show pack' : 'Show photo ' + i} style={{ background: tint(cat.color) }} onClick={() => setView(i)}>
                  {i > 0 ? <img src={src} alt="" /> : p.image ? <img src={p.image} alt="" /> : <span className="mini-bag" style={{ borderColor: cat.color }} />}
                </button>
              ))}
            </div>
          </div>

          <div className="stack">
            <div className="meta"><Link to={catHref} className="prod-tag" style={{ background: cat.color }}>{cat.name}</Link><span>Code: {p.code}</span></div>
            <h1>{p.name}</h1>
            <p className="lead dark">{p.overview}</p>
            <div className="facts"><div>Feed form<b>{p.form}</b></div><div>Recommended stage<b>{p.stage}</b></div></div>
            {p.benefits.some(Boolean) && (
              <div className="stack" style={{ '--gap': '10px' }}><h3>Key Benefits</h3>{p.benefits.filter(Boolean).map((b, i) => <div key={i} className="check">{b}</div>)}</div>
            )}
            <div className="stack" style={{ '--gap': '10px' }}>
              <h3>Pack Size</h3>
              <div className="opts">{p.packs.map((k, i) => <button key={k.size} type="button" className={k === pack ? 'on' : ''} aria-pressed={k === pack} onClick={() => setPackIdx(i)}>{k.size}</button>)}</div>
            </div>
            <div className="buy">
              <div className="spread" style={{ gap: 16 }}>
                <div className="price">Price per bag ({pack.size})<b>{taka(pack.price)}</b></div>
                <div className="price end">Subtotal<b>{taka(pack.price * qty)}</b></div>
              </div>
              <div className="btn-row">
                <div className="qty">
                  <button type="button" aria-label="Decrease" onClick={() => setQtyText(String(Math.max(1, qty - 1)))}>−</button>
                  <input aria-label="Quantity" inputMode="numeric" value={qtyText} onChange={e => setQtyText(digits(e.target.value).slice(0, 3))} onBlur={() => setQtyText(String(qty))} />
                  <button type="button" aria-label="Increase" onClick={() => setQtyText(String(Math.min(999, qty + 1)))}>+</button>
                </div>
                {order.enabled
                  ? <button type="button" className="btn btn-green" onClick={buy}>Order Now →</button>
                  : <a className="btn btn-green" href={telHref(company.phone)}>Call to order</a>}
              </div>
              <div className="perks">{order.cod && <span>Cash on delivery available</span>}{content.perks.map(x => <span key={x}>{x}</span>)}</div>
            </div>
            <div className="meta" style={{ fontSize: 14, gap: 16 }}>
              <button type="button" className="text-link" onClick={() => setModal(true)}>Request product information</button><i /><span>Questions? Call <a href={telHref(company.phone)} style={{ color: 'inherit' }}>{company.phone}</a></span>
            </div>
          </div>
        </div>
      </section>

      <section className="sec flush">
        <div className="wrap">
          <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
          <div style={{ paddingTop: 36 }} role="tabpanel">
            {tab === 'desc' && (
              <div className="cols" style={{ '--min': '360px', '--gap': '40px' }}>
                <div className="stack copy dark" style={{ '--gap': '16px' }}>
                  <h3 style={{ fontSize: 22, color: 'var(--navy)' }}>Product Description</h3>
                  <p>{p.overview}</p>
                  <p>{p.short} {content.productNote}</p>
                  {content.usageNote && <p>{content.usageNote}</p>}
                </div>
                <img className="photo" style={{ aspectRatio: '4/3', borderRadius: 16 }} src={photos[1]} alt="" />
              </div>
            )}
            {tab === 'specs' && <div className="rows">{specs.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>}
            {tab === 'nut' && <><div className="nut">{p.nutrition.map(r => <div key={r.k}><b>{r.v}</b>{r.k}</div>)}</div><p style={{ marginTop: 16, fontSize: 13, color: 'var(--muted)' }}>{content.analysisNote}</p></>}
            {tab === 'feed' && (
              <div className="stack" style={{ '--gap': '16px', maxWidth: 760 }}>
                <div className="rows even"><div className="head"><span>Stage / Age</span><b>Recommended amount</b></div>{p.feeding.map(r => <div key={r.k}><span>{r.k}</span><b>{r.v}</b></div>)}</div>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--muted)' }}>{content.feedingNote}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="sec tint" style={{ borderBottom: 0 }}>
          <div className="wrap stack" style={{ '--gap': '32px' }}>
            <div className="spread"><h2 className="h2 xs">Related Products</h2><Link to={catHref} className="more">All {cat.name} →</Link></div>
            <div className="cols fill" style={{ '--min': '250px' }}>{related.map(r => <ProductCard key={r.id} p={r} variant="mini" />)}</div>
          </div>
        </section>
      )}
      <CtaBand title={content.productCtaTitle} text={content.productCtaText} />
      {modal && <InfoRequest product={p} pack={pack.size} onClose={() => setModal(false)} />}
    </>
  );
}

function InfoRequest({ product, pack, onClose }: { product: Product; pack: string; onClose: () => void }) {
  const [f, setF] = useState({ name: '', phone: '', message: '' });
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [fail, setFail] = useState('');
  const badName = !f.name.trim();
  const badPhone = digits(f.phone).length < 10;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (badName || badPhone || state === 'busy') return;
    setState('busy');
    setFail('');
    try {
      await sendEnquiry({ type: 'Product Information', name: f.name.trim(), phone: f.phone.trim(), email: '', subject: `${product.name} (${pack})`, message: f.message.trim() || `Please send information about ${product.name} (${pack}).` });
      setState('sent');
    } catch (err) { setFail(errorText(err)); setState('idle'); }
  };
  return (
    <Modal label="Request product information" onClose={onClose}>
      <div className="modal-head">
        <div><h3>Request Product Information</h3>{product.name} · {pack}</div>
        <button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      {state === 'sent' ? (
        <div className="done">
          <span className="tick">✓</span><h3>Request received</h3>
          <p>Thank you, {f.name}. Our team will contact you within one working day with details for {product.name}.</p>
          <button type="button" className="btn btn-green" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="modal-form" noValidate onSubmit={submit}>
          {fail && <div className="alert" role="alert"><b>!</b>{fail}</div>}
          <Field label="Full Name *" error={tried && badName && 'Please enter your name.'}><input autoComplete="name" placeholder="Your name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Phone Number *" error={tried && badPhone && 'Please enter a valid phone number.'}><input type="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Message"><textarea placeholder="Farm size, quantity needed, district…" value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
          <button className="btn btn-green" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send Request'}</button>
        </form>
      )}
    </Modal>
  );
}
