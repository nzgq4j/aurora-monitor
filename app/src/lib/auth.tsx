'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Provider, User } from '@supabase/supabase-js';
import type { TierId } from '../data';
import { supabase } from './supabase';
import { nativePlugin } from './native';
import { applyLocale, useI18n } from '../i18n/I18n';
import { isLocale, type Locale } from '../i18n/config';

export interface Profile {
  id: string;
  displayName: string | null;
  plan: TierId;
  billingCycle: 'monthly' | 'annual';
  trialEndsAt: string | null;
  createdAt: string;
  /** Chosen language; null until the user (or their first visit) sets one. */
  locale: Locale | null;
  /** Stripe subscription status (trialing, active, past_due, canceled, …); null without one. */
  subscriptionStatus: string | null;
  /** When the current paid period (or Stripe trial) ends. */
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** True once the user has a Stripe customer, so the billing portal can open. */
  hasBilling: boolean;
  /** Who bills the subscription: Stripe (website) or Google Play (Android app). */
  billingSource: 'stripe' | 'play' | null;
  /** The Google Play purchase the profile mirrors, if any. */
  playPurchaseToken: string | null;
}

/** Card payments are on once the Stripe keys are configured (the publishable key doubles as the switch). */
export const PAYMENTS = !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

/** Subscription statuses that keep the paid plan in force (matches public.effective_plan in SQL). */
const PAID = ['trialing', 'active', 'past_due'];

interface ProfileRow {
  id: string; display_name: string | null; plan: TierId; billing_cycle: 'monthly' | 'annual'; trial_ends_at: string | null; created_at: string; locale: string | null;
  stripe_customer_id: string | null; subscription_status: string | null; current_period_end: string | null; cancel_at_period_end: boolean;
  billing_source: 'stripe' | 'play' | null; play_purchase_token: string | null;
}
const fromRow = (r: ProfileRow): Profile => ({
  id: r.id, displayName: r.display_name, plan: r.plan, billingCycle: r.billing_cycle, trialEndsAt: r.trial_ends_at, createdAt: r.created_at,
  locale: isLocale(r.locale) ? r.locale : null,
  subscriptionStatus: r.subscription_status, currentPeriodEnd: r.current_period_end, cancelAtPeriodEnd: !!r.cancel_at_period_end, hasBilling: !!r.stripe_customer_id,
  billingSource: r.billing_source ?? null, playPurchaseToken: r.play_purchase_token ?? null,
});

type Result = { error: string | null };

