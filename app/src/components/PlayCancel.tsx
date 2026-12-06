'use client';

import { useState } from 'react';
import { C } from '../data';
import { useAuth } from '../lib/auth';
import { useStore } from '../store';
import { useI18n } from '../i18n/I18n';

const PAID = ['trialing', 'active', 'past_due'];

/**
 * "Cancel subscription" for a Google Play membership, at the bottom of the plans page: shown only while a
 * Play subscription is active and still renewing. Asks to confirm, then stops renewal in the app (the member
 * moves to Free on the next billing date).
 */
export function PlayCancel() {
  const { profile } = useAuth();
  const { live, cancelPlan } = useStore();
  const { t, date } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = live && profile?.billingSource === 'play' && !!profile.playPurchaseToken
    && PAID.includes(profile.subscriptionStatus ?? '') && !profile.cancelAtPeriodEnd;
  if (!active) return null;
  const until = profile?.currentPeriodEnd ? date(profile.currentPeriodEnd, { month: 'long', day: 'numeric', year: 'numeric' }) : null;
  const link = { fontWeight: 700, fontSize: 15, color: 'var(--green)', alignSelf: 'flex-start' } as const;
  return (
    <section aria-label={t('billing.playCancel')} style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: '1px solid var(--line)', paddingTop: 20, marginTop: 8 }}>
      {!confirming ? (
        <button type="button" className="btn" onClick={() => setConfirming(true)} style={{ ...link, color: C.red }}>{t('billing.playCancel')}</button>
      ) : (
        <>
          <span style={{ fontSize: 14, color: 'var(--soft)' }}>{until ? t('billing.playConfirm', { date: until }) : t('billing.playConfirmNoDate')}</span>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); await cancelPlan(); setBusy(false); setConfirming(false); }}
              style={{ ...link, color: C.red, opacity: busy ? .6 : 1 }}>{busy ? t('common.oneMoment') : t('billing.playConfirmYes')}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)} style={link}>{t('billing.playKeep')}</button>
          </div>
        </>
      )}
    </section>
  );
}
