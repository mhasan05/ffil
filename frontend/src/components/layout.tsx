import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { activeCategories } from '../api/selectors';
import { useDb } from '../api/store';
import { isVideo, telHref } from '../lib/format';
import { Eyebrow, SmartLink, SocialLinks } from './ui';

type Child = { label: string; note: string; to: string };

function useMenu() {
  const db = useDb();
  const children: Record<string, Child[]> = {
    about: [
      { label: 'Company Overview', note: 'Who we are and what we do', to: '/about' },
      { label: 'Facilities', note: 'Mill, laboratory and warehouse', to: '/facilities' },
    ],
    products: [
      ...activeCategories(db).map(c => ({ label: c.name, note: CATEGORY_NOTES[c.id] ?? c.short, to: '/products/category/' + c.id })),
      { label: 'All Products', note: 'Browse the full catalogue', to: '/products' },
    ],
  };
  return db.menu.flatMap(id => {
    const p = db.pages.find(x => x.id === id && x.status === 'Published');
    return p ? [{ id, label: p.title, to: p.slug, children: children[id] ?? [] }] : [];
  });
}
const CATEGORY_NOTES: Record<string, string> = { poultry: 'Broiler, layer and Sonali', fish: 'Floating and sinking feeds', cattle: 'Dairy, fattening and calf' };

