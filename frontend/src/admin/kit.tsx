/** Shared pieces for admin screens. */
import { createContext, useContext, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { useSearchParams } from 'react-router';
import { useDb } from '../api/store';
import type { Column } from '../api/sections';
import type { Row } from '../api/types';
import { Field, Modal } from '../components/ui';
import { upload } from '../lib/files';
import { errorText, isVideo, sized } from '../lib/format';

export interface AdminTools {
  /** Run an API call, then show a success or error toast. Resolves false when the call failed. */
  run: (job: Promise<unknown>, done?: string) => Promise<boolean>;
  ask: (title: string, text: string, yes: string, fn: () => void) => void;
  toast: (msg: string, err?: boolean) => void;
}
export const AdminContext = createContext<AdminTools>(null!);
export const useAdmin = () => useContext(AdminContext);

const COLORS: Record<string, [string, string]> = {
  Pending: ['#FFF4DE', '#8A5A00'], Confirmed: ['#ECECF7', '#27277F'], Dispatched: ['#E3F1FB', '#0E5A8A'], Delivered: ['#E8F4EC', '#0B5E33'], Cancelled: ['#FBEDEE', '#8F1520'],
  New: ['#FBEDEE', '#8F1520'], Replied: ['#ECECF7', '#27277F'], Closed: ['#EEF2EE', '#4F5D55'], Approved: ['#E8F4EC', '#0B5E33'], Rejected: ['#FBEDEE', '#8F1520'],
  Published: ['#E8F4EC', '#0B5E33'], Draft: ['#EEF2EE', '#4F5D55'], Active: ['#E8F4EC', '#0B5E33'], Invited: ['#FFF4DE', '#8A5A00'], Hidden: ['#EEF2EE', '#4F5D55'],
};
export const statusColor = (s: string) => COLORS[s] ?? COLORS.Draft;
export function Badge({ s, onClick, title }: { s: string; onClick?: () => void; title?: string }) {
  const [background, color] = statusColor(s);
  return onClick
    ? <button type="button" className="badge" title={title} style={{ background, color }} onClick={onClick}>{s}</button>
    : <span className="badge" style={{ background, color }}>{s}</span>;
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; n: number }[]; value: string; onChange: (id: string) => void }) {
  return <div className="adm-tabs">{tabs.map(t => <button key={t.id} type="button" className={t.id === value ? 'on' : ''} aria-pressed={t.id === value} onClick={() => onChange(t.id)}>{t.label}<small>{t.n}</small></button>)}</div>;
}

/** A URL query parameter used as screen state, so filters survive reload and can be linked to. */
export function useParam(key: string, fallback = ''): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams();
  return [params.get(key) ?? fallback, v => setParams(p => { if (v && v !== fallback) p.set(key, v); else p.delete(key); return p; }, { replace: true })];
}

export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <input type="search" className="inp adm-search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />;
}

export const Table = ({ cols, width, head, children }: { cols: string; width: number; head: string[]; children: ReactNode }) => (
  <div className="tbl" style={{ '--cols': cols, '--w': width + 'px' }}>
    <div><div className="tr th">{head.map((h, i) => <span key={i}>{h}</span>)}</div>{children}</div>
  </div>
);

/** Text box that saves when you leave it, so each keystroke is not a separate save. */
function useDraft(value: string, onCommit: (v: string) => void) {
  const [draft, setDraft] = useState(value);
  const [base, setBase] = useState(value);
  if (base !== value) { setBase(value); setDraft(value); }
  return {
    value: draft,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => { if (draft !== value) onCommit(draft); },
  };
}
type Draft<T> = Omit<T, 'value' | 'onChange' | 'onBlur'> & { value: string; onCommit: (v: string) => void };
export function DraftInput({ value, onCommit, ...rest }: Draft<InputHTMLAttributes<HTMLInputElement>>) {
  return <input className="inp" {...rest} {...useDraft(value, onCommit)} />;
}
export function DraftArea({ value, onCommit, ...rest }: Draft<TextareaHTMLAttributes<HTMLTextAreaElement>>) {
  return <textarea className="inp" {...rest} {...useDraft(value, onCommit)} />;
}

