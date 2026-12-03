/** Draws one admin-managed page section. Every page on the site is a list of these. */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { rows, str } from '../api/sections';
import { activeCategories, publishedNews, visibleProducts } from '../api/selectors';
import { useDb } from '../api/store';
import type { Section } from '../api/types';
import { Catalogue } from '../pages/catalogue';
import { NewsIndex } from '../pages/news';
import { JobList } from '../pages/careers';
import { sized, telHref } from '../lib/format';
import { EnquiryForm } from './EnquiryForm';
import { HeroSlider } from './HeroSlider';
import { CtaBand, PageHero } from './layout';
import { Prose } from './Prose';
import { CategoryCard, Eyebrow, Faqs, Gallery, MapFrame, NewsCard, ProductCard, SectionHead, SmartLink, SocialLinks, Stats } from './ui';

const gap = (g: string, min?: string) => ({ '--gap': g, ...(min ? { '--min': min } : {}) });
const pad2 = (i: number) => String(i + 1).padStart(2, '0');
const lines = (t = '') => t.split('\n').map(x => x.trim()).filter(Boolean);

/** Section background class, plus whether text should be light. */
const bgOf = (s: Section) => {
  const v = str(s, 'bg');
  return { cls: v === 'Navy' ? ' navy' : v === 'Light' ? ' tint' : '', dark: v === 'Navy' };
};

function Head({ s, light }: { s: Section; light?: boolean }) {
  const eyebrow = str(s, 'eyebrow');
  const title = str(s, 'title');
  const text = str(s, 'text');
  if (!eyebrow && !title && !text) return null;
  const more = str(s, 'more');
  return <SectionHead light={light} eyebrow={eyebrow} title={title} text={text} more={more ? [more, str(s, 'moreLink')] : undefined} />;
}

function Buttons({ s, dark }: { s: Section; dark?: boolean }) {
  const [a, b] = [str(s, 'button'), str(s, 'button2')];
  if (!a && !b) return null;
  return (
    <div className="btn-row">
      {a && <SmartLink to={str(s, 'buttonLink')} className={'btn ' + (dark ? 'btn-green on-dark' : 'btn-navy')}>{a}</SmartLink>}
      {b && <SmartLink to={str(s, 'button2Link')} className={'btn ' + (dark ? 'btn-ghost' : 'btn-outline')}>{b}</SmartLink>}
    </div>
  );
}

function TextImage({ s }: { s: Section }) {
  const { cls, dark } = bgOf(s);
  const [image, image2] = [str(s, 'image'), str(s, 'image2')];
  const house = str(s, 'imageStyle') === 'House';
  const badge = str(s, 'badgeValue');
  const points = rows(s, 'points').filter(p => p.t);
  const pic = !image ? null
    : image2 ? <div className="duo"><img src={image} alt="" loading="lazy" /><img src={image2} alt="" loading="lazy" /></div>
    : (
      <div className={'pic-a' + (house ? ' intro-photo' : '')}>
        <img className={house ? 'house' : 'photo'} style={{ aspectRatio: house ? 1 : '4/3' }} src={image} alt="" loading="lazy" />
        {badge && <div className="tag"><b>{badge}</b>{str(s, 'badgeLabel')}</div>}
      </div>
    );
  const left = str(s, 'side') !== 'Right';
  return (
    <section className={'sec' + cls}>
      <div className="wrap cols wide center">
        {left && pic}
        <div className="stack">
          {str(s, 'eyebrow') && <Eyebrow light={dark}>{str(s, 'eyebrow')}</Eyebrow>}
          {str(s, 'title') && <h2 className="h2 sm">{str(s, 'title')}</h2>}
          <div className={'stack rich' + (dark ? ' light' : '')} style={gap('18px')}><Prose text={str(s, 'text')} /></div>
          {points.length > 0 && <div className="cols" style={{ ...gap('12px', '160px'), padding: '8px 0', fontWeight: 500 }}>{points.map((p, i) => <div key={i} className="check">{p.t}</div>)}</div>}
          <Buttons s={s} dark={dark} />
        </div>
        {!left && pic}
      </div>
    </section>
  );
}

