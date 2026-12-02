import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { deliveryFee, placeOrder } from '../api';
import { setCart, useCart } from '../api/cart';
import { categoryOf, tint, visibleProducts } from '../api/selectors';
import { useDb } from '../api/store';
import type { BuyerType, Order as PlacedOrder } from '../api/types';
import { useSeo } from '../components/layout';
import { Field, Trap } from '../components/ui';
import { digits, errorText, longDate, taka, telHref } from '../lib/format';

const BUYERS: BuyerType[] = ['Farmer', 'Dealer', 'Wholesale buyer'];
const STEPS = ['Cart', 'Delivery', 'Payment'];

export default function Order() {
  const db = useDb();
  useSeo(db.pages.find(p => p.id === 'order')?.seoTitle || 'Your Order', '', { noindex: true });
  const cart = useCart();
  const { order: rules, company, content } = db.settings;
  const [step, setStep] = useState(1);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const [done, setDone] = useState<PlacedOrder | null>(null);
  const [buyer, setBuyer] = useState<BuyerType>('Farmer');
  const [pay, setPay] = useState('');
  const [agree, setAgree] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', business: '', district: '', address: '', note: '' });
  const top = useRef<HTMLDivElement>(null);
  // One id per checkout: if the network drops and the customer retries, the server still makes one order.
  const requestId = useRef('');
  const [website, setWebsite] = useState('');

  const products = visibleProducts(db);
  const lines = cart.flatMap(x => {
    const p = products.find(q => q.id === x.id);
    const pack = p?.packs.find(k => k.size === x.pack);
    return p && pack ? [{ ...x, p, unit: pack.price, total: pack.price * x.qty }] : [];
  });
  const sub = lines.reduce((a, l) => a + l.total, 0);
  const fee = deliveryFee(sub);
  const payments = [
    rules.cod && ['Cash on Delivery', 'Pay the driver when your feed arrives'],
    rules.bkash && ['bKash / Nagad', 'We send a payment request after confirming your order'],
    rules.bank && ['Bank Transfer', 'For dealers and bulk orders — details shared by our team'],
  ].filter((x): x is string[] => !!x);
  const payLabel = payments.some(p => p[0] === pay) ? pay : payments[0]?.[0] ?? '';

  const bad = {
    name: !f.name.trim() && 'Name is required.',
    phone: digits(f.phone).length < 11 && 'Enter a valid 11-digit phone number.',
    district: !f.district && 'Please select a district.',
    address: f.address.trim().length < 5 && 'Please enter a delivery address.',
  };
  const err = (k: keyof typeof bad) => tried && bad[k];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setQty = (id: string, pack: string, qty: number) => setCart(cart.map(x => (x.id === id && x.pack === pack ? { ...x, qty: Math.min(999, qty) } : x)).filter(x => x.qty > 0));
  const goTo = (n: number) => { setStep(n); setTried(false); setFail(''); top.current?.scrollIntoView(); };

  const next = async () => {
    if (busy) return;
    if (step === 1) return goTo(2);
    setTried(true);
    if (step === 2) { if (!Object.values(bad).some(Boolean)) goTo(3); return; }
    if (!agree) return;
    setBusy(true);
    setFail('');
    try {
      requestId.current ||= Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      const placed = await placeOrder({ ...f, requestId: requestId.current, website, name: f.name.trim(), phone: f.phone.trim(), type: buyer, pay: payLabel, items: lines.map(({ id, pack, qty }) => ({ id, pack, qty })) });
      setDone(placed);
      setCart([]);
      window.scrollTo(0, 0);
    } catch (e) { setFail(errorText(e)); }
    setBusy(false);
  };

  const empty = !done && lines.length === 0;
  const checkout = !done && !empty && rules.enabled;

  return (
      <div className="order-page">
        <section className="order-head">
          <div className="wrap spread">
            <div className="stack" style={{ '--gap': '10px' }}>
              <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/products">Products</Link><span>/</span><b>Your Order</b></nav>
              <h1>{done ? 'Thank you for your order' : 'Your Order'}</h1>
            </div>
            {checkout && (
              <div className="order-steps">
                {STEPS.map((l, i) => (
                  <button key={l} type="button" className={i + 1 === step ? 'cur' : i + 1 < step ? 'past' : ''} aria-current={i + 1 === step ? 'step' : undefined} disabled={i + 1 >= step} onClick={() => goTo(i + 1)}>
                    <i>{i + 1 < step ? '✓' : i + 1}</i>{l}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {empty && (
          <div className="wrap" style={{ padding: 'clamp(48px, 8vw, 112px) 24px' }}>
            <div className="box pad done" style={{ maxWidth: 560, margin: '0 auto', padding: '48px 24px' }}>
              <h3>Your order is empty</h3>
              <p>Browse our poultry, fish and cattle feeds and add the products you need.</p>
              <Link to="/products" className="btn btn-green">Browse Products →</Link>
            </div>
          </div>
        )}

        {!done && !empty && !rules.enabled && (
          <div className="wrap" style={{ padding: 'clamp(48px, 8vw, 112px) 24px' }}>
            <div className="box pad done" style={{ maxWidth: 560, margin: '0 auto', padding: '48px 24px' }}>
              <h3>Online ordering is closed</h3>
              <p>Please call us to place your order.</p>
              <a href={telHref(company.phone)} className="btn btn-green">{company.phone}</a>
            </div>
          </div>
        )}

        {done && (
          <div className="wrap" style={{ paddingTop: 'clamp(32px, 6vw, 88px)', paddingBottom: 'clamp(48px, 6vw, 88px)' }}>
            <div className="box receipt">
              <div className="receipt-top"><span className="tick">✓</span><h2>Order placed successfully</h2><p>Order number <strong>{done.no}</strong> · {longDate(done.date)}</p></div>
              <div className="receipt-body">
                <div className="track">{['Order placed', 'Confirmed by phone', 'Dispatched', 'Delivered'].map((l, i) => <span key={l} className={i === 0 ? 'on' : ''}>{l}</span>)}</div>
                <p className="copy dark" style={{ fontSize: 15 }}>Thank you, {done.name}. Our sales team will call you on <strong>{done.phone}</strong> within one working day to confirm your order and delivery date to {done.district}. Payment: <strong>{done.pay}</strong>.</p>
                <div className="receipt-lines">
                  {done.items.map(l => <div key={l.id + l.pack}><span>{l.qty} × {l.name} <small>({l.pack})</small></span><b>{taka(l.qty * l.price)}</b></div>)}
                  <div><span>Total{done.fee > 0 && <small style={{ fontWeight: 500, fontSize: 13 }}> incl. {taka(done.fee)} delivery</small>}</span><span>{taka(done.total)}</span></div>
                </div>
                <div className="btn-row"><Link to="/products" className="btn btn-navy">Continue Shopping</Link><Link to="/" className="btn btn-line">Back to Home</Link></div>
              </div>
            </div>
          </div>
        )}

        {checkout && (
          <div className="wrap checkout" ref={top} style={{ scrollMarginTop: 80 }}>
            <div className="stack" style={{ '--gap': '20px' }}>
              {step === 1 && (
                <div className="box">
                  <div className="box-head"><h2>Items in your order</h2><span>{lines.reduce((a, l) => a + l.qty, 0)} bags</span></div>
                  {lines.map(l => {
                    const cat = categoryOf(db, l.p.cat);
                    return (
                      <div key={l.id + l.pack} className="line">
                        <Link to={'/products/' + l.id} className="thumb" aria-hidden="true" tabIndex={-1} style={{ background: tint(cat.color) }}>{l.p.image ? <img src={l.p.image} alt="" /> : <span className="mini-bag" style={{ borderColor: cat.color }} />}</Link>
                        <div>
                          <Link to={'/products/' + l.id} className="name">{l.p.name}</Link>
                          <small>{cat.name} · {l.pack} bag · {taka(l.unit)} each</small>
                          <div className="btn-row" style={{ alignItems: 'center' }}>
                            <div className="qty sm">
                              <button type="button" aria-label={`Decrease ${l.p.name}`} onClick={() => setQty(l.id, l.pack, Math.max(1, l.qty - 1))}>−</button>
                              <b>{l.qty}</b>
                              <button type="button" aria-label={`Increase ${l.p.name}`} onClick={() => setQty(l.id, l.pack, l.qty + 1)}>+</button>
                            </div>
                            <button type="button" className="remove" onClick={() => setQty(l.id, l.pack, 0)}>Remove</button>
                          </div>
                        </div>
                        <span className="sum">{taka(l.total)}</span>
                      </div>
                    );
                  })}
                  <div style={{ padding: '16px 24px' }}><Link to="/products" className="link-btn" style={{ textDecoration: 'none' }}>+ Add more products</Link></div>
                </div>
              )}

              {step === 2 && (
                <div className="box pad stack" style={{ '--gap': '20px' }}>
                  <h2>Delivery details</h2>
                  <div className="opts round">{BUYERS.map(t => <button key={t} type="button" className={buyer === t ? 'on' : ''} aria-pressed={buyer === t} onClick={() => setBuyer(t)}>{t}</button>)}</div>
                  <div className="form-grid" style={{ gap: 16 }}>
                    <Field label="Full Name *" error={err('name')}><input autoComplete="name" placeholder="Your full name" value={f.name} onChange={set('name')} /></Field>
                    <Field label="Phone Number *" error={err('phone')}><input type="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" value={f.phone} onChange={set('phone')} /></Field>
                    <Field label="Farm / Business Name"><input autoComplete="organization" placeholder="Optional" value={f.business} onChange={set('business')} /></Field>
                    <Field label="District *" error={err('district')}><select value={f.district} onChange={set('district')}><option value="">Select district</option>{content.districts.map(d => <option key={d}>{d}</option>)}</select></Field>
                    <Field full label="Delivery Address *" error={err('address')}><textarea autoComplete="street-address" placeholder="Village / road, upazila, nearest landmark" value={f.address} onChange={set('address')} /></Field>
                    <Field full label="Order Note"><input placeholder="Preferred delivery day, unloading instructions…" value={f.note} onChange={set('note')} /></Field>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="box pad stack" style={{ '--gap': '18px' }}>
                  <h2>Payment method</h2>
                  {payments.map(([l, n]) => <button key={l} type="button" className={'pay' + (payLabel === l ? ' on' : '')} aria-pressed={payLabel === l} onClick={() => setPay(l)}><i /><span><b>{l}</b>{n}</span></button>)}
                  {payments.length === 0 && <div className="alert"><b>!</b>No payment method is available right now. Please call {company.phone}.</div>}
                  <div className="copy dark" style={{ fontSize: 14, borderTop: '1px solid var(--line)', paddingTop: 16, overflowWrap: 'anywhere' }}><b style={{ color: 'var(--navy)' }}>Deliver to</b><br />{f.name} · {f.phone}<br />{f.address}, {f.district}</div>
                  <label className="agree"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /><span>I agree to the <Link to="/terms" target="_blank">Terms &amp; Conditions</Link>. Prices are confirmed by phone before dispatch.</span></label>
                  {tried && !agree && <span className="field-err" role="alert">Please accept the terms to place your order.</span>}
                </div>
              )}

              <Trap value={website} onChange={setWebsite} />
              {fail && <div className="alert" role="alert"><b>!</b>{fail}</div>}
              <div className="btn-row order-nav" style={{ justifyContent: 'space-between' }}>
                {step > 1 ? <button type="button" className="btn btn-line" disabled={busy} onClick={() => goTo(step - 1)}>← Back</button> : <span />}
                <button type="button" className="btn btn-green" disabled={busy || (step === 3 && !payLabel)} onClick={next}>{busy ? 'Placing order…' : step === 1 ? 'Continue to Delivery →' : step === 2 ? 'Continue to Payment →' : `Place Order · ${taka(sub + fee)}`}</button>
              </div>
            </div>

            <aside className="box pad summary">
              <h3>Order summary</h3>
              {lines.map(l => <div key={l.id + l.pack} className="l"><span>{l.qty} × {l.p.name} <small>{l.pack}</small></span><b>{taka(l.total)}</b></div>)}
              <div className="grp">
                <div className="l"><span>Subtotal</span><b>{taka(sub)}</b></div>
                <div className="l"><span>Delivery</span><b style={fee ? undefined : { color: 'var(--green)' }}>{fee ? taka(fee) : 'Free'}</b></div>
                {fee > 0 && <div className="hint">Add {taka(rules.free - sub)} more for free delivery</div>}
              </div>
              <div className="tot"><span>Total</span><b>{taka(sub + fee)}</b></div>
              <p>Free delivery on orders over {taka(rules.free)}. Dealers get special pricing — <Link to="/contact?type=dealership">apply here</Link>.</p>
            </aside>
          </div>
        )}
      </div>
  );
}
