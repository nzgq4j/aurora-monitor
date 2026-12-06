'use client';

import { useEffect, useState } from 'react';
import { C } from '../data';
import { PAYMENTS, useAuth } from '../lib/auth';
import { inApp } from '../lib/native';
import { PLAY_MANAGE_URL, playBilling } from '../lib/playBilling';
import { useStore } from '../store';
import { useI18n } from '../i18n/I18n';
import { PlayCancel } from './PlayCancel';

/** A current subscription: paid, in a trial, or a payment being retried (cancelled ones count until they end). */
const CURRENT = ['trialing', 'active', 'past_due'];

const link = { fontWeight: 700, fontSize: 14, color: 'var(--green)', alignSelf: 'flex-start' } as const;

/**
 * A Google Play membership: who bills it, a payment problem, "renewal is off" once cancelled, and the two things
 * only Google Play can do (turn renewal back on, change the payment method). Cancelling is PlayCancel, below.
 */
function PlayBilling() {
  const { profile } = useAuth();
  const { t, date } = useI18n();
  const off = !!profile?.cancelAtPeriodEnd;
  const until = profile?.currentPeriodEnd ? date(profile.currentPeriodEnd, { month: 'long', day: 'numeric', year: 'numeric' }) : null;
  const openPlay = () => window.open(PLAY_MANAGE_URL, '_blank', 'noopener');
  return (
    <>
      <span style={{ fontWeight: 700, fontSize: 18 }}>{t('billing.play')}</span>
      {profile?.subscriptionStatus === 'past_due' && <span role="status" style={{ fontSize: 14, fontWeight: 600, color: C.amber }}>{t('billing.playPastDue')}</span>}
      {off && <span role="status" style={{ fontSize: 14, color: 'var(--soft)' }}>{until ? t('billing.playOff', { date: until }) : t('billing.playOffNoDate')}</span>}
      {off && <button type="button" className="btn" onClick={openPlay} style={{ ...link, marginTop: 6 }}>{`${t('billing.playResume')} →`}</button>}
      <button type="button" className="btn" onClick={openPlay} style={{ ...link, fontWeight: 600, color: 'var(--soft)', marginTop: off ? 0 : 6 }}>{`${t('billing.playPayment')} →`}</button>
    </>
  );
}

/**
 * Payment, at the bottom of the plans page, only while the member has a current subscription: Google Play or
 * Stripe (managed on the website), and cancelling. For Google Play, "Cancel subscription" shows only while the
 * subscription is active and renewing (PlayCancel).
 */
export function PaymentSection() {
  const { plan, planIndex, cancelPlan, openBilling, live } = useStore();
  const { profile } = useAuth();
  const { t, money } = useI18n();
  const [opening, setOpening] = useState(false);
  const [appView, setAppView] = useState(false);
  useEffect(() => setAppView(inApp()), []); // eslint-disable-line react-hooks/set-state-in-effect -- read once after mount
  const planName = t(`tier.${plan.id}`);
  // Google Play subscriptions are cancelled here; in the app, a Stripe subscription is managed on the website.
  const playBilled = live && profile?.billingSource === 'play' && !!profile.playPurchaseToken;
  const stripeCustomer = live && PAYMENTS && !!profile?.hasBilling && !playBilled;
  if (!live || !CURRENT.includes(profile?.subscriptionStatus ?? '')) return null;
  return (
    <section aria-labelledby="payment-h" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 22 }}>
        <span id="payment-h" className="label">{t('billing.payment')}</span>
        {playBilled ? (
          <PlayBilling />
        ) : stripeCustomer && appView ? (
          <>
            <span style={{ fontWeight: 700, fontSize: 18 }}>{t('billing.stripe')}</span>
            <span style={{ fontSize: 14, color: 'var(--soft)' }}>{t('billing.webOnly')}</span>
          </>
        ) : stripeCustomer ? (
          <>
            <span style={{ fontWeight: 700, fontSize: 18 }}>{t('billing.stripe')}</span>
            {profile?.subscriptionStatus === 'past_due' && <span role="status" style={{ fontSize: 14, fontWeight: 600, color: C.amber }}>{t('billing.pastDue')}</span>}
            <span style={{ fontSize: 14, color: 'var(--soft)' }}>{t('billing.manageBody')}</span>
            <button type="button" className="btn" disabled={opening} onClick={async () => { setOpening(true); await openBilling(); setOpening(false); }}
              style={{ ...link, marginTop: 6, opacity: opening ? .6 : 1 }}>
              {opening ? t('common.oneMoment') : `${t('billing.manage')} →`}
            </button>
          </>
        ) : (
          <>
            <span style={{ fontWeight: 700, fontSize: 18 }}>{t('billing.noMethod')}</span>
            <span style={{ fontSize: 14, color: 'var(--soft)' }}>
              {!planIndex ? t('billing.freeNever')
                : live && PAYMENTS ? t('billing.noCardNeeded')
                : t('billing.after', { plan: planName, price: t('billing.aYear', { price: money(plan.y) }) })}
            </span>
          </>
        )}
      </div>
      {playBilled && <PlayCancel />}
      {planIndex > 0 && !(appView && stripeCustomer) && !playBilled && (
        <button type="button" className="btn" onClick={cancelPlan} style={{ alignSelf: 'flex-start', fontWeight: 600, fontSize: 14, color: C.red }}>{t('billing.cancel')}</button>
      )}
    </section>
  );
}

/**
 * "Restore purchase" at the bottom of the plans page in the Android app: re-checks this Google account's
 * Play purchases and applies a Chaser one (e.g. after reinstalling, or on a new phone). Shown with or
 * without a current subscription.
 */
export function RestorePurchase() {
  const { restore } = useStore();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [app, setApp] = useState(false);
  useEffect(() => setApp(!!playBilling()), []); // eslint-disable-line react-hooks/set-state-in-effect -- read once after mount
  if (!app) return null;
  return (
    <button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); await restore(); setBusy(false); }}
      style={{ ...link, fontSize: 15, marginTop: 4, opacity: busy ? .6 : 1 }}>
      {busy ? t('common.oneMoment') : t('paywall.restore')}
    </button>
  );
}