function Cards({ s }: { s: Section }) {
  const { cls, dark } = bgOf(s);
  const style = str(s, 'style');
  const image = str(s, 'image');
  const items = rows(s);
  const grid = (
    <div className="cols" style={gap('18px', style === 'Steps' ? '170px' : style === 'List' ? '300px' : '240px')}>
      {items.map((c, i) => {
        if (style === 'List') return <div key={i} className={'value' + (dark ? ' on-navy' : '')}><i>{pad2(i)}</i><div><h3>{c.t}</h3>{c.d && <p>{c.d}</p>}</div></div>;
        if (style === 'Steps') return <div key={i} className="flow"><span className="num sm">{pad2(i)}</span><h3>{c.t}</h3>{c.d && <p>{c.d}</p>}</div>;
        if (style === 'Simple') return <div key={i} className={'test' + (dark ? '' : ' on-light')}><b>{c.t}</b>{c.d}</div>;
        if (style === 'Documents') return <div key={i} className="cert"><i>{pad2(i)}</i><b>{c.t}</b>{c.d}</div>;
        return <div key={i} className="feature"><div><span className="num">{pad2(i)}</span></div><h3>{c.t}</h3>{c.d && <p>{c.d}</p>}</div>;
      })}
    </div>
  );
  if (!image) return <section className={'sec' + cls}><div className="wrap stack" style={gap('40px')}><Head s={s} light={dark} />{grid}</div></section>;
  return (
    <section className={'sec' + cls}>
      <div className="wrap cols start" style={gap('clamp(40px, 5vw, 72px)', '340px')}>
        <div className="stack sticky" style={gap('20px')}>
          <Head s={s} light={dark} />
          <img className="photo" style={{ aspectRatio: '16/10', borderRadius: 16, marginTop: 8 }} src={image} alt="" loading="lazy" />
        </div>
        {grid}
      </div>
    </section>
  );
}

function FeedGuide({ s }: { s: Section }) {
  const db = useDb();
  const cats = activeCategories(db);
  const [picked, setPicked] = useState('');
  const species = cats.some(c => c.id === picked) ? picked : cats[0]?.id;
  return (
    <section className="sec">
      <div className="wrap stack" style={gap('36px')}>
        <Head s={s} />
        <div className="species">
          {cats.map(c => (
            <button key={c.id} type="button" className={species === c.id ? 'on' : ''} aria-pressed={species === c.id} onClick={() => setPicked(c.id)}>
              {c.img && <img src={sized(c.img, 200)} alt="" />}{c.name.replace(' Feed', '')}
            </button>
          ))}
        </div>
        <div className="guide">
          {visibleProducts(db).filter(p => p.cat === species).map(p => <Link key={p.id} to={'/products/' + p.id}><span className="s">{p.stage}</span><span><b>{p.name}</b><small>{p.form}</small></span><em>Details →</em></Link>)}
        </div>
      </div>
    </section>
  );
}

function Products({ s }: { s: Section }) {
  const db = useDb();
  const { cls, dark } = bgOf(s);
  const all = visibleProducts(db);
  const source = str(s, 'source');
  const limit = Math.max(1, parseInt(str(s, 'limit')) || 12);
  let body: ReactNode;
  if (source === 'Product categories' || !source) {
    body = <div className="cols" style={gap('24px', '260px')}>{activeCategories(db).slice(0, limit).map(c => <CategoryCard key={c.id} c={c} count={all.filter(p => p.cat === c.id).length} />)}</div>;
  } else {
    const cat = db.categories.find(c => c.name === source)?.id;
    const items = all.filter(p => source === 'All products' || (source === 'Featured products' ? p.featured : p.cat === cat)).slice(0, limit);
    if (!items.length) return null;
    body = <div className="cols fill" style={gap('22px', '250px')}>{items.map(p => <ProductCard key={p.id} p={p} variant="simple" />)}</div>;
  }
  return <section className={'sec' + cls}><div className="wrap stack" style={gap('40px')}><Head s={s} light={dark} />{body}</div></section>;
}

