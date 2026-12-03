/** Open positions on the website, one page per position, and the application form. */
import { useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { applyForJob } from '../api';
import { useDb } from '../api/store';
import type { Job } from '../api/types';
import { useSeo } from '../components/layout';
import { Prose } from '../components/Prose';
import { Eyebrow, Field, Trap } from '../components/ui';
import { digits, errorText, isEmail, longDate } from '../lib/format';
import NotFound from './NotFound';

const MB = 1024 * 1024;
const facts = (j: Job): [string, string][] => [
  ['Department', j.department], ['Location', j.location], ['Job type', j.type], ['Vacancies', String(j.vacancies)],
  ['Experience', j.experience], ['Salary', j.salary], ['Apply by', j.deadline ? longDate(j.deadline) : ''],
].filter((x): x is [string, string] => !!x[1]);

/** The "Open positions" section of the Careers page. */
export function JobList({ eyebrow, title, text, empty }: { eyebrow: string; title: string; text: string; empty: string }) {
  const jobs = useDb().jobs;
  return (
    <section className="sec">
      <div className="wrap stack" style={{ '--gap': '32px' }}>
        <div className="stack" style={{ '--gap': '16px', maxWidth: 680 }}>
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          {title && <h2 className="h2">{title}</h2>}
          {text && <p className="lead">{text}</p>}
        </div>
        {jobs.length === 0 && <div className="empty"><p>{empty || 'There are no open positions right now.'}</p></div>}
        <div className="jobs">
          {jobs.map(j => (
            <Link key={j.id} to={'/careers/' + j.id} className="job">
              <div>
                <h3>{j.title}</h3>
                {j.summary && <p>{j.summary}</p>}
                <div className="chips">{[j.department, j.location, j.type].filter(Boolean).map(x => <span key={x}>{x}</span>)}</div>
              </div>
              <div className="job-side">
                {j.deadline && <small>Apply by {longDate(j.deadline)}</small>}
                <span className="pill">View &amp; Apply</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function JobPage() {
  const { id } = useParams();
  const job = useDb().jobs.find(j => j.id === id);
  useSeo(job ? `${job.title} — Careers | Foster Feed Industries Ltd.` : 'Page not found', job?.summary, { noindex: !job });
  if (!job) return <NotFound />;
  return (
    <>
      <div className="crumb-bar"><nav className="wrap crumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/careers">Careers</Link><span>/</span><b>{job.title}</b></nav></div>
      <section className="sec" style={{ paddingTop: 'clamp(32px, 5vw, 64px)' }}>
        <div className="wrap job-page">
          <article className="stack" style={{ '--gap': '24px' }}>
            <div className="stack" style={{ '--gap': '12px' }}>
              <Eyebrow>{job.department || 'Careers'}</Eyebrow>
              <h1 className="h2">{job.title}</h1>
              {job.summary && <p className="lead">{job.summary}</p>}
            </div>
            <a href="#apply" className="btn btn-green apply-jump">Apply now ↓</a>
            <div className="rows job-facts">{facts(job).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
            <div className="stack prose" style={{ '--gap': '18px', fontSize: 16 }}><Prose text={job.description} /></div>
          </article>
          <ApplyForm job={job} />
        </div>
      </section>
    </>
  );
}

function ApplyForm({ job }: { job: Job }) {
  const blank = { name: '', phone: '', email: '', location: '', experience: '', salary: '', coverLetter: '' };
  const [f, setF] = useState(blank);
  const [cv, setCv] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [fail, setFail] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const cvError = !cv ? 'Please attach your CV.'
    : !/\.(pdf|docx?)$/i.test(cv.name) ? 'Use a PDF or Word file.'
    : cv.size > 5 * MB ? 'Your CV must be under 5 MB.' : '';
  const bad = {
    name: !f.name.trim() && 'Please enter your name.',
    phone: digits(f.phone).length < 10 && 'Enter a valid phone number.',
    email: !isEmail(f.email) && 'Enter a valid email address.',
    cv: cvError,
    consent: !consent && 'Please agree so we can review your application.',
  };
  const err = (k: keyof typeof bad) => tried && bad[k];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(bad).some(Boolean) || state === 'busy' || !cv) return;
    setState('busy');
    setFail('');
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => form.append(k, v.trim()));
    form.append('consent', String(consent));
    form.append('website', website);
    form.append('cv', cv, cv.name);
    try { await applyForJob(job.id, form); setState('sent'); window.scrollTo({ top: 0 }); } catch (x) { setFail(errorText(x)); setState('idle'); }
  };

  if (state === 'sent') {
    return (
      <aside className="panel apply">
        <div className="done" role="status">
          <span className="tick">✓</span>
          <h3>Application sent</h3>
          <p>Thank you, {f.name}. We have received your application for {job.title}. We will contact you if you are shortlisted.</p>
          <Link to="/careers" className="btn btn-outline">See other positions</Link>
        </div>
      </aside>
    );
  }
  return (
    <aside className="panel apply" id="apply">
      <form className="stack" style={{ '--gap': '16px' }} noValidate onSubmit={submit}>
        <div><h2 className="h2 xs">Apply for this position</h2><p style={{ fontSize: 14, color: 'var(--muted)', marginTop: 6 }}>Fields marked * are required.</p></div>
        {(fail || (tried && Object.values(bad).some(Boolean))) && <div className="alert" role="alert"><b>!</b>{fail || 'Please fix the highlighted fields and try again.'}</div>}
        <Field label="Full Name *" error={err('name')}><input autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <Field label="Phone Number *" error={err('phone')}><input type="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email Address *" error={err('email')}><input type="email" autoComplete="email" placeholder="name@example.com" value={f.email} onChange={set('email')} /></Field>
        <Field label="Current Location"><input autoComplete="address-level2" placeholder="District or city" value={f.location} onChange={set('location')} /></Field>
        <Field label="Years of Experience"><input placeholder="e.g. 3 years" value={f.experience} onChange={set('experience')} /></Field>
        <Field label="Expected Salary"><input placeholder="Optional" value={f.salary} onChange={set('salary')} /></Field>
        <Field label="Cover Letter"><textarea placeholder="Tell us why you are a good fit" value={f.coverLetter} onChange={set('coverLetter')} /></Field>
        <div className={'field' + (err('cv') ? ' bad' : '')}>
          CV / Resume *
          <label className="cv-drop">
            <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e => setCv(e.target.files?.[0] ?? null)} />
            {cv ? <><b>{cv.name}</b><small>{Math.max(1, Math.round(cv.size / 1024))} KB · choose another</small></> : <><b>Choose your CV</b><small>PDF or Word, up to 5 MB</small></>}
          </label>
          {err('cv') && <span className="field-err" role="alert">{err('cv')}</span>}
        </div>
        <label className="agree"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>I agree that Foster Feed Industries Ltd. may keep my details and CV to review this and future applications. See the <Link to="/privacy-policy" target="_blank">Privacy Policy</Link>.</span></label>
        {err('consent') && <span className="field-err" role="alert">{err('consent')}</span>}
        <Trap value={website} onChange={setWebsite} />
        <button className="btn btn-green" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Submit Application'}</button>
      </form>
    </aside>
  );
}
