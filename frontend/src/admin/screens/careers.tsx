/** Positions and applications. Visible to Super Admin and HR Manager only. */
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteApplication, deleteJob, patchApplication, saveJob } from '../../api';
import { useDb } from '../../api/store';
import type { Application, Job } from '../../api/types';
import { Field } from '../../components/ui';
import { longDate, telHref, today } from '../../lib/format';
import { Badge, DraftArea, Search, Tabs, useAdmin, useParam } from '../kit';

export const APP_STATUSES: Application['status'][] = ['New', 'Shortlisted', 'Interview', 'Hired', 'Rejected'];
const isOpen = (j: Job) => j.status === 'Published' && (!j.deadline || j.deadline >= today());
const jobStatus = (j: Job) => (j.status === 'Published' && !isOpen(j) ? 'Expired' : j.status);

function Switch({ at }: { at: 'jobs' | 'applications' }) {
  const db = useDb();
  return (
    <div className="line-tabs" style={{ borderBottom: '1px solid var(--aline)' }}>
      <Link to="/admin/careers" className={at === 'jobs' ? 'on' : ''}>Positions ({db.jobs.length})</Link>
      <Link to="/admin/careers/applications" className={at === 'applications' ? 'on' : ''}>Applications ({db.applications.length})</Link>
    </div>
  );
}

export function Jobs() {
  const db = useDb();
  const { run, ask } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const count = (j: Job) => db.applications.filter(a => a.jobId === j.id).length;
  const fresh = (j: Job) => db.applications.filter(a => a.jobId === j.id && a.status === 'New').length;
  const list = db.jobs.filter(j => tab === 'All' || jobStatus(j) === tab);
  return (
    <div className="stack">
      <Switch at="jobs" />
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', 'Published', 'Draft', 'Closed', 'Expired'].map(t => ({ id: t, label: t, n: t === 'All' ? db.jobs.length : db.jobs.filter(j => jobStatus(j) === t).length }))} />
        <Link to="/admin/careers/new" className="btn btn-green">+ New position</Link>
      </div>
      <div className="card-a clip">
        {list.map(j => (
          <div key={j.id} className="news-row" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
            <div>
              <h4>{j.title}</h4>
              <p><Badge s={jobStatus(j)} />{[j.department, j.location, j.type].filter(Boolean).join(' · ')}{j.deadline && ` · apply by ${longDate(j.deadline)}`}</p>
            </div>
            <span className="acts" style={{ gap: 6 }}>
              <Link to={`/admin/careers/applications?job=${j.id}`} className="btn btn-line sm">{count(j)} {count(j) === 1 ? 'application' : 'applications'}{fresh(j) ? ` (${fresh(j)} new)` : ''}</Link>
              {isOpen(j) && <Link to={'/careers/' + j.id} target="_blank" className="btn btn-line sm">View ↗</Link>}
              <Link to={'/admin/careers/' + j.id} className="btn btn-line sm">Edit</Link>
              <button type="button" className="btn btn-danger sm" onClick={() => ask(`Delete “${j.title}”?`, count(j) ? 'The position is removed from the website. Its applications are kept.' : 'The position is removed from the website.', 'Delete', () => run(deleteJob(j.id), 'Position deleted'))}>Delete</button>
            </span>
          </div>
        ))}
        {list.length === 0 && <p className="none">{db.jobs.length ? 'No positions match.' : 'No positions yet. Add one with “+ New position”.'}</p>}
      </div>
    </div>
  );
}

export function JobEditor() {
  const { id } = useParams();
  const found = useDb().jobs.find(j => j.id === id);
  if (id !== 'new' && !found) return <div className="stack"><Link to="/admin/careers" className="back">← All positions</Link><p className="none card-a">This position was not found.</p></div>;
  const blank: Job = { id: '', posted: '', title: '', department: '', location: 'Dhaka', type: 'Full-time', vacancies: 1, experience: '', salary: 'Negotiable', deadline: '', summary: '', description: '## Responsibilities\n\n- \n\n## Requirements\n\n- \n\n## What we offer\n\n- ', status: 'Draft' };
  return <JobForm key={id} initial={found ?? blank} />;
}

