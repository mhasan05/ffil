import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteArticle, deleteEnquiry, deleteMedia, enquiryToDealer, replyToEnquiry, saveArticle, setEnquiryStatus } from '../../api';
import { useDb } from '../../api/store';
import type { Article, PublishStatus } from '../../api/types';
import { Field } from '../../components/ui';
import { upload } from '../../lib/files';
import { errorText, isVideo, longDate, sized, telHref, today } from '../../lib/format';
import { ANY_MEDIA, Badge, FileButton, MediaPicker, Search, Tabs, Thumb, useAdmin, useParam } from '../kit';

/* ---------- news ---------- */
export function NewsList() {
  const db = useDb();
  const { run, ask } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const [q, setQ] = useParam('q');
  const list = db.news.filter(n => (tab === 'All' || n.status === tab) && n.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="stack">
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', 'Published', 'Draft'].map(t => ({ id: t, label: t, n: t === 'All' ? db.news.length : db.news.filter(n => n.status === t).length }))} />
        <div className="acts"><Search value={q} onChange={setQ} placeholder="Search articles" /><Link to="/admin/news/new" className="btn btn-green">+ New article</Link></div>
      </div>
      <div className="card-a clip">
        {list.map(n => (
          <div key={n.id} className="news-row">
            {n.img ? <img src={sized(n.img, 300)} alt="" loading="lazy" /> : <span className="ph" />}
            <div><h4>{n.title}</h4><p><Badge s={n.status} />{n.cat} · {longDate(n.date)}</p></div>
            <span className="acts" style={{ gap: 6 }}>
              <Link to={'/admin/news/' + n.id} className="btn btn-line sm">Edit</Link>
              <button type="button" className="btn btn-danger sm" onClick={() => ask(`Delete “${n.title}”?`, 'The article will be removed from the website.', 'Delete', () => run(deleteArticle(n.id), 'Article deleted'))}>Delete</button>
            </span>
          </div>
        ))}
        {list.length === 0 && <p className="none">No articles match.</p>}
      </div>
    </div>
  );
}

export function ArticleEditor() {
  const { id } = useParams();
  const db = useDb();
  const found = db.news.find(n => n.id === id);
  const cats = db.settings.content.newsCategories;
  if (id !== 'new' && !found) return <div className="stack"><Link to="/admin/news" className="back">← All articles</Link><p className="none card-a">This article was not found.</p></div>;
  return <ArticleForm key={id} initial={found ?? { id: '', title: '', cat: cats[0] ?? 'Company', date: today(), excerpt: '', body: '', img: '', status: 'Draft' }} />;
}