interface AuthCtx {
  /** False until Supabase is connected; the app then runs in demo mode. */
  configured: boolean;
  /** True once the initial session check has finished. */
  ready: boolean;
  user: User | null;
  profile: Profile | null;
  /** Plan in force: a paid tier while its Stripe subscription (or pre-Stripe trial) is current, otherwise Free. */
  effectivePlan: TierId;
  trialExpired: boolean;
  /** Re-read the profile (e.g. while waiting for Stripe's webhook after checkout). */
  refreshProfile: () => Promise<Profile | null>;
  /** `next` is the page the confirmation email link returns to (default /dashboard). */
  signUp: (email: string, password: string, name: string, next?: string) => Promise<Result & { needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<Result>;
  signInWithProvider: (provider: Extract<Provider, 'google' | 'apple'>) => Promise<Result>;
  sendPasswordReset: (email: string) => Promise<Result>;
  updatePassword: (password: string) => Promise<Result>;
  updateName: (name: string) => Promise<Result>;
  /** Save the language to the profile (and user metadata, for localised emails). */
  saveLocale: (locale: Locale) => Promise<Result>;
  signOut: () => Promise<void>;
  startTrial: (tier: TierId, cycle: 'monthly' | 'annual') => Promise<Result>;
  cancelMembership: () => Promise<Result>;
  /** Stripe Checkout (url) or Billing Portal (url); `error` is an API error code. */
  startCheckout: (tier: TierId, cycle: 'monthly' | 'annual') => Promise<{ url?: string; error?: string }>;
  openBillingPortal: () => Promise<{ url?: string; error?: string }>;
  /** Send a Google Play purchase token to the server to check and apply; true when it's been applied. */
  verifyPlay: (purchaseToken: string) => Promise<boolean>;
  /** Stop a Google Play membership renewing (it runs to the end of the paid period), from inside the app. */
  cancelPlay: () => Promise<Result>;
  /** Delete the account and everything stored with it, then sign out on this device. */
  deleteAccount: () => Promise<Result>;
}

const Ctx = createContext<AuthCtx | null>(null);

/** Known errors become message keys (translated where shown); anything else is passed through as-is. */
const friendly = (msg: string) =>
  /invalid login/i.test(msg) ? 'err.invalidLogin'
    : /already registered|already exists/i.test(msg) ? 'err.exists'
    : /provider is not enabled|unsupported provider/i.test(msg) ? 'err.provider'
    : /email not confirmed/i.test(msg) ? 'err.unconfirmed'
    : /failed to fetch|network|load failed/i.test(msg) ? 'err.network'
    : /different from the old password/i.test(msg) ? 'err.samePassword'
    : /password should be|weak password/i.test(msg) ? 'err.weakPassword'
    : /rate limit|too many requests/i.test(msg) ? 'err.rateLimit'
    : msg;

/**
 * Google's web client ID (the one Supabase's Google provider uses). Public; the Android app passes it to
 * Google so the ID token it returns is for this app's Supabase project.
 */
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';

type NativeGoogle = { signIn: (o: { clientId: string; nonce: string }) => Promise<{ idToken: string }> };

/** A random nonce and its SHA-256 (hex): Google signs the hash into the token, Supabase checks the original. */
async function nonces() {
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return { raw, hashed: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = supabase();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(!sb);
  const { locale } = useI18n();

  const loadProfile = useCallback(async (u: User | null) => {
    if (!sb || !u) { setProfile(null); return null; }
    const { data } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
    const p = data ? fromRow(data as ProfileRow) : null;
    setProfile(p);
    return p;
  }, [sb]);

  useEffect(() => {
    if (!sb) return;
    let live = true;
    sb.auth.getSession().then(async ({ data }) => {
      if (!live) return;
      setUser(data.session?.user ?? null);
      await loadProfile(data.session?.user ?? null);
      if (live) setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      // Defer the query so it doesn't run inside the auth callback.
      setTimeout(() => loadProfile(session?.user ?? null), 0);
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, [sb, loadProfile]);

  // The account's language wins over this browser's: switch to it once per session.
  // An account without one adopts the language in use now.
  useEffect(() => {
    if (!sb || !profile) return;
    // Auth emails (Supabase templates, #28) read the language from user metadata. Google and Apple sign-ins
    // don't set it at sign-up, so it's copied there once.
    if (user && !user.user_metadata?.locale) void sb.auth.updateUser({ data: { locale: profile.locale ?? locale } });
    if (!profile.locale) { void sb.from('profiles').update({ locale }).eq('id', profile.id); return; }
    if (profile.locale === locale) return;
    try {
      if (sessionStorage.getItem('pl.lang.synced')) return;
      sessionStorage.setItem('pl.lang.synced', '1');
    } catch { return; }
    applyLocale(profile.locale);
  }, [sb, profile, locale, user]);

  const value = useMemo<AuthCtx>(() => {
    const none = { error: 'err.notConnected' };
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const subscribed = PAID.includes(profile?.subscriptionStatus ?? '');
    const trialExpired = !!profile && profile.plan !== 'free' && !subscribed && !!profile.trialEndsAt && Date.parse(profile.trialEndsAt) < Date.now();
    // Calls to our Stripe routes carry the Supabase access token so the server knows who is paying.
    const billing = async (path: string, body?: object): Promise<{ url?: string; error?: string }> => {
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) return { error: 'signed_out' };
      try {
        const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body ?? {}) });
        return await res.json();
      } catch { return { error: 'network' }; }
    };
    return {
      configured: !!sb, ready, user, profile,
      effectivePlan: profile && !trialExpired ? profile.plan : 'free',
      trialExpired,
      refreshProfile: () => loadProfile(user),
      signUp: async (email, password, name, next = '/dashboard') => {
        if (!sb) return { ...none, needsConfirmation: false };
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { display_name: name, locale }, emailRedirectTo: `${origin}${next}` } });
        return { error: error ? friendly(error.message) : null, needsConfirmation: !error && !data.session };
      },
      signIn: async (email, password) => {
        if (!sb) return none;
        const { error } = await sb.auth.signInWithPassword({ email, password });
        return { error: error ? friendly(error.message) : null };
      },
      signInWithProvider: async provider => {
        if (!sb) return none;
        // In the Android app Google's sign-in page is blocked, so Android's account picker is used instead.
        const google = provider === 'google' ? nativePlugin<NativeGoogle>('GoogleSignIn') : null;
        if (google) {
          if (!GOOGLE_CLIENT_ID) return { error: 'err.provider' };
          const { raw, hashed } = await nonces();
          let idToken: string;
          try {
            ({ idToken } = await google.signIn({ clientId: GOOGLE_CLIENT_ID, nonce: hashed }));
          } catch (e) {
            const code = (e as { code?: string }).code;
            return { error: code === 'cancelled' ? null : code === 'no_account' ? 'err.noGoogleAccount' : 'err.google' };
          }
          const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: idToken, nonce: raw });
          return { error: error ? friendly(error.message) : null };
        }
        const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: `${origin}/dashboard` } });
        return { error: error ? friendly(error.message) : null };
      },
      sendPasswordReset: async email => {
        if (!sb) return none;
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
        return { error: error ? friendly(error.message) : null };
      },
      updatePassword: async password => {
        if (!sb) return none;
        const { error } = await sb.auth.updateUser({ password });
        return { error: error ? friendly(error.message) : null };
      },
      updateName: async name => {
        if (!sb || !user) return none;
        const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', user.id);
        if (!error) await loadProfile(user);
        return { error: error?.message ?? null };
      },
      saveLocale: async next => {
        if (!sb || !user) return none;
        const [{ error }] = await Promise.all([
          sb.from('profiles').update({ locale: next }).eq('id', user.id),
          sb.auth.updateUser({ data: { locale: next } }),
        ]);
        return { error: error?.message ?? null };
      },
      signOut: async () => { if (sb) await sb.auth.signOut(); setProfile(null); },
      startTrial: async (tier, cycle) => {
        if (!sb || !user) return none;
        const { error } = await sb.rpc('start_trial', { tier, cycle });
        if (!error) await loadProfile(user);
        return { error: error?.message ?? null };
      },
      cancelMembership: async () => {
        if (!sb || !user) return none;
        const { error } = await sb.rpc('cancel_membership');
        if (!error) await loadProfile(user);
        return { error: error?.message ?? null };
      },
      startCheckout: (tier, cycle) => billing('/api/stripe/checkout', { tier, cycle }),
      openBillingPortal: () => billing('/api/stripe/portal'),
      verifyPlay: async purchaseToken => {
        const r = await billing('/api/play/verify', { purchaseToken }) as { status?: string; error?: string };
        if (user) await loadProfile(user);
        return !!r.status;
      },
      cancelPlay: async () => {
        const r = await billing('/api/play/cancel') as { ok?: boolean; error?: string };
        if (user) await loadProfile(user);
        return { error: r.ok ? null : r.error === 'network' ? 'err.network' : 'err.playCancel' };
      },
      deleteAccount: async () => {
        if (!sb || !user) return none;
        const r = await billing('/api/account/delete') as { ok?: boolean; error?: string };
        if (!r.ok) return { error: r.error === 'billing_failed' ? 'err.deleteBilling' : r.error === 'network' ? 'err.network' : 'err.deleteFailed' };
        // The session no longer exists on the server, so only this device's copy is cleared.
        await sb.auth.signOut({ scope: 'local' });
        setProfile(null);
        return { error: null };
      },
    };
  }, [sb, ready, user, profile, loadProfile, locale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

/** Two-letter initials from a name or email. */
export function initials(name: string | null | undefined, email: string | null | undefined): string {
  const src = (name || email || '').trim();
  if (!src) return '··';
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
}