export function SectionView({ s, pageTitle, first }: { s: Section; pageTitle: string; first: boolean }) {
  const db = useDb();
  const { company } = db.settings;
  const f = (k: string) => str(s, k);
  const { cls, dark } = bgOf(s);

  switch (s.type) {
    case 'slider': return <HeroSlider s={s} />;
    case 'hero': return <PageHero eyebrow={f('eyebrow')} title={f('title')} desc={f('desc')} img={f('media')} crumb={pageTitle} ctas={[[f('cta1'), f('cta1Link')], [f('cta2'), f('cta2Link')]]} />;
    case 'pageHeader':
      return (
        <section className="plain-head">
          <div className="wrap narrow stack" style={gap('14px')}>
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><b>{pageTitle}</b></nav>
            <h1>{f('title')}</h1>
            {f('note') && <p style={{ fontSize: 15, color: 'var(--muted)' }}>{f('note')}</p>}
          </div>
        </section>
      );
    case 'categoryStrip': {
      const products = visibleProducts(db);
      return (
        <section className="quick-cats">
          <div className="wrap"><div>
            {activeCategories(db).map(c => (
              <Link key={c.id} to={'/products/category/' + c.id}>
                {c.img && <img src={sized(c.img, 200)} alt="" />}
                <span><b>{c.name}</b>{products.filter(p => p.cat === c.id).length} products</span><i aria-hidden="true">→</i>
              </Link>
            ))}
          </div></div>
        </section>
      );
    }
    case 'intro':
      return (
        <section className={'sec' + cls}>
          <div className="wrap cols" style={gap('clamp(24px, 5vw, 72px)')}>
            <div className="stack" style={gap('18px')}>{f('eyebrow') && <Eyebrow light={dark}>{f('eyebrow')}</Eyebrow>}<h2 className="h2">{f('title')}</h2></div>
            <div className={'stack rich' + (dark ? ' light' : '')} style={gap('16px')}><Prose text={f('text')} /></div>
          </div>
        </section>
      );
    case 'textImage': return <TextImage s={s} />;
    case 'stats': return <section className="sec stats-sec"><div className="wrap"><Stats bar={f('style') === 'Green line'} items={rows(s)} /></div></section>;
    case 'cards': return <Cards s={s} />;
    case 'steps':
      return (
        <section className="sec navy">
          <div className="wrap cols wide center">
            <div className="trio">{['image', 'image2', 'image3'].map(k => f(k) && <img key={k} src={f(k)} alt="" loading="lazy" />)}</div>
            <div className="stack">
              {f('eyebrow') && <Eyebrow light>{f('eyebrow')}</Eyebrow>}
              <h2 className="h2">{f('title')}</h2>
              {f('text') && <p className="copy light">{f('text')}</p>}
              <div className="steps">{rows(s).map((x, i) => <div key={i}><i>{pad2(i)}</i><div><b>{x.t}</b><span>{x.d}</span></div></div>)}</div>
              <Buttons s={s} dark />
            </div>
          </div>
        </section>
      );
    case 'banner':
      return (
        <section className="sec">
          <div className="wrap">
            <div className="partner">
              {f('image') && <img src={f('image')} alt="" loading="lazy" />}
              <div className="stack">
                {f('eyebrow') && <Eyebrow light>{f('eyebrow')}</Eyebrow>}
                <h2 className="h2 sm">{f('title')}</h2>
                {f('text') && <p className="lead" style={{ color: '#DCDDF4' }}>{f('text')}</p>}
                <Buttons s={s} dark />
              </div>
            </div>
          </div>
        </section>
      );
    case 'panels': return <section className="sec navy"><div className="wrap cols" style={gap('24px')}>{rows(s).map((x, i) => <div key={i} className={'vm' + (i % 2 ? ' green' : '')}><span>{x.t?.toUpperCase()}</span><p>{x.d}</p></div>)}</div></section>;
    case 'timeline': return <section className="sec tint"><div className="wrap stack" style={gap('48px')}><Head s={s} /><div className="timeline" style={{ '--n': Math.min(6, Math.max(1, rows(s).length)) }}>{rows(s).map((x, i) => <div key={i}><b>{x.y}</b><h3>{x.t}</h3><p>{x.d}</p></div>)}</div></div></section>;
    case 'stages':
      return (
        <section className="sec stages-sec">
          <div className="wrap stack" style={gap('clamp(48px, 6vw, 80px)')}>
            {rows(s).map((x, i) => (
              <div key={i} className="stage">
                {x.img && <div className="pic"><img className="photo" src={x.img} alt="" loading="lazy" /><span>Step {pad2(i)}</span></div>}
                <div className="stack" style={gap('18px')}>
                  <h3>{x.t}</h3>
                  {x.d && <p className="copy">{x.d}</p>}
                  <div className="stack" style={gap('10px')}>{lines(x.points).map((p, j) => <div key={j} className="check">{p}</div>)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    case 'specs': {
      const pic = f('image') && <img className="photo" style={{ aspectRatio: '4/3' }} src={f('image')} alt="" loading="lazy" />;
      const left = f('side') !== 'Right';
      return (
        <section className={'sec' + cls}>
          <div className="wrap cols wide center">
            {left && pic}
            <div className="stack">
              {f('eyebrow') && <Eyebrow light={dark}>{f('eyebrow')}</Eyebrow>}
              <h2 className="h2 sm">{f('title')}</h2>
              <div className={dark ? 'machines-dark' : ''}>{rows(s).map((x, i) => <div key={i} className="machine"><b>{x.t}</b><span>{x.d}</span></div>)}</div>
            </div>
            {!left && pic}
          </div>
        </section>
      );
    }
    case 'products': return <Products s={s} />;
    case 'catalogue': return <Catalogue perPage={Math.max(1, parseInt(f('perPage')) || 9)} />;
    case 'categoryLinks': return <section className="sec flush"><div className="wrap cols" style={gap('20px', '300px')}>{activeCategories(db).map(c => <Link key={c.id} to={'/products/category/' + c.id} className="cat-row">{c.img && <img src={sized(c.img, 300)} alt="" loading="lazy" />}<span><b>{c.name}</b>View category →</span></Link>)}</div></section>;
    case 'feedGuide': return <FeedGuide s={s} />;
    case 'resources':
      return (
        <section className="sec tint">
          <div className="wrap stack" style={gap('36px')}>
            <Head s={s} />
            <div className="cols" style={gap('20px', '250px')}>
              {rows(s).map((r, i) => (
                <div key={i} className="card">
                  {r.img && <img className="news-img" style={{ aspectRatio: '16/9' }} src={r.img} alt="" loading="lazy" />}
                  <div className="body">
                    <span className="kicker" style={{ color: 'var(--green)' }}>{r.tag}</span>
                    <h3 style={{ flex: 1 }}>{r.t}</h3>
                    <SmartLink to={r.file || '/contact?subject=' + encodeURIComponent('Guide request: ' + r.t)} className="foot res"><span>PDF guide</span><span className="go">{r.file ? 'Download ↓' : 'Request →'}</span></SmartLink>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    case 'gallery': {
      const items = rows(s).filter(r => r.url).map(r => ({ src: r.url, cap: r.cap || '' }));
      return <section className="sec"><div className="wrap stack" style={gap('40px')}><Head s={s} /><Gallery mosaic={f('layout') === 'Mosaic'} items={items} /></div></section>;
    }
    case 'faq':
      return (
        <section className="sec">
          <div className="wrap cols start" style={gap('clamp(32px, 5vw, 72px)', '340px')}>
            <div className="stack" style={gap('18px')}>
              {f('eyebrow') && <Eyebrow>{f('eyebrow')}</Eyebrow>}
              {f('title') && <h2 className="h2">{f('title')}</h2>}
              {f('text') && <p className="copy">{f('text')}</p>}
            </div>
            <Faqs items={rows(s)} />
          </div>
        </section>
      );
    case 'support':
      return (
        <section className="sec flush">
          <div className="wrap cols" style={gap('18px', '260px')}>
            <a href={telHref(company.phone)} className="help navy"><small>{f('phoneLabel')}</small><b>{company.phone}</b>{company.hours}</a>
            <a href={'mailto:' + company.email} className="help mint"><small>{f('emailLabel')}</small><b>{company.email}</b>{f('emailNote')}</a>
            {f('visitTitle') && <SmartLink to={f('visitLink')} className="help"><small>{f('visitLabel')}</small><b>{f('visitTitle')}</b>{f('visitNote')}</SmartLink>}
          </div>
        </section>
      );
    case 'news': {
      const items = publishedNews(db).slice(0, Math.max(1, parseInt(f('limit')) || 3));
      return <section className={'sec' + cls}><div className="wrap stack" style={gap('40px')}><Head s={s} light={dark} /><div className="cols" style={gap('24px', '300px')}>{items.map(n => <NewsCard key={n.id} n={n} />)}</div></div></section>;
    }
    case 'jobs': return <JobList eyebrow={f('eyebrow')} title={f('title')} text={f('text')} empty={f('empty')} />;
    case 'newsIndex': return <NewsIndex title={f('title')} desc={f('desc')} perPage={Math.max(1, parseInt(f('perPage')) || 6)} />;
    case 'contactCards':
      return (
        <section className="contact-cards">
          <div className="wrap cols" style={gap('18px', '260px')}>
            <a className="contact-card" href={telHref(company.phone)}><i className="num sm">01</i><span><small>{f('phoneLabel')}</small><b>{company.phone}</b>{company.hours}</span></a>
            <a className="contact-card" href={'mailto:' + company.email}><i className="num sm" style={{ background: 'var(--navy)' }}>02</i><span><small>{f('emailLabel')}</small><b>{company.email}</b>{f('emailNote')}</span></a>
            <div className="contact-card"><i className="num sm" style={{ background: 'var(--red)' }}>03</i><span><small>{f('officeLabel')}</small><b>{company.address}</b></span></div>
          </div>
        </section>
      );
    case 'contact':
      if (!f('address')) return <section className="sec"><div className="wrap narrow"><EnquiryForm title={f('title')} /></div></section>;
      return (
        <section className="sec">
          <div className="wrap cols" style={gap('clamp(32px, 5vw, 56px)')}>
            <EnquiryForm title={f('title')} />
            <div className="stack" style={gap('18px')}>
              <MapFrame address={f('address')} />
              {f('followTitle') && <div className="follow"><h3>{f('followTitle')}</h3><p>{f('followText')}</p><div className="btn-row"><SocialLinks /></div></div>}
            </div>
          </div>
        </section>
      );
    case 'map': return <section className="sec"><div className="wrap">{f('address') && <MapFrame address={f('address')} />}</div></section>;
    case 'cta': return <CtaBand title={f('title')} text={f('text')} button1={f('button1')} button1Link={f('button1Link')} button2={f('button2')} button2Link={f('button2Link')} />;
    case 'richText': return <section className="sec"><div className="wrap narrow stack prose">{f('title') && (first ? <h1 className="h2">{f('title')}</h1> : <h2 className="h2">{f('title')}</h2>)}<Prose text={f('body')} /></div></section>;
  }
}
