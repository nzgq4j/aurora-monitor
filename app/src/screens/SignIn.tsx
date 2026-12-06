'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Field } from '../components/Field';
import { useAuth } from '../lib/auth';
import { useStore } from '../store';
import { useI18n } from '../i18n/I18n';
import { inApp } from '../lib/native';
import { sameOriginPath } from '../lib/safeUrl';

type Mode = 'signin' | 'signup' | 'reset';

/** Show Sign in with Apple (switch on once the Apple provider is set up in Supabase). */
const APPLE_SIGN_IN = false;

/** Google's "G" logo, as its sign-in button guidelines require. */
function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** The same-site page to continue to after signing in (?next=), if any. */
const nextPath = () => {
  return sameOriginPath(new URLSearchParams(window.location.search).get('next'));
};

export function SignIn() {
  const { go, signIn: demoSignIn } = useStore();
  const auth = useAuth();
  const router = useRouter();
  const { t, tx } = useI18n();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [app, setApp] = useState(false);
  useEffect(() => setApp(inApp()), []);

  // Links can open straight on account creation (?mode=signup), e.g. from Checkout.
  useEffect(() => { if (new URLSearchParams(window.location.search).get('mode') === 'signup') setMode('signup'); }, []);

  // Already signed in (or just signed in): continue to where the user was heading.
  useEffect(() => {
    if (!auth.configured || !auth.user) return;
    router.replace(nextPath() ?? '/dashboard');
  }, [auth.configured, auth.user, router]);

  const alt = { textAlign: 'center' as const, border: '1px solid var(--line-2)', padding: 12, borderRadius: 999, fontWeight: 600, fontSize: 14 };
  const link = { color: 'var(--green)', fontWeight: 700 };
  // Google's sign-in button (dark theme): the "G" logo and "Continue with Google".
  const google = { ...alt, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 13, fontSize: 15, fontWeight: 600, background: '#131314', border: '1px solid #8E918F', color: '#E3E3E3' };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth.configured) { demoSignIn(); return; }
    setBusy(true); setError(null); setNotice(null);
    if (mode === 'signin') {
      const r = await auth.signIn(email, password);
      if (r.error) setError(r.error);
    } else if (mode === 'signup') {
      const r = await auth.signUp(email, password, name.trim(), nextPath() ?? '/dashboard');
      if (r.error) setError(r.error);
      else if (r.needsConfirmation) setNotice(t('signin.confirmSent', { email }));
    } else {
      const r = await auth.sendPasswordReset(email);
      if (r.error) setError(r.error); else setNotice(t('signin.resetSent', { email }));
    }
    setBusy(false);
  };

  const provider = async (p: 'google' | 'apple') => {
    if (!auth.configured) { demoSignIn(); return; }
    setError(null);
    const r = await auth.signInWithProvider(p);
    if (r.error) setError(r.error);
  };

  const heading = mode === 'signup' ? [t('signin.h.signupA'), t('signin.h.signupB')] : mode === 'reset' ? [t('signin.h.resetA'), t('signin.h.resetB')] : [t('signin.h.signinA'), t('signin.h.signinB')];
  const switchTo = (m: Mode) => { setMode(m); setError(null); setNotice(null); };

  return (
    <main data-screen-label="Sign in" style={{ position: 'relative', overflow: 'hidden', minHeight: 'calc(100vh - 72px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 24px' }}>
      <div aria-hidden="true" style={{ position: 'absolute', left: '50%', bottom: '-62vh', width: '120vh', height: '120vh', transform: 'translateX(-50%)', borderRadius: '50%', border: '60px solid rgba(89,255,58,.55)', filter: 'blur(50px)' }} />
      <form onSubmit={submit}
        style={{ position: 'relative', width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 18, padding: '36px clamp(20px, 6vw, 32px)', background: 'rgba(0,0,0,.82)', border: '1px solid var(--line-2)', borderRadius: 20 }}>
        <h1 className="display" style={{ fontSize: 'clamp(40px, 12vw, 52px)', lineHeight: .9 }}>{heading[0]}<br /><span className="hl">{heading[1]}</span></h1>
        {mode === 'signup' && <Field label={t('field.name')} placeholder={t('field.namePlaceholder')} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />}
        <Field label={t('field.email')} placeholder={t('field.emailPlaceholder')} type="email" autoComplete="email" required={auth.configured} value={email} onChange={e => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <Field label={t('field.password')} placeholder="••••••••" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required={auth.configured} minLength={auth.configured ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} />
        )}
        {error && <span role="alert" style={{ fontSize: 14, color: 'var(--red)' }}>{tx(error)}</span>}
        {notice && <span role="status" style={{ fontSize: 14, color: 'var(--green)' }}>{notice}</span>}
        <button type="submit" disabled={busy} className="btn pill pill-primary" style={{ fontSize: 16, padding: 15, opacity: busy ? .6 : 1 }}>
          {busy ? t('common.oneMoment') : mode === 'signup' ? t('signin.create') : mode === 'reset' ? t('signin.sendReset') : t('nav.signIn')}
        </button>
        {mode !== 'reset' && (
          <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--muted)', fontSize: 13 }}>
            <span style={{ flex: 1, height: 1, background: 'var(--line-2)' }} />{t('signin.or')}<span style={{ flex: 1, height: 1, background: 'var(--line-2)' }} />
          </div>
        )}
        {mode !== 'reset' && (
          <div style={{ display: 'grid', gridTemplateColumns: APPLE_SIGN_IN && !app ? '1fr 1fr' : '1fr', gap: 10 }}>
            <button type="button" className="btn" onClick={() => provider('google')} style={google}>
              <GoogleG />{t('signin.google')}
            </button>
            {/* Apple sign-in isn't set up yet (it needs an Apple Developer account); it would also need its own flow in the Android app. */}
            {APPLE_SIGN_IN && !app && <button type="button" className="btn" onClick={() => provider('apple')} style={alt}>Apple</button>}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', fontSize: 14, color: 'var(--muted)', textAlign: 'center' }}>
          {mode === 'signin' && auth.configured && <>
            <span>{t('signin.newHere')} <button type="button" className="btn" onClick={() => switchTo('signup')} style={link}>{t('signin.createLink')}</button></span>
            <button type="button" className="btn" onClick={() => switchTo('reset')} style={{ fontWeight: 600 }}>{t('signin.forgot')}</button>
          </>}
          {mode !== 'signin' && <span>{t('signin.haveAccount')} <button type="button" className="btn" onClick={() => switchTo('signin')} style={link}>{t('nav.signIn')}</button></span>}
          {!auth.configured && <span>{t('signin.newHere')} <button type="button" className="btn" onClick={() => go('plans')} style={link}>{t('signin.pickMembership')}</button></span>}
        </div>
      </form>
    </main>
  );
}
