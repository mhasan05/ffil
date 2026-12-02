import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { categoryOf, priceFrom, tint } from '../api/selectors';
import { useDb } from '../api/store';
import type { Article, Category, Product, Row } from '../api/types';
import { longDate, sized, taka } from '../lib/format';

/* ---------- headings ---------- */
export const Eyebrow = ({ light, children }: { light?: boolean; children: ReactNode }) => <div className={'eyebrow' + (light ? ' light' : '')}>{children}</div>;

export function SectionHead({ eyebrow, title, text, more, light }: { light?: boolean; eyebrow: string; title: string; text?: string; more?: [string, string] }) {
  return (
    <div className="spread">
      <div className="stack" style={{ '--gap': '16px', maxWidth: 680 }}>
        {eyebrow && <Eyebrow light={light}>{eyebrow}</Eyebrow>}
        {title && <h2 className="h2">{title}</h2>}
        {text && <p className={'lead' + (light ? ' light' : '')}>{text}</p>}
      </div>
      {more && <SmartLink to={more[1]} className="more">{more[0]} →</SmartLink>}
    </div>
  );
}

/** Link that accepts internal paths, hash links, tel:/mailto: and full URLs. */
export function SmartLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return /^[a-z]+:/i.test(to)
    ? <a href={/^javascript:/i.test(to) ? '#' : to} className={className}>{children}</a>
    : <Link to={to || '/'} className={className}>{children}</Link>;
}

export function SocialLinks({ short }: { short?: boolean }) {
  const c = useDb().settings.company;
  const list: [string, string, string][] = [['Facebook', 'f', c.facebook], ['LinkedIn', 'in', c.linkedin], ['YouTube', '▶', c.youtube]];
  return <>{list.map(([name, icon, url]) => /^https?:\/\/./.test(url)
    ? <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={name}>{short ? icon : name}</a>
    : <span key={name} title={name + ' link not set yet'}>{short ? icon : name}</span>)}</>;
}

/* ---------- forms ---------- */
export function Field({ label, error, full, children }: { label: string; error?: string | false; full?: boolean; children: ReactNode }) {
  return (
    <label className={'field' + (error ? ' bad' : '') + (full ? ' full' : '')}>
      {label}
      {children}
      {error && <span className="field-err" role="alert">{error}</span>}
    </label>
  );
}

