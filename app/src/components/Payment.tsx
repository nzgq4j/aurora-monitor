'use client';

import { useEffect, useState } from 'react';
import { C } from '../data';
import { PAYMENTS, useAuth } from '../lib/auth';
import { inApp } from '../lib/native';
import { playBilling } from '../lib/playBilling';
import { useStore } from '../store';
import { useI18n } from '../i18n/I18n';
import { PlayCancel } from './PlayCancel';

/** A current subscription: paid, in a trial, or a payment being retried. */
const CURRENT = ['trialing', 'active', 'past_due'];

const link = { fontWeight: 700, fontSize: 15, color: 'var(--green)', alignSelf: 'flex-start' } as const;

/**
 * Cancelling, at the bottom of the plans page. Google Play: "Cancel subscription" while it is active and
 * renewing (PlayCancel; payment methods and resubscribing are handled by Google Play itself). Stripe, on the
 * website: "Cancel membership" while the subscription is current, which opens Stripe's billing page.
 */
export function CancelSection() {
  const { cancelPlan, live } = useStore();
  const { profile } = useAuth();
  const { t } = useI18n();
  const [appView, setAppView] = useState(false);
  useEffect(() => setAppView(inApp()), []); // eslint-disable-line react-hooks/set-state-in-effect -- read once after mount
  if (!live || !profile) return null;
  const playBilled = profile.billingSource === 'play' && !!profile.playPurchaseToken;
  if (playBilled) return <PlayCancel />;
  const stripeCurrent = PAYMENTS && profile.hasBilling && CURRENT.includes(profile.subscriptionStatus ?? '') && !profile.cancelAtPeriodEnd;
  if (!stripeCurrent || appView) return null;
  return (
    <section style={{ borderTop: '1px solid var(--line)', paddingTop: 20, marginTop: 8 }}>
      <button type="button" className="btn" onClick={cancelPlan} style={{ ...link, color: C.red }}>{t('billing.cancel')}</button>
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
      style={{ ...link, marginTop: 4, opacity: busy ? .6 : 1 }}>
      {busy ? t('common.oneMoment') : t('paywall.restore')}
    </button>
  );
}