function JobForm({ initial }: { initial: Job }) {
  const nav = useNavigate();
  const { run } = useAdmin();
  const [j, setJ] = useState(initial);
  const [tried, setTried] = useState(false);
  const up = (patch: Partial<Job>) => setJ(x => ({ ...x, ...patch }));
  const text = (k: 'title' | 'department' | 'location' | 'experience' | 'salary' | 'summary' | 'description' | 'deadline') => ({ value: j[k], onChange: (e: { target: { value: string } }) => up({ [k]: e.target.value }) });
  const save = async (status: Job['status']) => {
    setTried(true);
    if (!j.title.trim()) return;
    if (await run(saveJob({ ...j, title: j.title.trim(), status }), status === 'Published' ? 'Position published' : 'Position saved')) nav('/admin/careers');
  };
  return (
    <div className="stack">
      <div className="bar">
        <Link to="/admin/careers" className="back">← All positions</Link>
        <div className="acts">
          {j.id && j.status !== 'Closed' && <button type="button" className="btn btn-line" onClick={() => save('Closed')}>Close position</button>}
          <button type="button" className="btn btn-line" onClick={() => save('Draft')}>Save draft</button>
          <button type="button" className="btn btn-green" onClick={() => save('Published')}>Publish</button>
        </div>
      </div>
      <div className="editor">
        <div className="card-a pad grid" style={{ '--min': '220px' }}>
          <Field full label="Job title *" error={tried && !j.title.trim() && 'Enter a title.'}><input placeholder="e.g. Sales Officer" {...text('title')} /></Field>
          <Field label="Department"><input placeholder="e.g. Sales" {...text('department')} /></Field>
          <Field label="Location"><input {...text('location')} /></Field>
          <Field label="Job type"><select value={j.type} onChange={e => up({ type: e.target.value as Job['type'] })}>{['Full-time', 'Part-time', 'Contract', 'Internship'].map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Vacancies"><input type="number" min={1} max={999} value={j.vacancies} onChange={e => up({ vacancies: Math.min(999, Math.max(1, parseInt(e.target.value) || 1)) })} /></Field>
          <Field label="Experience"><input placeholder="e.g. 2+ years in feed sales" {...text('experience')} /></Field>
          <Field label="Salary"><input {...text('salary')} /></Field>
          <Field full label="Short summary (shown in the list)"><input {...text('summary')} /></Field>
          <Field full label="Full description"><textarea style={{ minHeight: 320 }} {...text('description')} /><span className="faint" style={{ fontWeight: 400 }}>“## ” starts a heading, “- ” a list item, a blank line a new paragraph.</span></Field>
        </div>
        <div className="stack rail">
          <div className="card-a pad stack" style={{ '--gap': '14px' }}>
            <h3>Publishing</h3>
            <span className="sub" style={{ fontSize: 13 }}>Status: <Badge s={jobStatus(j)} /></span>
            <Field label="Apply by (optional)"><input type="date" {...text('deadline')} /></Field>
            <p className="sub" style={{ fontSize: 13 }}>After this date the position leaves the website by itself. Applications already received stay here.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Applications() {
  const db = useDb();
  const { run, ask } = useAdmin();
  const [tab, setTab] = useParam('tab', 'All');
  const [jobId, setJobId] = useParam('job');
  const [q, setQ] = useParam('q');
  const [id, setId] = useParam('id');
  const needle = q.trim().toLowerCase();
  const inJob = db.applications.filter(a => !jobId || a.jobId === jobId);
  const list = inJob.filter(a => (tab === 'All' || a.status === tab) && (!needle || `${a.name} ${a.email} ${a.phone} ${a.location}`.toLowerCase().includes(needle)));
  const cur = db.applications.find(a => a.id === id) ?? list[0];
  const titles = [...new Map(db.applications.map(a => [a.jobId, db.jobs.find(j => j.id === a.jobId)?.title ?? a.jobTitle])).entries()];
  return (
    <div className="stack">
      <Switch at="applications" />
      <div className="bar">
        <Tabs value={tab} onChange={setTab} tabs={['All', ...APP_STATUSES].map(t => ({ id: t, label: t, n: t === 'All' ? inJob.length : inJob.filter(a => a.status === t).length }))} />
        <div className="acts">
          <select className="inp" style={{ width: 220 }} aria-label="Position" value={jobId} onChange={e => setJobId(e.target.value)}><option value="">All positions</option>{titles.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          <Search value={q} onChange={setQ} placeholder="Search name, phone, email" />
        </div>
      </div>
      <div className={'inbox' + (id && cur ? ' reading' : '')}>
        <div className="card-a clip list">
          {list.map(a => (
            <button key={a.id} type="button" className={'item' + (cur?.id === a.id ? ' on' : '') + (a.status === 'New' ? ' new' : '')} onClick={() => setId(a.id)}>
              <span className="bar" style={{ flexWrap: 'nowrap' }}><b>{a.name}</b><span className="faint" style={{ whiteSpace: 'nowrap' }}>{a.date}</span></span>
              <strong>{a.jobTitle}</strong>
              <span className="acts" style={{ gap: 6, width: 'auto' }}><Badge s={a.status} />{a.location && <span className="faint" style={{ color: 'var(--muted)' }}>{a.location}</span>}</span>
            </button>
          ))}
          {list.length === 0 && <p className="none">{db.applications.length ? 'No applications match.' : 'No applications yet.'}</p>}
        </div>
        {cur && (
          <div className="card-a pad stack read">
            <button type="button" className="back to-list" onClick={() => setId('')}>← All applications</button>
            <div className="bar" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}><span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--green)' }}>{cur.jobTitle}</span><h2 style={{ fontSize: 20, color: 'var(--navy)', overflowWrap: 'anywhere' }}>{cur.name}</h2></div>
              <div className="acts" style={{ gap: 6 }}>
                <select className="inp" style={{ width: 150, height: 36 }} aria-label="Status" value={cur.status} onChange={e => run(patchApplication(cur.id, { status: e.target.value as Application['status'] }), 'Marked ' + e.target.value)}>{APP_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
                <button type="button" className="btn btn-danger sm" onClick={() => ask(`Delete ${cur.name}'s application?`, 'The application and the CV are deleted for good.', 'Delete', async () => { if (await run(deleteApplication(cur.id), 'Application deleted')) setId(''); })}>Delete</button>
              </div>
            </div>
            <div className="from">
              <a href={telHref(cur.phone)} style={{ fontWeight: 600 }}>{cur.phone}</a>
              <a href={'mailto:' + cur.email}>{cur.email}</a>
              <span style={{ color: 'var(--faint)' }}>Applied {cur.date}</span>
            </div>
            <div className="rows" style={{ maxWidth: 'none', fontSize: 14 }}>
              {([['Location', cur.location], ['Experience', cur.experience], ['Expected salary', cur.salary]] as const).filter(x => x[1]).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>
            <div className="acts">
              <a className="btn btn-green" href={`/api/admin/applications/${cur.id}/cv`}>Download CV</a>
              {/\.pdf$/i.test(cur.cvFile) && <a className="btn btn-line" href={`/api/admin/applications/${cur.id}/cv?view=1`} target="_blank" rel="noreferrer">Open PDF ↗</a>}
              <span className="faint">{cur.cvName} · {cur.cvSize}</span>
            </div>
            {cur.coverLetter && <><h3>Cover letter</h3><p className="msg">{cur.coverLetter}</p></>}
            <Field label="Private notes"><DraftArea value={cur.notes} placeholder="Only staff with careers access see this" onCommit={v => run(patchApplication(cur.id, { notes: v }), 'Notes saved')} /></Field>
          </div>
        )}
      </div>
    </div>
  );
}