export function FileButton({ label, className, accept = 'image/jpeg,image/png,image/webp', disabled, onFile }: { label: string; className: string; accept?: string; disabled?: boolean; onFile: (f: File) => void }) {
  return (
    <label className={className + ' file-btn'} style={{ cursor: 'pointer' }}>
      <input type="file" accept={accept} disabled={disabled} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />{label}
    </label>
  );
}
export const ANY_MEDIA = 'image/jpeg,image/png,image/webp,video/mp4,application/pdf';
/** Preview of an image, video or PDF address. */
export const Thumb = ({ url, w = 300 }: { url: string; w?: number }) =>
  isVideo(url) ? <span className="ph vid">▶ Video</span> : /\.pdf(\?|$)/i.test(url) ? <span className="ph vid">PDF</span> : <img src={sized(url, w)} alt="" loading="lazy" />;

export function Dialog({ title, width, onClose, children }: { title: string; width: number; onClose: () => void; children: ReactNode }) {
  return (
    <Modal label={title} width={width} onClose={onClose}>
      <div className="bar"><h3>{title}</h3><button type="button" className="x" aria-label="Close" onClick={onClose}>✕</button></div>
      {children}
    </Modal>
  );
}

export function MediaPicker({ onPick, onClose }: { onPick: (url: string) => void; onClose: () => void }) {
  const { media } = useDb();
  const { toast } = useAdmin();
  const [busy, setBusy] = useState(false);
  const add = async (f: File) => {
    setBusy(true);
    try { onPick((await upload(f)).url); } catch (x) { toast(errorText(x), true); setBusy(false); }
  };
  return (
    <Dialog title="Choose a file" width={820} onClose={onClose}>
      <FileButton label={busy ? 'Uploading…' : '↑ Upload new'} className="btn btn-green" accept={ANY_MEDIA} disabled={busy} onFile={add} />
      <div className="media-grid">{media.map(m => <button key={m.id} type="button" onClick={() => onPick(m.url)}><Thumb url={m.url} /><span>{m.name}</span></button>)}</div>
    </Dialog>
  );
}

export const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** Image or video URL with preview and library picker. */
export function MediaInput({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="media-field">
      {value ? <Thumb url={value} /> : <span className="ph">No media</span>}
      <div>
        <DraftInput aria-label={label} placeholder="Paste a link" value={value} onCommit={v => onCommit(v.trim())} />
        <span className="acts" style={{ gap: 6 }}><button type="button" className="btn btn-line sm" onClick={() => setPicking(true)}>Choose from library</button>{value && <button type="button" className="btn btn-danger sm" onClick={() => onCommit('')}>Clear</button>}</span>
      </div>
      {picking && <MediaPicker onClose={() => setPicking(false)} onPick={url => { onCommit(url); setPicking(false); }} />}
    </div>
  );
}

/** Editable list of rows. Wide or rich rows are drawn as labelled cards. */
export function RowsEditor({ columns, value, onChange }: { columns: Column[]; value: Row[]; onChange: (rows: Row[]) => void }) {
  const tall = columns.length > 3 || columns.some(c => c[2]);
  const set = (i: number, k: string, v: string) => onChange(value.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className={'secn-list' + (tall ? ' tall' : '')} style={{ '--n': columns.length }}>
      {value.map((r, i) => (
        <div key={i}>
          {tall && <span className="tall-n">{i + 1}</span>}
          {columns.map(([k, label, kind]) => {
            const p = { 'aria-label': label, placeholder: label, value: r[k] ?? '', onCommit: (v: string) => set(i, k, v) };
            if (kind === 'media') return <div key={k} className="field wide-field">{label}<MediaInput label={label} value={p.value} onCommit={p.onCommit} /></div>;
            if (kind === 'area') return <div key={k} className="wide-field"><Field label={label}><DraftArea {...p} /></Field></div>;
            return tall ? <Field key={k} label={label}><DraftInput {...p} /></Field> : <DraftInput key={k} {...p} />;
          })}
          <span className="acts" style={{ gap: 4, flexWrap: 'nowrap', width: 'auto' }}>
            <button type="button" className="icon" aria-label="Move up" disabled={i === 0} onClick={() => onChange(move(value, i, i - 1))}>▲</button>
            <button type="button" className="icon" aria-label="Move down" disabled={i === value.length - 1} onClick={() => onChange(move(value, i, i + 1))}>▼</button>
            <button type="button" className="icon red" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
          </span>
        </div>
      ))}
      <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: '8px 0', fontSize: 13 }} onClick={() => onChange([...value, Object.fromEntries(columns.map(([k]) => [k, '']))])}>+ Add item</button>
    </div>
  );
}
