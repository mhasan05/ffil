import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { sendEnquiry } from '../api';
import { useDb } from '../api/store';
import type { NewEnquiry } from '../api/types';
import { digits, errorText, isEmail } from '../lib/format';
import { Field, Trap } from './ui';

/** Contact form. Reads ?type=dealership and ?subject=… from the URL. */
export function EnquiryForm({ title }: { title: string }) {
  const types = useDb().settings.content.inquiryTypes;
  const [params] = useSearchParams();
  const blank = (): NewEnquiry => ({ name: '', phone: '', email: '', type: params.get('type') === 'dealership' ? types.find(x => /dealer/i.test(x)) ?? 'Dealership' : types[0] ?? 'General Inquiry', subject: params.get('subject') ?? '', message: '' });
  const [f, setF] = useState(blank);
  const [seen, setSeen] = useState(params.toString());
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [fail, setFail] = useState('');
  const [website, setWebsite] = useState('');
  // "Become a Dealer" can be clicked while this page is already open.
  if (seen !== params.toString()) {
    setSeen(params.toString());
    const b = blank();
    setF({ ...f, type: b.type, subject: b.subject || f.subject });
  }

  const set = (k: keyof NewEnquiry) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const bad = {
    name: !f.name.trim() && 'Full name is required.',
    phone: digits(f.phone).length < 10 && 'Enter a valid phone number.',
    email: f.email !== '' && !isEmail(f.email) && 'Enter a valid email address.',
    subject: !f.subject.trim() && 'Please add a subject.',
    message: f.message.trim().length < 10 && 'Message should be at least 10 characters.',
  };
  const invalid = Object.values(bad).some(Boolean);
  const err = (k: keyof typeof bad) => tried && bad[k];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (invalid || state === 'busy') return;
    setState('busy');
    setFail('');
    try { await sendEnquiry({ ...f, website }); setState('sent'); } catch (x) { setFail(errorText(x)); setState('idle'); }
  };

  return (
    <div className="panel stack">
      <div className="stack" style={{ '--gap': '10px' }}>
        <h2 className="h2 xs">{title}</h2>
        {state !== 'sent' && <p style={{ fontSize: 15, color: 'var(--muted)' }}>Fields marked * are required.</p>}
      </div>
      {state === 'sent' ? (
        <div className="done" role="status">
          <span className="tick">✓</span>
          <h3>Message sent</h3>
          <p>Thank you, {f.name}. Your {f.type} enquiry has been received and our team will contact you shortly.</p>
          <button type="button" className="btn btn-outline" onClick={() => { setF({ ...blank(), subject: '' }); setTried(false); setState('idle'); }}>Send another message</button>
        </div>
      ) : (
        <>
          {((tried && invalid) || fail) && <div className="alert" role="alert"><b>!</b>{fail || 'Please fix the highlighted fields and try again.'}</div>}
          <form className="form-grid" noValidate onSubmit={submit}>
            <Field label="Full Name *" error={err('name')}><input autoComplete="name" placeholder="Your full name" value={f.name} onChange={set('name')} /></Field>
            <Field label="Phone Number *" error={err('phone')}><input type="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" value={f.phone} onChange={set('phone')} /></Field>
            <Field label="Email Address" error={err('email')}><input type="email" autoComplete="email" placeholder="name@example.com" value={f.email} onChange={set('email')} /></Field>
            <Field label="Inquiry Type *"><select value={f.type} onChange={set('type')}>{types.map(t => <option key={t}>{t}</option>)}</select></Field>
            <Field full label="Subject *" error={err('subject')}><input placeholder="What is your enquiry about?" value={f.subject} onChange={set('subject')} /></Field>
            <Field full label="Message *" error={err('message')}><textarea style={{ minHeight: 130 }} placeholder="Tell us about your farm, business or requirement" value={f.message} onChange={set('message')} /></Field>
            <Trap value={website} onChange={setWebsite} />
            <button className="btn btn-green full" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send Message'}</button>
          </form>
        </>
      )}
    </div>
  );
}