/** Hidden field that people never see but form-filling bots do. */
export const Trap = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <input name="website" value={value} onChange={e => onChange(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', width: 1, height: 1, padding: 0, border: 0, opacity: 0, clipPath: 'inset(50%)', pointerEvents: 'none' }} />
);

/** Dialog shell: closes on Escape or a backdrop click, locks scroll, and restores focus. */
export function Modal({ label, onClose, width = 520, className = 'modal', children }: { label: string; onClose: () => void; width?: number; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const els = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea')];
      if (!els.length) return;
      const edge = e.shiftKey ? els[0] : els[els.length - 1];
      if (document.activeElement === edge || document.activeElement === box.current && e.shiftKey) {
        e.preventDefault();
        (e.shiftKey ? els[els.length - 1] : els[0]).focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  return (
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{ maxWidth: width, outline: 'none' }}>{children}</div>
    </div>
  );
}

/* ---------- gallery ---------- */
export function Gallery({ items, mosaic }: { items: { src: string; cap: string }[]; mosaic?: boolean }) {
  const [open, setOpen] = useState<{ src: string; cap: string } | null>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
  return (
    <>
      <div className={'gallery' + (mosaic ? ' mosaic' : '')}>
        {items.map((g, i) => (
          <button key={i} type="button" onClick={() => setOpen(g)} aria-label={`Open photo: ${g.cap}`}>
            <img src={g.src} alt={g.cap} loading="lazy" />
            {g.cap && <span>{g.cap}</span>}
          </button>
        ))}
      </div>
      {open && (
        <div className="overlay lightbox" role="dialog" aria-modal="true" aria-label={open.cap} onClick={() => setOpen(null)}>
          <img src={sized(open.src, 2000)} alt={open.cap} />
          <button type="button" autoFocus>Close ✕</button>
        </div>
      )}
    </>
  );
}

/* ---------- products ---------- */
export function FeedPack({ product, pack }: { product: Product; pack?: string }) {
  const cat = categoryOf(useDb(), product.cat);
  if (product.image) return <div className="pack" style={{ background: tint(cat.color) }}><img src={product.image} alt={product.name} /></div>;
  return (
    <div className="pack" style={{ background: tint(cat.color) }} role="img" aria-label={product.name + ' feed bag'}>
      <div className="pack-halo" />
      <div className="pack-bag" aria-hidden="true">
        <div className="seam" />
        <div className="face">
          <img src="/assets/ffil-symbol.png" alt="" />
          <span>FOSTER FEED</span>
          <hr style={{ background: cat.color }} />
          <b>{product.name}</b>
          <small>{product.form}</small>
        </div>
        <div className="base" style={{ background: cat.color }}>
          <span>{cat.name.split(' ')[0].toUpperCase()}</span>
          <span>{(pack ?? product.packs[product.packs.length - 1]?.size ?? '').toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
}

export function ProductCard({ p, variant }: { p: Product; variant: 'catalogue' | 'simple' | 'stage' | 'mini' }) {
  const cat = categoryOf(useDb(), p.cat);
  return (
    <Link to={'/products/' + p.id} className="card">
      <div className="shot" style={variant === 'mini' ? { aspectRatio: '4/3' } : undefined}>
        <FeedPack product={p} />
        {variant === 'catalogue' && <span className="code">{p.code}</span>}
      </div>
      <div className="body">
        {variant !== 'mini' && <span className="kicker" style={{ color: cat.color }}>{variant === 'stage' ? p.stage : cat.name}</span>}
        <h3>{p.name}</h3>
        {variant === 'mini' ? <span className="meta">{p.form} · {p.stage}</span> : <p>{p.short}</p>}
        {variant === 'stage' && <span className="go">View Details →</span>}
        {variant === 'simple' && <div className="foot"><span>{p.stage}</span><span className="go">View Details →</span></div>}
        {variant === 'catalogue' && (
          <>
            <div className="chips"><span>{p.form}</span><span>{p.stage}</span></div>
            <div className="foot"><span>From<b>{taka(priceFrom(p.packs))} / bag</b></span><span className="pill">View &amp; Order</span></div>
          </>
        )}
      </div>
    </Link>
  );
}

export function CategoryCard({ c, count, small }: { c: Category; count?: number; small?: boolean }) {
  return (
    <Link to={'/products/category/' + c.id} className={'cat-card' + (small ? ' small' : '')}>
      {c.img && <img src={sized(c.img, 1200)} alt="" loading="lazy" />}
      <div>
        {!small && <span className="n">{count} PRODUCTS</span>}
        <h3>{c.name}</h3>
        {!small && <p>{c.short}</p>}
        <span className="go">{small ? 'Explore range →' : 'Explore Products →'}</span>
      </div>
    </Link>
  );
}

/* ---------- news ---------- */
export function NewsCard({ n, brief }: { n: Article; brief?: boolean }) {
  return (
    <Link to={'/news/' + n.id} className="card">
      {n.img ? <img className="news-img" src={n.img} alt="" loading="lazy" /> : <div className="news-img" />}
      <div className="body" style={{ gap: 12 }}>
        <div className="meta"><b>{n.cat}</b><i /><span>{longDate(n.date)}</span></div>
        <h3>{n.title}</h3>
        {!brief && <><p>{n.excerpt}</p><span className="go">Read More →</span></>}
      </div>
    </Link>
  );
}

export function Stats({ items, bar }: { items: Row[]; bar?: boolean }) {
  return <div className={'stats' + (bar ? ' bar' : '')}>{items.map((s, i) => <div key={i}><b>{s.v}</b>{s.k}</div>)}</div>;
}

export function Faqs({ items }: { items: Row[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="stack" style={{ '--gap': '12px' }}>
      {items.map((f, i) => (
        <div key={i} className={'faq' + (open === i ? ' on' : '')}>
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>{f.q}<i aria-hidden="true">{open === i ? '−' : '+'}</i></button>
          {open === i && <p>{f.a}</p>}
        </div>
      ))}
    </div>
  );
}

export function Pager({ page, pages, go }: { page: number; pages: number; go: (n: number) => void }) {
  if (pages < 2) return null;
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" disabled={page === 1} onClick={() => go(page - 1)}>← Prev</button>
      {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
        <button key={n} type="button" className={n === page ? 'on' : ''} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>
      ))}
      <button type="button" disabled={page === pages} onClick={() => go(page + 1)}>Next →</button>
    </nav>
  );
}

export function MapFrame({ address }: { address: string }) {
  return <div className="map"><iframe title="FFIL office location" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed`} /></div>;
}
