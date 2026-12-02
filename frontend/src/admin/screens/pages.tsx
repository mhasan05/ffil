import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { addSection, createPage, deletePage, duplicatePage, editSections, patchPage, setMenu } from '../../api';
import { SECTION_TYPES, rows, str, type FieldDef } from '../../api/sections';
import { useDb } from '../../api/store';
import type { Page, PublishStatus, Section, SectionType } from '../../api/types';
import { Field } from '../../components/ui';
import { slugify } from '../../lib/format';
import { Badge, Dialog, DraftArea, DraftInput, MediaInput, RowsEditor, Search, Table, move, useAdmin, useParam } from '../kit';

export function Pages() {
  const db = useDb();
  const nav = useNavigate();
  const { run, ask, toast } = useAdmin();
  const [q, setQ] = useParam('q');
  const [draft, setDraft] = useState<{ title: string; slug: string; tpl: string } | null>(null);
  const needle = q.trim().toLowerCase();
  const list = db.pages.filter(p => !needle || `${p.title} ${p.slug}`.toLowerCase().includes(needle));
  const addable = db.pages.filter(p => !db.menu.includes(p.id) && p.status === 'Published' && p.id !== 'not-found');
  const create = async () => {
    if (!draft) return;
    if (!draft.title.trim()) return toast('Enter a page title', true);
    const job = createPage(draft.title.trim(), draft.slug, draft.tpl);
    if (await run(job, 'Page created')) nav('/admin/pages/' + (await job).id);
  };
  return (
    <div className="stack">
      <div className="bar">
        <span className="sub" style={{ flex: '1 1 240px' }}>{db.pages.length} pages · Each page is built from sections you can edit, reorder, hide or add.</span>
        <div className="acts"><Search value={q} onChange={setQ} placeholder="Search pages" /><button type="button" className="btn btn-green" onClick={() => setDraft({ title: '', slug: '', tpl: 'Landing page' })}>+ New page</button></div>
      </div>
      <div className="editor">
        <div className="card-a clip">
          <Table cols="minmax(170px,1.6fr) 90px 70px 90px 90px 210px" width={800} head={['Page', 'Sections', 'Menu', 'Status', 'Updated', 'Actions']}>
            {list.map(p => {
              const inMenu = db.menu.includes(p.id);
              return (
                <div key={p.id} className="tr">
                  <span className="wide"><Link to={'/admin/pages/' + p.id} className="key" style={{ textDecoration: 'none' }}>{p.title}</Link>{p.system && <span className="sys">SYSTEM</span>}<small>{p.slug}</small></span>
                  <span data-l="Sections" style={{ fontSize: 13 }}>{p.sections.length} sections</span>
                  <span data-l="Menu" style={{ fontSize: 13, fontWeight: 600, color: inMenu ? 'var(--green)' : 'var(--faint)' }}>{inMenu ? 'In menu' : '—'}</span>
                  <Badge s={p.status} />
                  <span data-l="Updated" style={{ fontSize: 13, color: 'var(--muted)' }}>{p.updated}</span>
                  <span className="acts wide" style={{ gap: 6 }}>
                    <Link to={'/admin/pages/' + p.id} className="btn btn-navy sm">Edit</Link>
                    <button type="button" className="btn btn-line sm" onClick={() => run(duplicatePage(p.id), 'Page duplicated')}>Duplicate</button>
                    {!p.system && <button type="button" className="icon red" aria-label={'Delete ' + p.title} onClick={() => ask(`Delete “${p.title}”?`, `The page and its sections will be removed. Links to ${p.slug} will show the 404 page.`, 'Delete page', () => run(deletePage(p.id), 'Page deleted'))}>✕</button>}
                  </span>
                </div>
              );
            })}
          </Table>
          {list.length === 0 && <p className="none">No pages match.</p>}
        </div>
        <div className="card-a pad stack" style={{ '--gap': '12px' }}>
          <div><h3>Main menu</h3><span className="sub" style={{ fontSize: 13 }}>Order of links in the website header.</span></div>
          {db.menu.map((id, i) => {
            const label = db.pages.find(p => p.id === id)?.title ?? id;
            return (
              <div key={id} className="menu-row">
                <span>{label}</span>
                <button type="button" className="icon" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => run(setMenu(move(db.menu, i, i - 1)))}>▲</button>
                <button type="button" className="icon" aria-label={`Move ${label} down`} disabled={i === db.menu.length - 1} onClick={() => run(setMenu(move(db.menu, i, i + 1)))}>▼</button>
                <button type="button" className="icon red" aria-label={`Remove ${label}`} onClick={() => run(setMenu(db.menu.filter(x => x !== id)), label + ' removed from menu')}>✕</button>
              </div>
            );
          })}
          <select className="add-select" aria-label="Add page to menu" value="" onChange={e => e.target.value && run(setMenu([...db.menu, e.target.value]), 'Added to menu')}><option value="">+ Add page to menu…</option>{addable.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
        </div>
      </div>
      {draft && (
        <Dialog title="New page" width={520} onClose={() => setDraft(null)}>
          <Field label="Page title"><input placeholder="e.g. Dealer Programme" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value, slug: '/' + slugify(e.target.value) })} /></Field>
          <Field label="URL"><input placeholder="/dealer-programme" value={draft.slug} onChange={e => setDraft({ ...draft, slug: e.target.value })} /></Field>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>Start from</span>
          {[['Landing page', 'Hero, text + image, cards and call to action'], ['Text page', 'Heading and rich text, e.g. policies'], ['Blank', 'Start with no sections']].map(([k, d]) => <button key={k} type="button" className={'choice' + (draft.tpl === k ? ' on' : '')} aria-pressed={draft.tpl === k} onClick={() => setDraft({ ...draft, tpl: k })}><b>{k}</b>{d}</button>)}
          <button type="button" className="btn btn-green" onClick={create}>Create page</button>
        </Dialog>
      )}
    </div>
  );
}

