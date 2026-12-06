import 'server-only';
import { googleAccessToken, serviceAccount, type ServiceAccount } from './googleAuth';
import { supabaseAdmin } from './billing';

/**
 * Google Play subscriptions for the Android app. The app buys through Play Billing and sends the
 * purchase token here; the Google Play Developer API (as the service account in PLAY_SERVICE_ACCOUNT,
 * a Vercel secret, granted access in Play Console) says what it is, and the profile mirrors it, as the
 * Stripe webhook does for Stripe. Play's real-time developer notifications keep it current.
 */

export const PLAY_PACKAGE = 'io.polarlights.app';
/** The Play subscription product and its base plans (set up in Play Console). */
export const PLAY_PRODUCT = 'chaser';
export const PLAY_BASE_PLANS = { monthly: 'monthly', annual: 'annual' } as const;

const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases`;
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

let account: ServiceAccount | null | undefined;
export function playAccount(): ServiceAccount | null {
  if (account === undefined) account = serviceAccount('PLAY_SERVICE_ACCOUNT');
  return account;
}

/** The parts of a SubscriptionPurchaseV2 this uses. */
export interface PlaySubscription {
  subscriptionState: string;
  acknowledgementState?: string;
  startTime?: string;
  linkedPurchaseToken?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: {
    productId: string;
    expiryTime?: string;
    autoRenewingPlan?: { autoRenewEnabled?: boolean };
    offerDetails?: { basePlanId?: string; offerId?: string };
    offerPhase?: { freeTrial?: object };
  }[];
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  const a = playAccount();
  if (!a) throw new Error('not_configured');
  return fetch(`${API}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${await googleAccessToken(a, SCOPE)}`, 'content-type': 'application/json', ...init?.headers },
    signal: AbortSignal.timeout(10_000),
  });
}

/** The subscription a purchase token belongs to, or null if Google doesn't know the token. */
export async function getPlaySubscription(token: string): Promise<PlaySubscription | null> {
  const res = await call(`subscriptionsv2/tokens/${encodeURIComponent(token)}`);
  if (res.status === 404 || res.status === 410 || res.status === 400) return null;
  if (!res.ok) throw new Error(`play get ${res.status}`);
  return res.json() as Promise<PlaySubscription>;
}

/** Whether Google is still waiting for this purchase to be confirmed (not while the payment itself is pending). */
export const needsAcknowledging = (sub: PlaySubscription) =>
  sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' && sub.subscriptionState !== 'SUBSCRIPTION_STATE_PENDING';

/** Confirm a purchase to Google; unacknowledged purchases are refunded after three days. */
export async function acknowledgePlay(productId: string, token: string): Promise<void> {
  const res = await call(`subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`, { method: 'POST', body: '{}' });
  if (!res.ok) throw new Error(`play acknowledge ${res.status}`);
}

/**
 * Stop renewal at the user's request: the user keeps what they've paid for until it expires. Used by
 * "Cancel subscription" in the app and when the account is deleted. purchases.subscriptionsv2.cancel with
 * USER_REQUESTED_STOP_RENEWALS (the v1 subscriptions.cancel is deprecated; Android Publisher API discovery
 * document, revision 20261203). Turning renewal back on, and changing the payment method, have no API: the
 * user does those in Google Play.
 */
export async function cancelPlay(token: string): Promise<void> {
  const res = await call(`subscriptionsv2/tokens/${encodeURIComponent(token)}:cancel`, {
    method: 'POST',
    body: JSON.stringify({ cancellationContext: { cancellationType: 'USER_REQUESTED_STOP_RENEWALS' } }),
  });
  if (!res.ok) throw new Error(`play cancel ${res.status}`);
}

/**
 * A Play subscription in the profile's (Stripe-style) terms. CANCELED means renewal is off but the
 * paid time hasn't run out yet, so it stays active until expiry.
 */
export function playStatus(sub: PlaySubscription, now = Date.now()) {
  const item = sub.lineItems?.find(l => l.productId === PLAY_PRODUCT) ?? sub.lineItems?.[0];
  const expiry = item?.expiryTime ? Date.parse(item.expiryTime) : null;
  const live = expiry !== null && expiry > now;
  const trial = !!item?.offerPhase?.freeTrial;
  const status = ({
    SUBSCRIPTION_STATE_ACTIVE: trial ? 'trialing' : 'active',
    SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'past_due',
    SUBSCRIPTION_STATE_ON_HOLD: 'unpaid',
    SUBSCRIPTION_STATE_PAUSED: 'paused',
    SUBSCRIPTION_STATE_CANCELED: live ? (trial ? 'trialing' : 'active') : 'canceled',
    SUBSCRIPTION_STATE_EXPIRED: 'canceled',
    SUBSCRIPTION_STATE_PENDING: 'incomplete',
    SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'incomplete_expired',
  } as Record<string, string>)[sub.subscriptionState] ?? 'incomplete';
  return {
    status,
    paid: ['trialing', 'active', 'past_due'].includes(status),
    trial,
    expiry: expiry === null ? null : new Date(expiry).toISOString(),
    cancelAtPeriodEnd: sub.subscriptionState === 'SUBSCRIPTION_STATE_CANCELED' || item?.autoRenewingPlan?.autoRenewEnabled === false,
    cycle: item?.offerDetails?.basePlanId === PLAY_BASE_PLANS.monthly ? 'monthly' as const : 'annual' as const,
    productId: item?.productId ?? PLAY_PRODUCT,
  };
}

/**
 * Copy a Play subscription onto the user's profile. A Stripe subscription that is still paying is never
 * overwritten by an ended Play one (and the app won't sell Play to someone paying through Stripe).
 */
/**
 * Whether a signed-in member may take a Play purchase: one made in the app carries their ID as the
 * obfuscated account ID; one started outside the app (a promo code redeemed in the Play Store) carries
 * none, and goes to the first member who sends it from a phone with that Google account, unless another
 * member already holds the token.
 */
export function purchaseOwner(accountId: string | null | undefined, userId: string, tokenHolder: string | null): 'own' | 'claim' | 'other' {
  if (accountId) return accountId === userId ? 'own' : 'other';
  return tokenHolder && tokenHolder !== userId ? 'other' : 'claim';
}

export async function syncPlay(userId: string, token: string, sub: PlaySubscription): Promise<ReturnType<typeof playStatus>> {
  const s = playStatus(sub);
  const db = supabaseAdmin();
  const { data: p, error } = await db.from('profiles').select('billing_source, subscription_status, play_purchase_token, trial_ends_at').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!p) return s;
  const otherPaying = p.billing_source === 'stripe' && ['trialing', 'active', 'past_due'].includes(p.subscription_status ?? '');
  if (otherPaying && !s.paid) return s;
  // A newer purchase (resubscribe, plan change) replaces the token; an older one doesn't win back.
  if (p.play_purchase_token && p.play_purchase_token !== token && sub.linkedPurchaseToken !== p.play_purchase_token && !s.paid) return s;
  const patch: Record<string, unknown> = {
    billing_source: 'play',
    play_purchase_token: token,
    play_product_id: s.productId,
    subscription_status: s.status,
    current_period_end: s.expiry,
    cancel_at_period_end: s.cancelAtPeriodEnd,
    billing_cycle: s.cycle,
    plan: s.paid ? 'chaser' : 'free',
    updated_at: new Date().toISOString(),
  };
  // Record the trial so the account can't start another one (on Play or with Stripe).
  if (s.trial && !p.trial_ends_at) patch.trial_ends_at = s.expiry;
  // The token was used by another account before (the same Google account bought for two of ours):
  // the newest purchase owner keeps it.
  await db.from('profiles').update({ play_purchase_token: null }).eq('play_purchase_token', token).neq('id', userId);
  const { error: e2 } = await db.from('profiles').update(patch).eq('id', userId);
  if (e2) throw e2;
  return s;
}

/**
 * Safety net for Google's real-time notifications: every Play membership whose paid period (or trial) has
 * ended is checked with Google again, about hourly (/api/cron/play-sync). A renewed one gets its new end date;
 * a cancelled or lapsed one moves to Free, as on its next billing date. A token Google no longer knows
 * (long expired) is treated as ended. Returns what was done, per member (short IDs only).
 */
export async function reconcilePlay(now = Date.now(), limit = 50): Promise<{ checked: number; results: string[] }> {
  const db = supabaseAdmin();
  const { data, error } = await db.from('profiles').select('id, play_purchase_token')
    .eq('billing_source', 'play').not('play_purchase_token', 'is', null)
    .in('subscription_status', ['trialing', 'active', 'past_due'])
    .lt('current_period_end', new Date(now).toISOString()).limit(limit);
  if (error) throw error;
  const results: string[] = [];
  for (const p of data ?? []) {
    try {
      const sub = await getPlaySubscription(p.play_purchase_token!);
      if (sub) {
        const s = await syncPlay(p.id, p.play_purchase_token!, sub);
        results.push(`${p.id.slice(0, 8)} ${s.status}`);
      } else {
        const { error: e } = await db.from('profiles').update({ plan: 'free', subscription_status: 'canceled', cancel_at_period_end: false, updated_at: new Date(now).toISOString() }).eq('id', p.id);
        if (e) throw e;
        results.push(`${p.id.slice(0, 8)} canceled (unknown to Google)`);
      }
    } catch (e) {
      results.push(`${p.id.slice(0, 8)} error ${(e as Error).message}`);
    }
  }
  return { checked: data?.length ?? 0, results };
}
