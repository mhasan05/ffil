import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { addCategory, deleteCategory, deleteProduct, patchCategory, patchProduct, saveProduct } from '../../api';
import { SHELF_LIFE, STORAGE } from '../../api/catalogue';
import { categoryOf } from '../../api/selectors';
import { useDb } from '../../api/store';
import type { KV, Product } from '../../api/types';
import { FeedPack, Field } from '../../components/ui';
import { uploadImage } from '../../lib/files';
import { digits, errorText, sized, taka } from '../../lib/format';
import { Badge, DraftArea, DraftInput, FileButton, Search, Table, Tabs, useAdmin, useParam } from '../kit';

export function Products() {
  const db = useDb();
  const { run, ask } = useAdmin();
  const [tab, setTab] = useParam('tab', 'all');
  const [q, setQ] = useParam('q');
  const { lowStockAt } = db.settings.notify;
  const match: Record<string, (p: Product) => boolean> = { all: () => true, low: p => p.stock < lowStockAt, draft: p => p.status === 'Draft', ...Object.fromEntries(db.categories.map(c => [c.id, (p: Product) => p.cat === c.id])) };
  const tabs = [['all', 'All'], ...db.categories.map(c => [c.id, c.name]), ['low', 'Low stock'], ['draft', 'Drafts']];
  const needle = q.trim().toLowerCase();
  const list = db.products.filter(p => (match[tab] ?? match.all)(p) && (!needle || `${p.name} ${p.code}`.toLowerCase().includes(needle)));
  return (
    <div className="stack">
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={tabs.map(([id, label]) => ({ id, label, n: db.products.filter(match[id]).length }))} />
        <div className="acts"><Search value={q} onChange={setQ} placeholder="Search name or code" /><Link to="/admin/products/new" className="btn btn-green">+ Add product</Link></div>
      </div>
      <div className="card-a clip">
        <Table cols="minmax(210px,1.6fr) 100px 110px 130px 60px 90px 40px 140px" width={1060} head={['Product', 'Code', 'Packs', 'Price', 'Stock', 'Status', '', 'Actions']}>
          {list.map(p => {
            const c = categoryOf(db, p.cat);
            const prices = p.packs.map(x => x.price);
            const lo = Math.min(...prices), hi = Math.max(...prices);
            return (
              <div key={p.id} className="tr">
                <span className="wide two"><span className="thumb-a" style={{ width: 40, height: 40, borderRadius: 8, background: '#F3F6F3', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>{p.image ? <img src={p.image} alt="" /> : <span className="mini-bag" style={{ width: 20, height: 26, borderBottomWidth: 5, borderColor: c.color }} />}</span><span><b>{p.name}</b><small style={{ color: c.color, fontWeight: 600 }}>{c.name}</small></span></span>
                <span data-l="Code" style={{ fontSize: 13, color: 'var(--muted)' }}>{p.code}</span>
                <span data-l="Packs" style={{ fontSize: 13 }}>{p.packs.map(x => x.size).join(', ')}</span>
                <span data-l="Price" style={{ fontSize: 13, fontWeight: 600 }}>{lo < 1 ? <span style={{ color: 'var(--red)' }}>No price yet</span> : <>{taka(lo)}{hi > lo && ' – ' + taka(hi)}</>}</span>
                <b data-l="Stock" style={{ color: p.stock < lowStockAt ? 'var(--red)' : undefined }}>{p.stock}</b>
                <Badge s={p.status} title="Toggle publish" onClick={() => run(patchProduct(p.id, { status: p.status === 'Published' ? 'Draft' : 'Published' }), p.status === 'Published' ? 'Product unpublished' : 'Product published')} />
                <button type="button" aria-label={p.featured ? 'Remove from homepage' : 'Feature on homepage'} aria-pressed={p.featured} title="Featured on homepage" style={{ border: 0, background: 'none', padding: 4, fontSize: 18, textAlign: 'left', color: p.featured ? '#E0A100' : '#C5D2C8' }} onClick={() => run(patchProduct(p.id, { featured: !p.featured }), p.featured ? 'Removed from featured' : 'Added to homepage featured')}>{p.featured ? '★' : '☆'}</button>
                <span className="acts wide" style={{ gap: 6 }}>
                  <Link to={'/admin/products/' + p.id} className="btn btn-line sm">Edit</Link>
                  <button type="button" className="btn btn-danger sm" onClick={() => ask(`Delete ${p.name}?`, 'This removes the product from the website catalogue. This cannot be undone.', 'Delete', () => run(deleteProduct(p.id), 'Product deleted'))}>Delete</button>
                </span>
              </div>
            );
          })}
        </Table>
        {list.length === 0 && <p className="none">No products match.</p>}
      </div>
    </div>
  );
}

export function ProductEditor() {
  const { id } = useParams();
  const db = useDb();
  const found = db.products.find(p => p.id === id);
  if (id !== 'new' && !found) return <div className="stack"><Link to="/admin/products" className="back">← All products</Link><p className="none card-a">This product was not found.</p></div>;
  const blank: Product = { id: '', name: '', code: '', cat: db.categories[0]?.id ?? '', form: 'Pellet', stage: '', shelfLife: SHELF_LIFE, storage: STORAGE, short: '', overview: '', packs: [{ size: '50 kg', price: 0 }], nutrition: [{ k: 'Crude Protein (min)', v: '' }], feeding: [{ k: '', v: '' }], benefits: [''], stock: 0, status: 'Draft', featured: false };
  return <ProductForm key={id} initial={found ?? blank} />;
}

function ProductForm({ initial }: { initial: Product }) {
  const db = useDb();
  const nav = useNavigate();
  const { run, toast } = useAdmin();
  const [e, setE] = useState<Product>(() => structuredClone(initial));
  const [tried, setTried] = useState(false);
  const up = (patch: Partial<Product>) => setE(x => ({ ...x, ...patch }));
  const text = (k: 'name' | 'code' | 'form' | 'stage' | 'short' | 'overview' | 'cat' | 'shelfLife' | 'storage') => ({ value: e[k], onChange: (ev: { target: { value: string } }) => up({ [k]: ev.target.value }) });
  const sizes = e.packs.map(p => p.size.trim().toLowerCase());
  const badPacks = e.packs.length === 0 || e.packs.some(p => !p.size.trim() || (e.status === 'Published' && !(p.price > 0))) || new Set(sizes).size !== sizes.length;

  const save = async () => {
    setTried(true);
    if (!e.name.trim() || !e.code.trim() || badPacks) return toast('Please fix the highlighted fields', true);
    const clean = (rows: KV[]) => rows.filter(r => r.k.trim() || r.v.trim());
    const ready: Product = { ...e, name: e.name.trim(), code: e.code.trim(), packs: e.packs.map(p => ({ ...p, size: p.size.trim() })), nutrition: clean(e.nutrition), feeding: clean(e.feeding), benefits: e.benefits.filter(b => b.trim()) };
    if (await run(saveProduct(ready), e.id ? 'Product saved' : 'Product created')) nav('/admin/products');
  };
  const pickImage = async (f: File) => { try { const image = await uploadImage(f, 1200); up({ image }); toast('Photo uploaded. Save the product to publish it.'); } catch (x) { toast(errorText(x), true); } };

  const pairs = (key: 'nutrition' | 'feeding', title: string, pk: string, pv: string) => (
    <div className="card-a pad stack" style={{ '--gap': '12px' }}>
      <div className="bar"><h3>{title}</h3><button type="button" className="link-btn" onClick={() => up({ [key]: [...e[key], { k: '', v: '' }] })}>+ Add row</button></div>
      {e[key].map((r, i) => {
        const set = (patch: Partial<KV>) => up({ [key]: e[key].map((x, j) => (j === i ? { ...x, ...patch } : x)) });
        return <div key={i} className="pair"><input className="inp" aria-label={pk} placeholder={pk} value={r.k} onChange={ev => set({ k: ev.target.value })} /><input className="inp" aria-label={pv} placeholder={pv} value={r.v} onChange={ev => set({ v: ev.target.value })} /><button type="button" className="icon red" aria-label="Remove row" onClick={() => up({ [key]: e[key].filter((_, j) => j !== i) })}>✕</button></div>;
      })}
    </div>
  );

  return (
    <div className="stack">
      <div className="bar">
        <Link to="/admin/products" className="back">← All products</Link>
        <div className="acts"><Link to="/admin/products" className="btn btn-line">Cancel</Link><button type="button" className="btn btn-green" onClick={save}>Save product</button></div>
      </div>
      <div className="editor">
        <div className="stack">
          <div className="card-a pad grid" style={{ '--min': '220px' }}>
            <h3 className="full">Basic information</h3>
            <Field label="Product name *" error={tried && !e.name.trim() && 'Enter a name.'}><input placeholder="e.g. Broiler Starter" {...text('name')} /></Field>
            <Field label="Product code *" error={tried && !e.code.trim() && 'Enter a code.'}><input placeholder="FF-XX 000" {...text('code')} /></Field>
            <Field label="Category"><select {...text('cat')}>{db.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Feed form"><input placeholder="Pellet / Crumble / Floating 2 mm" {...text('form')} /></Field>
            <Field label="Recommended stage"><input placeholder="Day 1 – 10" {...text('stage')} /></Field>
            <Field label="Shelf life"><input {...text('shelfLife')} /></Field>
            <Field full label="Storage"><input {...text('storage')} /></Field>
            <Field full label="Short description"><input placeholder="One line shown on product cards" {...text('short')} /></Field>
            <Field full label="Overview"><textarea {...text('overview')} /></Field>
          </div>
          <div className="card-a pad stack" style={{ '--gap': '12px' }}>
            <div className="bar"><h3>Pack sizes &amp; prices *</h3><button type="button" className="link-btn" onClick={() => up({ packs: [...e.packs, { size: '', price: 0 }] })}>+ Add pack</button></div>
            {e.packs.map((r, i) => {
              const set = (patch: Partial<typeof r>) => up({ packs: e.packs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return <div key={i} className="pair"><input className="inp" aria-label="Pack size" placeholder="Pack size (e.g. 50 kg)" value={r.size} onChange={ev => set({ size: ev.target.value })} /><input className="inp" aria-label="Price in taka" inputMode="numeric" placeholder="Price ৳" value={r.price || ''} onChange={ev => set({ price: Number(digits(ev.target.value)) })} /><button type="button" className="icon red" aria-label="Remove pack" onClick={() => up({ packs: e.packs.filter((_, j) => j !== i) })}>✕</button></div>;
            })}
            {tried && badPacks && <span className="field-err">{e.status === 'Published' ? 'Add at least one pack. Each needs a different size and a price.' : 'Add at least one pack. Each needs a different size.'}</span>}
          </div>
          {pairs('nutrition', 'Nutritional information', 'Parameter', 'Value')}
          {pairs('feeding', 'Feeding guidelines', 'Stage / age', 'Amount')}
          <div className="card-a pad stack" style={{ '--gap': '12px' }}>
            <div className="bar"><h3>Key benefits</h3><button type="button" className="link-btn" onClick={() => up({ benefits: [...e.benefits, ''] })}>+ Add benefit</button></div>
            {e.benefits.map((b, i) => <div key={i} className="pair solo"><input className="inp" aria-label="Benefit" placeholder="Benefit" value={b} onChange={ev => up({ benefits: e.benefits.map((x, j) => (j === i ? ev.target.value : x)) })} /><button type="button" className="icon red" aria-label="Remove benefit" onClick={() => up({ benefits: e.benefits.filter((_, j) => j !== i) })}>✕</button></div>)}
          </div>
        </div>
        <div className="stack rail">
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Publishing</h3>
            <Field label="Status"><select value={e.status} onChange={ev => up({ status: ev.target.value as Product['status'] })}><option>Published</option><option>Draft</option></select></Field>
            <label className="switch">Feature on homepage<input type="checkbox" checked={e.featured} onChange={ev => up({ featured: ev.target.checked })} /></label>
            <Field label="Stock (bags)"><input inputMode="numeric" value={e.stock} onChange={ev => up({ stock: Number(digits(ev.target.value)) })} /></Field>
          </div>
          <div className="card-a pad stack" style={{ '--gap': '12px' }}>
            <h3>Product images</h3>
            <div className="pe-shot"><FeedPack product={{ ...e, name: e.name || 'Product name' }} /></div>
            <label className="drop"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={ev => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) pickImage(f); }} /><strong>Upload packaging photo</strong><br />JPG, PNG or WebP</label>
            {e.image && <button type="button" className="btn btn-danger" onClick={() => up({ image: undefined })}>Remove photo</button>}
          </div>
          <div className="card-a pad sub" style={{ fontSize: 13 }}>Category: <strong style={{ color: 'var(--ink)' }}>{categoryOf(db, e.cat).name}</strong><br />Changes appear on the website after saving.</div>
        </div>
      </div>
    </div>
  );
}

export function Categories() {
  const db = useDb();
  const { run, ask, toast } = useAdmin();
  const setPhoto = async (id: string, f: File) => { try { await run(patchCategory(id, { img: await uploadImage(f) }), 'Photo updated'); } catch (x) { toast(errorText(x), true); } };
  return (
    <div className="stack">
      <div className="bar"><span className="sub" style={{ flex: '1 1 240px' }}>Categories organise the product catalogue and website menus. Edits save automatically.</span><button type="button" className="btn btn-green" onClick={() => run(addCategory(), 'Category added')}>+ Add category</button></div>
      <div className="grid fill" style={{ '--min': '320px' }}>
        {db.categories.map(c => {
          const n = db.products.filter(p => p.cat === c.id).length;
          const set = (patch: Parameters<typeof patchCategory>[1]) => run(patchCategory(c.id, patch));
          return (
            <div key={c.id} className="card-a">
              <div className="cat-img">{c.img && <img src={sized(c.img, 800)} alt="" />}<Badge s={c.status} /><FileButton label="Change photo" className="btn btn-line sm" onFile={f => setPhoto(c.id, f)} /></div>
              <div className="stack" style={{ '--gap': '12px', padding: 18 }}>
                <div className="name-color">
                  <DraftInput aria-label="Category name" value={c.name} onCommit={v => { if (v.trim()) set({ name: v.trim() }); else toast('A category needs a name', true); }} />
                  <DraftInput type="color" aria-label="Pack colour" title="Pack colour" value={c.color} onCommit={v => set({ color: v })} />
                </div>
                <DraftInput aria-label="Short description" placeholder="Short description" value={c.short} onCommit={v => set({ short: v })} />
                <DraftArea aria-label="Category page description" placeholder="Category page description" value={c.desc} onCommit={v => set({ desc: v })} />
                <div className="bar" style={{ paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                  <span className="sub" style={{ fontSize: 13 }}>{n} products</span>
                  <span className="acts" style={{ gap: 6, width: 'auto' }}>
                    <button type="button" className="btn btn-line sm" onClick={() => run(patchCategory(c.id, { status: c.status === 'Active' ? 'Hidden' : 'Active' }), c.name + (c.status === 'Active' ? ' hidden from website' : ' visible on website'))}>{c.status === 'Active' ? 'Hide' : 'Show'}</button>
                    <button type="button" className="btn btn-danger sm" onClick={() => (n ? toast('Move or delete its products first', true) : ask(`Delete ${c.name}?`, 'This category will be removed from the website.', 'Delete', () => run(deleteCategory(c.id), 'Category deleted')))}>Delete</button>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
