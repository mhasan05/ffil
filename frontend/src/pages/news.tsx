import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { publishedNews } from '../api/selectors';
import { useDb } from '../api/store';
import { useSeo } from '../components/layout';
import { NewsCard, Pager } from '../components/ui';
import { Prose } from '../components/Prose';
import { longDate } from '../lib/format';
import NotFound from './NotFound';

export function NewsIndex({ title, desc, perPage }: { title: string; desc: string; perPage: number }) {
  const all = publishedNews(useDb());
  const [cat, setCat] = useState('All');
  const [page, setPage] = useState(1);
  const featured = all[0];
  const chips = ['All', ...new Set(all.map(n => n.cat))];
  const list = cat === 'All' ? all.slice(1) : all.filter(n => n.cat === cat);
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const at = Math.min(page, pages);
  return (
    <>
      <section style={{ padding: 'clamp(40px, 6vw, 80px) 0 0', background: 'var(--surface)' }}>
        <div className="wrap stack plain" style={{ '--gap': '16px' }}>
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><b>{title}</b></nav>
          <h1 style={{ fontSize: 'clamp(36px, 4.6vw, 58px)', lineHeight: 1.05, letterSpacing: '-.025em', color: 'var(--navy)' }}>{title}</h1>
          {desc && <p className="lead" style={{ maxWidth: 620 }}>{desc}</p>}
        </div>
        {featured && (
          <div className="wrap" style={{ paddingTop: 40 }}>
            <Link to={'/news/' + featured.id} className="featured">
              {featured.img && <img src={featured.img} alt="" />}
              <div>
                <div className="meta"><span className="flag">FEATURED</span><b>{featured.cat}</b><span>{longDate(featured.date)}</span></div>
                <h2>{featured.title}</h2>
                <p className="copy">{featured.excerpt}</p>
                <span className="go" style={{ fontFamily: 'var(--head)', fontWeight: 700, fontSize: 15, color: 'var(--green)' }}>Read Article →</span>
              </div>
            </Link>
          </div>
        )}
      </section>
      <section className="sec" style={{ paddingTop: 'clamp(96px, 10vw, 128px)' }}>
        <div className="wrap stack" style={{ '--gap': '32px' }}>
          <div className="pills scroll">{chips.map(c => <button key={c} type="button" className={c === cat ? 'on' : ''} aria-pressed={c === cat} onClick={() => { setCat(c); setPage(1); }}>{c}</button>)}</div>
          <div className="cols fill" style={{ '--min': '320px', '--gap': '24px' }}>{list.slice((at - 1) * perPage, at * perPage).map(n => <NewsCard key={n.id} n={n} />)}</div>
          <Pager page={at} pages={pages} go={setPage} />
        </div>
      </section>
    </>
  );
}

export function ArticlePage() {
  const { id } = useParams();
  const db = useDb();
  const { content } = db.settings;
  const all = publishedNews(db);
  const a = all.find(n => n.id === id);
  const [copied, setCopied] = useState('');
  useSeo((a?.title ?? 'News') + ' | Foster Feed Industries Ltd.', a?.excerpt, { noindex: !a, image: a?.img });
  if (!a) return <NotFound />;
  const url = encodeURIComponent(location.href);
  const minutes = Math.max(1, Math.round((a.excerpt + ' ' + a.body).split(/\s+/).length / 200));
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setCopied(a.id); } catch { prompt('Copy this link', location.href); }
  };
  return (
    <>
      <article className="article" style={{ padding: 'clamp(32px, 5vw, 64px) 0 clamp(64px, 8vw, 96px)' }}>
        <div className="wrap narrow stack">
          <Link to="/news" className="link-btn" style={{ alignSelf: 'flex-start', color: 'var(--navy)', textDecoration: 'none' }}>← Back to News</Link>
          <div className="meta" style={{ fontSize: 14 }}><span style={{ padding: '5px 10px', borderRadius: 6, background: 'var(--green-tint)', color: 'var(--green)', fontWeight: 700 }}>{a.cat}</span><span>{longDate(a.date)}</span><span>· {minutes} min read</span></div>
          <h1>{a.title}</h1>
          <div className="byline"><i aria-hidden="true">FF</i><div><b>{content.newsAuthor}</b>{content.newsAuthorNote}</div></div>
        </div>
        {a.img && <div className="cover"><img className="photo" src={a.img} alt="" /></div>}
        <div className="wrap narrow">
          <div className="stack prose">
            {a.excerpt && <p className="first">{a.excerpt}</p>}
            <Prose text={a.body} />
          </div>
          <div className="share">
            <span>Share</span>
            <a href={'https://www.facebook.com/sharer/sharer.php?u=' + url} target="_blank" rel="noreferrer">Facebook</a>
            <a href={'https://www.linkedin.com/sharing/share-offsite/?url=' + url} target="_blank" rel="noreferrer">LinkedIn</a>
            <a href={'https://wa.me/?text=' + encodeURIComponent(a.title + ' ') + url} target="_blank" rel="noreferrer">WhatsApp</a>
            <button type="button" onClick={copy}>{copied === a.id ? 'Link copied ✓' : 'Copy link'}</button>
          </div>
        </div>
      </article>
      <section className="sec tint" style={{ borderBottom: 0 }}>
        <div className="wrap stack" style={{ '--gap': '32px' }}>
          <h2 className="h2 xs">Related News</h2>
          <div className="cols" style={{ '--min': '300px', '--gap': '24px' }}>{all.filter(n => n.id !== a.id).slice(0, 3).map(n => <NewsCard key={n.id} n={n} brief />)}</div>
        </div>
      </section>
    </>
  );
}
