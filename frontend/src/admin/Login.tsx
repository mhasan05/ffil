import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { forgotPassword, setPassword, signIn } from '../api';
import { photo } from '../api/catalogue';
import { useSeo } from '../components/layout';
import { Field } from '../components/ui';
import { errorText, isEmail } from '../lib/format';

function Frame({ title, text, onSubmit, children }: { title: string; text: string; onSubmit: (e: FormEvent) => void; children: ReactNode }) {
  useSeo(title + ' | FFIL Admin', '', { noindex: true });
  return (
    <div className="login">
      <div className="login-art">
        <img src={photo('poultry', 1600)} alt="" />
        <div><span>FFIL ADMIN CONSOLE</span><h1>Manage products, orders and website content in one place.</h1></div>
      </div>
      <div className="login-box">
        <form onSubmit={onSubmit} noValidate>
          <img src="/assets/ffil-logo.png" alt="FFIL" style={{ height: 72, alignSelf: 'flex-start' }} />
          <div><h2>{title}</h2><p className="sub">{text}</p></div>
          {children}
        </form>
      </div>
    </div>
  );
}

export function Login() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [keep, setKeep] = useState(true);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setNote('');
    try { await signIn(email, pass, keep); } catch (x) { setErr(errorText(x)); setBusy(false); }
  };
  const forgot = async () => {
    setErr('');
    setNote('');
    if (!isEmail(email)) return setErr('Type your email above first.');
    try {
      await forgotPassword(email);
      setNote('If this email has an account, a link to set a new password is on its way. If nothing arrives, ask a Super Admin for a link.');
    } catch (x) { setErr(errorText(x)); }
  };
  return (
    <Frame title="Sign in" text="Use your FFIL staff account." onSubmit={submit}>
      {err && <div className="alert" role="alert">{err}</div>}
      {note && <p className="sub" role="status">{note}</p>}
      <Field label="Email"><input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} /></Field>
      <Field label="Password"><input type="password" autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)} /></Field>
      <div className="bar" style={{ fontSize: 13 }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} style={{ accentColor: 'var(--green)', width: 16, height: 16, margin: 0 }} />Keep me signed in</label>
        <button type="button" className="link-btn" style={{ fontSize: 13 }} onClick={forgot}>Forgot password?</button>
      </div>
      <button className="btn btn-green" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </Frame>
  );
}

export function SetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pass.length < 10) return setErr('Use at least 10 characters');
    if (pass !== again) return setErr('The two passwords are different');
    setBusy(true);
    setErr('');
    try { await setPassword(params.get('token') ?? '', pass); nav('/admin', { replace: true }); } catch (x) { setErr(errorText(x)); setBusy(false); }
  };
  return (
    <Frame title="Set your password" text="Use at least 10 characters. A short sentence works well." onSubmit={submit}>
      {err && <div className="alert" role="alert">{err}</div>}
      <Field label="New password"><input type="password" autoComplete="new-password" value={pass} onChange={e => setPass(e.target.value)} /></Field>
      <Field label="Repeat password"><input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
      <button className="btn btn-green" disabled={busy}>{busy ? 'Saving…' : 'Save and sign in'}</button>
      <Link to="/admin/login" className="link-btn" style={{ textDecoration: 'none' }}>Back to sign in</Link>
    </Frame>
  );
}