function ArticleForm({ initial }: { initial: Article }) {
  const { media, settings } = useDb();
  const cats = settings.content.newsCategories;
  const nav = useNavigate();
  const { run } = useAdmin();
  const [a, setA] = useState(initial);
  const [tried, setTried] = useState(false);
  const [picking, setPicking] = useState<'cover' | 'body' | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const up = (patch: Partial<Article>) => setA(x => ({ ...x, ...patch }));

  const save = async (status: PublishStatus) => {
    setTried(true);
    if (!a.title.trim()) return;
    if (await run(saveArticle({ ...a, title: a.title.trim(), date: a.date || today(), status }), status === 'Published' ? 'Article published' : 'Draft saved')) nav('/admin/news');
  };
  /** Wrap the selected text, or start the current line, with formatting marks. */
  const mark = (before: string, after = '', sample = '') => {
    const t = area.current;
    if (!t) return;
    const { selectionStart: s, selectionEnd: e } = t;
    const picked = a.body.slice(s, e) || sample;
    const isBlock = /^(## |- |> )$/.test(before);
    const lead = isBlock && s > 0 && !a.body.slice(0, s).endsWith('\n\n') ? (a.body[s - 1] === '\n' ? '\n' : '\n\n') : '';
    const inner = before === '- ' ? picked.split('\n').join('\n- ') : picked;
    up({ body: a.body.slice(0, s) + lead + before + inner + after + a.body.slice(e) });
    const at = s + lead.length + before.length;
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(at, at + inner.length); });
  };

  return (
    <div className="stack">
      <div className="bar">
        <Link to="/admin/news" className="back">← All articles</Link>
        <div className="acts"><button type="button" className="btn btn-line" onClick={() => save('Draft')}>Save draft</button><button type="button" className="btn btn-green" onClick={() => save('Published')}>Publish</button></div>
      </div>
      <div className="editor">
        <div className="card-a pad stack" style={{ '--gap': '14px' }}>
          <input className={'inp' + (tried && !a.title.trim() ? ' bad' : '')} aria-label="Article title" placeholder="Article title" style={{ height: 56, fontFamily: 'var(--head)', fontWeight: 800, fontSize: 20, color: 'var(--navy)' }} value={a.title} onChange={e => up({ title: e.target.value })} />
          {tried && !a.title.trim() && <span className="field-err">A title is required.</span>}
          <Field label="Excerpt"><textarea placeholder="Short summary for news cards" value={a.excerpt} onChange={e => up({ excerpt: e.target.value })} /></Field>
          <div className="rte">
            <div>
              <button type="button" onClick={() => mark('**', '**', 'bold text')}>B</button>
              <button type="button" style={{ fontStyle: 'italic' }} onClick={() => mark('*', '*', 'italic text')}>I</button>
              <button type="button" onClick={() => mark('## ', '\n\n', 'Heading')}>H2</button>
              <button type="button" onClick={() => mark('- ', '\n\n', 'List item')}>• List</button>
              <button type="button" onClick={() => mark('> ', '\n\n', 'Quote')}>“ Quote</button>
              <button type="button" onClick={() => mark('[', '](https://)', 'link text')}>Link</button>
              <button type="button" onClick={() => setPicking('body')}>Image</button>
            </div>
            <textarea ref={area} aria-label="Article body" placeholder="Write the article…" value={a.body} onChange={e => up({ body: e.target.value })} />
          </div>
        </div>
        <div className="stack rail">
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Details</h3>
            <Field label="Category"><select value={a.cat} onChange={e => up({ cat: e.target.value })}>{(cats.includes(a.cat) ? cats : [a.cat, ...cats]).map(c => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Publish date"><input type="date" value={a.date} onChange={e => up({ date: e.target.value })} /></Field>
            <span className="sub" style={{ fontSize: 13 }}>Status: <Badge s={a.status} /></span>
          </div>
          <div className="card-a pad stack" style={{ '--gap': '12px' }}>
            <h3>Cover image</h3>
            {a.img ? <img className="photo" style={{ aspectRatio: '16/10', borderRadius: 10 }} src={a.img} alt="" /> : <div className="drop" style={{ aspectRatio: '16/10', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Choose from library below</div>}
            <div className="pick">{media.filter(m => !/\.(pdf|mp4|webm)$/i.test(m.url)).slice(0, 8).map(m => <button key={m.id} type="button" aria-label={'Use ' + m.name} className={a.img === m.url ? 'on' : ''} onClick={() => up({ img: m.url })}><img src={sized(m.url, 200)} alt="" /></button>)}</div>
            <div className="acts"><button type="button" className="btn btn-line sm" onClick={() => setPicking('cover')}>Full library</button>{a.img && <button type="button" className="btn btn-danger sm" onClick={() => up({ img: '' })}>Remove</button>}</div>
          </div>
        </div>
      </div>
      {picking && <MediaPicker onClose={() => setPicking(null)} onPick={url => { if (picking === 'cover') up({ img: url }); else mark('![', `](${url})`, 'Photo'); setPicking(null); }} />}
    </div>
  );
}

/* ---------- media ---------- */
export function MediaLibrary() {
  const { media } = useDb();
  const { run, ask, toast } = useAdmin();
  const [q, setQ] = useParam('q');
  const [sel, setSel] = useState('');
  const list = media.filter(m => m.name.toLowerCase().includes(q.trim().toLowerCase()));
  const cur = media.find(m => m.id === sel);
  const [busy, setBusy] = useState(false);
  const add = async (f: File) => {
    setBusy(true);
    try { await upload(f); toast(f.name + ' uploaded'); } catch (x) { toast(errorText(x), true); }
    setBusy(false);
  };
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(new URL(url, location.href).href); toast('URL copied'); } catch { toast('Could not copy the URL', true); } };
  return (
    <div className="stack">
      <div className="bar"><span className="sub">{media.length} files</span><div className="acts"><Search value={q} onChange={setQ} placeholder="Search files" /><FileButton label={busy ? 'Uploading…' : '↑ Upload'} className="btn btn-green" accept={ANY_MEDIA} disabled={busy} onFile={add} /></div></div>
      <div className={'media' + (cur ? ' open' : '')}>
        <div className="media-grid">{list.map(m => <button key={m.id} type="button" className={sel === m.id ? 'on' : ''} onClick={() => setSel(m.id)}><Thumb url={m.url} w={400} /><span>{m.name}<small>{m.size}</small></span></button>)}</div>
        {cur && (
          <div className="card-a pad stack detail" style={{ '--gap': '12px' }}>
            <div className="bar"><h3 style={{ fontSize: 15 }}>File details</h3><button type="button" className="x" aria-label="Close" onClick={() => setSel('')}>✕</button></div>
            {isVideo(cur.url) ? <video src={cur.url} controls style={{ width: '100%' }} /> : <Thumb url={cur.url} w={1200} />}
            <div className="stack" style={{ '--gap': '6px', fontSize: 13, overflowWrap: 'anywhere' }}><span><span className="faint">Name</span> {cur.name}</span><span><span className="faint">Size</span> {cur.size}</span></div>
            <div className="acts"><button type="button" className="btn btn-line" style={{ flex: 1 }} onClick={() => copy(cur.url)}>Copy URL</button><button type="button" className="btn btn-danger" style={{ flex: 1 }} onClick={() => ask(`Delete ${cur.name}?`, 'Pages that use this file will show a gap until you choose another.', 'Delete', () => run(deleteMedia(cur.id), 'File deleted'))}>Delete</button></div>
          </div>
        )}
      </div>
      {list.length === 0 && <p className="none card-a">No files match.</p>}
    </div>
  );
}

/* ---------- enquiries ---------- */
export function Enquiries() {
  const db = useDb();
  const { run, ask, toast } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const [q, setQ] = useParam('q');
  const [id, setId] = useParam('id');
  const [reply, setReply] = useState('');
  const needle = q.trim().toLowerCase();
  const list = db.enquiries.filter(e => (tab === 'All' || e.status === tab) && (!needle || `${e.name} ${e.subject} ${e.message}`.toLowerCase().includes(needle)));
  const cur = db.enquiries.find(e => e.id === id) ?? list[0];
  const open = (x: string) => { setId(x); setReply(''); };
  const send = async () => {
    if (!reply.trim()) return toast('Write a reply first', true);
    const job = replyToEnquiry(cur.id, reply.trim());
    if (!(await run(job))) return;
    setReply('');
    const sent = (await job).replies?.at(-1)?.sent;
    toast(sent ? 'Reply emailed to ' + cur.name : cur.email ? 'Reply saved, but the email could not be sent' : 'Reply saved. No email address: please call them.', !sent && !!cur.email);
  };
  return (
    <div className="stack">
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', 'New', 'Replied', 'Closed'].map(t => ({ id: t, label: t, n: t === 'All' ? db.enquiries.length : db.enquiries.filter(e => e.status === t).length }))} />
        <Search value={q} onChange={setQ} placeholder="Search enquiries" />
      </div>
      <div className={'inbox' + (id && cur ? ' reading' : '')}>
        <div className="card-a clip list">
          {list.map(e => (
            <button key={e.id} type="button" className={'item' + (cur?.id === e.id ? ' on' : '') + (e.status === 'New' ? ' new' : '')} onClick={() => open(e.id)}>
              <span className="bar" style={{ flexWrap: 'nowrap' }}><b>{e.name}</b><span className="faint" style={{ whiteSpace: 'nowrap' }}>{e.date}</span></span>
              <strong>{e.subject}</strong>
              <span className="acts" style={{ gap: 6, width: 'auto' }}><Badge s={e.status} /><span className="faint" style={{ color: 'var(--muted)' }}>{e.type}</span></span>
            </button>
          ))}
          {list.length === 0 && <p className="none">No enquiries here.</p>}
        </div>
        {cur && (
          <div className="card-a pad stack read">
            <button type="button" className="back to-list" onClick={() => open('')}>← All enquiries</button>
            <div className="bar" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}><span className="eyebrow-a" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--green)' }}>{cur.type}</span><h2 style={{ fontSize: 20, color: 'var(--navy)', overflowWrap: 'anywhere' }}>{cur.subject}</h2></div>
              <div className="acts" style={{ gap: 6 }}>
                {db.me?.areas.includes('dealers') && /dealer|distribut/i.test(cur.type) && <button type="button" className="btn btn-line sm" onClick={() => run(enquiryToDealer(cur.id), 'Added to dealer applications')}>Add to dealers</button>}
                {cur.status === 'Closed'
                  ? <button type="button" className="btn btn-line sm" onClick={() => run(setEnquiryStatus(cur.id, 'New'), 'Enquiry reopened')}>Reopen</button>
                  : <button type="button" className="btn btn-line sm" onClick={() => run(setEnquiryStatus(cur.id, 'Closed'), 'Marked closed')}>Mark closed</button>}
                <button type="button" className="btn btn-danger sm" onClick={() => ask('Delete this enquiry?', 'It will be permanently removed from the inbox.', 'Delete', async () => { if (await run(deleteEnquiry(cur.id), 'Enquiry deleted')) open(''); })}>Delete</button>
              </div>
            </div>
            <div className="from"><span><span style={{ color: 'var(--faint)' }}>From</span> <strong>{cur.name}</strong></span><a href={telHref(cur.phone)} style={{ fontWeight: 600 }}>{cur.phone}</a>{cur.email && <a href={'mailto:' + cur.email}>{cur.email}</a>}<span style={{ color: 'var(--faint)' }}>{cur.date}</span><Badge s={cur.status} /></div>
            <p className="msg">{cur.message}</p>
            {cur.replies?.map((r, i) => <div key={i} className="reply"><small>Reply · {r.d}{r.sent ? ' · emailed' : ' · not emailed'}</small>{r.t}</div>)}
            <div className="stack" style={{ '--gap': '10px', paddingTop: 14, borderTop: '1px solid var(--line)' }}>
              <textarea className="inp" style={{ minHeight: 110 }} aria-label="Reply" placeholder={!cur.email ? 'No email address was given. Anything written here is only saved.' : db.mailEnabled ? `Write a reply. It is emailed to ${cur.email}.` : 'Email is not set up on the server. Anything written here is only saved.'} value={reply} onChange={e => setReply(e.target.value)} />
              <button type="button" className="btn btn-green" style={{ alignSelf: 'flex-end' }} onClick={send}>Send reply</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