function Header() {
  const menu = useMenu();
  const { company, content } = useDb().settings;
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const links = (item: ReturnType<typeof useMenu>[number]) => ({ to: item.to, end: item.to === '/' });
  return (
    <div className="header-shell">
      <div className="topbar">
        <div className="wrap">
          <div className="topbar-info">
            <a href={telHref(company.phone)}>{company.phone}</a>
            <a href={'mailto:' + company.email}>{company.email}</a>
            <span>{company.address.replace(/:/g, '').replace(/\.$/, '')}</span>
          </div>
          <div className="topbar-social"><SocialLinks /></div>
        </div>
      </div>
      <header className="header">
        <div className="wrap header-row">
          <Link to="/" className="brand">
            <img src={company.logo || '/assets/ffil-symbol.png'} alt={company.short} />
            <span><b>{content.brand1}</b><small>{content.brand2}</small></span>
          </Link>
          <nav className="nav" aria-label="Main">
            {menu.map(m => (
              <div key={m.id} className="nav-item">
                <NavLink {...links(m)}>{m.label}{m.children.length > 0 && <i aria-hidden="true">▼</i>}</NavLink>
                {m.children.length > 0 && (
                  <div className="nav-drop">
                    {m.children.map(c => <Link key={c.label} to={c.to} onClick={e => e.currentTarget.blur()}><b>{c.label}</b><small>{c.note}</small></Link>)}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <div className="btn-row" style={{ flexWrap: 'nowrap', gap: 10 }}>
            {content.headerButton && <SmartLink to={content.headerButtonLink} className="btn btn-green header-cta">{content.headerButton}</SmartLink>}
            <button type="button" className="burger" aria-label="Menu" aria-expanded={open} aria-controls="site-drawer" onClick={() => setOpen(!open)}><span /><span /><span /></button>
          </div>
        </div>
        <nav id="site-drawer" className={'drawer' + (open ? ' open' : '')} aria-label="Mobile">
          {menu.map(m => (
            <div key={m.id}>
              <NavLink {...links(m)} onClick={() => setOpen(false)}>{m.label}<i>→</i></NavLink>
              {m.id === 'products' && m.children.filter(c => c.to !== m.to).map(c => <NavLink key={c.label} to={c.to} className="sub" onClick={() => setOpen(false)}>{c.label}<i>→</i></NavLink>)}
            </div>
          ))}
          {content.headerButton && <div onClick={() => setOpen(false)} style={{ display: 'grid' }}><SmartLink to={content.headerButtonLink} className="btn btn-green">{content.headerButton}</SmartLink></div>}
        </nav>
      </header>
    </div>
  );
}

function Footer() {
  const { company, content } = useDb().settings;
  return (
    <footer className="footer">
      <div className="wrap footer-cols">
        <div>
          <div className="footer-logo"><img src={company.logo || '/assets/ffil-logo.png'} alt={company.name} /></div>
          <p>{content.footerText}</p>
          <div className="footer-social"><SocialLinks short /></div>
        </div>
        <div>
          <h4>{content.footerTitle1}</h4>
          {content.footerLinks1.map((l, i) => <SmartLink key={i} to={l.to}>{l.label}</SmartLink>)}
        </div>
        <div>
          <h4>{content.footerTitle2}</h4>
          {content.footerLinks2.map((l, i) => <SmartLink key={i} to={l.to}>{l.label}</SmartLink>)}
        </div>
        <div>
          <h4>Contact Information</h4>
          <a className="footer-contact" href={telHref(company.phone)}><small>Phone</small>{company.phone}</a>
          <a className="footer-contact" href={'mailto:' + company.email}><small>Email</small>{company.email}</a>
          <div className="footer-contact"><small>Office</small>{company.address}</div>
        </div>
      </div>
      <div className="footer-base">
        <div className="wrap">
          <span>© {new Date().getFullYear()} {company.name} All rights reserved.</span>
          <nav aria-label="Legal">{content.legalLinks.map((l, i) => <SmartLink key={i} to={l.to}>{l.label}</SmartLink>)}</nav>
        </div>
      </div>
    </footer>
  );
}

export function SiteLayout() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return <div className="site"><Header /><main style={{ display: 'flex', flexDirection: 'column' }}><Outlet /></main><Footer /></div>;
}

const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.append(el); }
  el.content = value;
};

/** Sets the tab title, description, canonical link, share preview and robots tags. */
export function useSeo(title: string, desc = '', { noindex = false, image = '' } = {}) {
  const { pathname } = useLocation();
  const SITE = useDb().siteUrl;
  useEffect(() => {
    document.title = title;
    const url = (SITE || location.origin) + (pathname.replace(/\/+$/, '') || '/');
    const share = image && !isVideo(image) && !image.startsWith('data:') ? image : '/assets/hero-poultry.jpg';
    if (desc) { setMeta('name', 'description', desc); setMeta('property', 'og:description', desc); }
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', share.startsWith('/') ? (SITE || location.origin) + share : share);
    setMeta('name', 'robots', noindex ? 'noindex' : 'index, follow');
    let link = document.head.querySelector<HTMLLinkElement>('link[rel=canonical]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.append(link); }
    link.href = url;
  }, [title, desc, noindex, image, pathname, SITE]);
}

export function Backdrop({ src }: { src: string }) {
  if (!src) return null;
  return isVideo(src) ? <video src={src} autoPlay muted loop playsInline /> : <img src={src} alt="" />;
}

export function PageHero({ eyebrow, title, desc, img, crumb, parent, ctas = [] }: { eyebrow: string; title: string; desc: string; img: string; crumb: string; parent?: [string, string]; ctas?: [string, string][] }) {
  const buttons = ctas.filter(([label]) => label);
  return (
    <section className="page-hero">
      <Backdrop src={img} />
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link><span>/</span>
          {parent && <><Link to={parent[1]}>{parent[0]}</Link><span>/</span></>}
          <b>{crumb}</b>
        </nav>
        {eyebrow && <Eyebrow light>{eyebrow}</Eyebrow>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
        {buttons.length > 0 && <div className="btn-row">{buttons.map(([label, to], i) => <SmartLink key={i} to={to} className={'btn ' + (i ? 'btn-ghost' : 'btn-green on-dark')}>{label}</SmartLink>)}</div>}
      </div>
    </section>
  );
}

const DEALER = '/contact?type=dealership';
export function CtaBand({ title, text, button1 = 'Contact Our Team', button1Link = '/contact', button2 = 'Become a Dealer', button2Link = DEALER }: { title: string; text: string; button1?: string; button1Link?: string; button2?: string; button2Link?: string }) {
  return (
    <section className="cta">
      <div className="wrap">
        <div className="stack" style={{ '--gap': '14px', maxWidth: 660 }}><h2>{title}</h2><p>{text}</p></div>
        <div className="btn-row">
          {button1 && <SmartLink to={button1Link || '/contact'} className="btn btn-white">{button1}</SmartLink>}
          {button2 && <SmartLink to={button2Link || DEALER} className="btn btn-ghost">{button2}</SmartLink>}
        </div>
      </div>
    </section>
  );
}