export function PageBuilder() {
  const { id } = useParams();
  const page = useDb().pages.find(p => p.id === id);
  if (!page) return <div className="stack"><Link to="/admin/pages" className="back">← All pages</Link><p className="none card-a">This page was not found.</p></div>;
  return <Builder key={page.id} page={page} />;
}

function Builder({ page }: { page: Page }) {
  const db = useDb();
  const nav = useNavigate();
  const { run, ask, toast } = useAdmin();
  const [open, setOpen] = useState('');
  const [lib, setLib] = useState(false);
  const generated = page.id === 'order' || page.id === 'not-found';
  const inMenu = db.menu.includes(page.id);
  const patch = (p: Partial<Page>, msg?: string) => run(patchPage(page.id, p), msg);
  const setSlug = (v: string) => { const s = slugify(v); if (s) patch({ slug: '/' + s }); else toast('Enter a page URL', true); };
  const publish = (status: PublishStatus) => patch({ status }, status === 'Published' ? page.title + ' published' : 'Saved as draft');
  return (
    <div className="stack">
      <div className="bar">
        <div className="acts" style={{ width: 'auto' }}><Link to="/admin/pages" className="back">← All pages</Link><Badge s={page.status} /><span className="faint">{page.sections.filter(s => s.enabled).length} of {page.sections.length} sections visible · autosaved {page.updated}</span></div>
        <div className="acts"><Link to={page.slug} target="_blank" className="btn btn-line">Preview ↗</Link><button type="button" className="btn btn-line" onClick={() => publish('Draft')}>Save draft</button><button type="button" className="btn btn-green" onClick={() => publish('Published')}>Publish</button></div>
      </div>
      {page.note && <div className="info-note">ⓘ {page.note}</div>}
      <div className="editor">
        <div className="stack" style={{ '--gap': '10px' }}>
          {page.sections.map((s, i) => <SectionCard key={s.id} page={page} s={s} i={i} open={open === s.id} toggle={() => setOpen(open === s.id ? '' : s.id)} />)}
          {page.sections.length === 0 && <div className="none card-a">{generated ? 'This page is generated automatically.' : 'This page has no sections yet.'}</div>}
          {!generated && <button type="button" className="add-sec" onClick={() => setLib(true)}>+ Add section</button>}
        </div>
        <div className="stack rail">
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Page settings</h3>
            <Field label="Title"><DraftInput value={page.title} onCommit={v => (v.trim() ? patch({ title: v.trim() }) : toast('A page needs a title', true))} /></Field>
            <Field label="URL"><DraftInput value={page.slug} disabled={page.builtIn} onCommit={setSlug} /></Field>
            <Field label="Status"><select value={page.status} disabled={page.system} onChange={e => publish(e.target.value as PublishStatus)}><option>Published</option><option>Draft</option></select></Field>
            <label className="switch">Show in main menu<input type="checkbox" checked={inMenu} onChange={() => run(setMenu(inMenu ? db.menu.filter(x => x !== page.id) : [...db.menu, page.id]), inMenu ? 'Removed from menu' : 'Added to main menu')} /></label>
          </div>
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>SEO</h3>
            <Field label="Meta title"><DraftInput value={page.seoTitle} onCommit={v => patch({ seoTitle: v })} /></Field>
            <Field label={`Meta description (${page.seoDesc.length} / 160)`}><DraftArea value={page.seoDesc} onCommit={v => patch({ seoDesc: v })} /></Field>
            <div className="serp"><span>{db.siteUrl.replace(/^https?:\/\//, '')}{page.slug === '/' ? '' : page.slug}</span><b>{page.seoTitle || page.title}</b><span>{page.seoDesc || 'Add a meta description to control how this page appears in search results.'}</span></div>
          </div>
          {!page.system && <button type="button" className="btn btn-danger" onClick={() => ask(`Delete “${page.title}”?`, 'This cannot be undone.', 'Delete page', async () => { if (await run(deletePage(page.id), 'Page deleted')) nav('/admin/pages'); })}>Delete page</button>}
        </div>
      </div>
      {lib && (
        <Dialog title="Add a section" width={760} onClose={() => setLib(false)}>
          <div className="grid fill" style={{ '--min': '210px' }}>
            {(Object.keys(SECTION_TYPES) as SectionType[]).map(t => (
              <button key={t} type="button" className="choice" style={{ alignSelf: 'stretch' }} onClick={async () => { const job = addSection(page.id, t); if (await run(job, SECTION_TYPES[t].label + ' added')) setOpen(await job); setLib(false); }}><b>{SECTION_TYPES[t].label}</b>{SECTION_TYPES[t].desc}</button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function SectionCard({ page, s, i, open, toggle }: { page: Page; s: Section; i: number; open: boolean; toggle: () => void }) {
  const { run, ask } = useAdmin();
  const def = SECTION_TYPES[s.type];
  const edit = (fn: (list: Section[]) => void, msg?: string) => run(editSections(page.id, fn), msg);
  const summary = str(s, 'title') || str(s, 'eyebrow') || (rows(s).length ? rows(s).length + ' items' : '') || str(s, 'address');
  const swap = (a: number, b: number) => edit(l => { [l[a], l[b]] = [l[b], l[a]]; });
  return (
    <div className={'secn' + (open ? ' open' : '') + (s.enabled ? '' : ' off')}>
      <div className="secn-head">
        <span className="n">{i + 1}</span>
        <button type="button" className="name" aria-expanded={open} onClick={toggle}>{def.label}<small>{summary}</small></button>
        <button type="button" className={'eye' + (s.enabled ? ' on' : '')} aria-pressed={s.enabled} onClick={() => edit(l => { l[i].enabled = !s.enabled; }, def.label + (s.enabled ? ' hidden' : ' visible'))}>{s.enabled ? 'Visible' : 'Hidden'}</button>
        <button type="button" className="icon" aria-label="Move up" disabled={i === 0} onClick={() => swap(i, i - 1)}>▲</button>
        <button type="button" className="icon" aria-label="Move down" disabled={i === page.sections.length - 1} onClick={() => swap(i, i + 1)}>▼</button>
        <button type="button" className="icon" aria-label="Duplicate" title="Duplicate" onClick={() => edit(l => { l.splice(i + 1, 0, { ...structuredClone(s), id: s.id + '-' + Date.now() }); }, 'Section duplicated')}>⧉</button>
        <button type="button" className="icon red" aria-label="Remove" onClick={() => ask(`Remove ${def.label}?`, `This section and its content will be removed from ${page.title}.`, 'Remove', () => edit(l => { l.splice(i, 1); }, 'Section removed'))}>✕</button>
        <button type="button" className="icon chev" aria-label={open ? 'Collapse' : 'Expand'} onClick={toggle}>{open ? '▴' : '▾'}</button>
      </div>
      {open && <div className="secn-body">{def.fields.length === 0 && <span className="sub">This section fills itself from your catalogue. There is nothing to edit here.</span>}{def.fields.map(f => <FieldEditor key={f.key} def={f} s={s} save={v => edit(l => { const x = l.find(y => y.id === s.id); if (x) x.fields[f.key] = v; })} />)}</div>}
    </div>
  );
}

function FieldEditor({ def, s, save }: { def: FieldDef; s: Section; save: (v: Section['fields'][string]) => void }) {
  const value = str(s, def.key);
  const help = def.help && <span className="faint" style={{ fontWeight: 400 }}>{def.help}</span>;
  if (def.kind === 'text') return <Field label={def.label}><DraftInput value={value} onCommit={save} />{help}</Field>;
  if (def.kind === 'area') return <Field label={def.label}><DraftArea value={value} onCommit={save} style={def.help ? { minHeight: 160 } : undefined} />{help}</Field>;
  if (def.kind === 'select') return <Field label={def.label}><select value={value} onChange={e => save(e.target.value)}>{def.options!.map(o => <option key={o}>{o}</option>)}</select></Field>;
  return (
    <div className="stack" style={{ '--gap': '6px' }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-2)' }}>{def.label}</span>
      {def.kind === 'media' ? <MediaInput label={def.label} value={value} onCommit={save} /> : <RowsEditor columns={def.columns!} value={rows(s, def.key)} onChange={save} />}
    </div>
  );
}
