'use client';

import { useEffect, useState } from 'react';
import { COMPARE, TIERS, TRIAL_DAYS } from '../data';
import { useStore } from '../store';
import { useAuth } from '../lib/auth';
import { playOffers, type PlayOffers } from '../lib/playBilling';
import { useI18n } from '../i18n/I18n';
import { ROW_ICON } from '../screens/Plans';
import { BottomSheet } from './BottomSheet';

/**
 * The membership sheet in the Android app (Google Play billing): what Chaser adds, the yearly plan at
 * Google Play's own price, a free-trial (or subscribe) button, and Restore purchase. Opened by any
 * "upgrade" or "see memberships" action for a Free member (store.go('plans')); the website keeps the
 * Plans page.
 */
export function Paywall() {
  const { s, set, subscribe, restore } = useStore();
  const { profile } = useAuth();
  const { t, money } = useI18n();
  const [offers, setOffers] = useState<PlayOffers | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  useEffect(() => { if (s.paywall) void playOffers().then(setOffers); }, [s.paywall]);
  if (!s.paywall) return null;

  const chaser = TIERS[TIERS.length - 1];
  const annual = offers?.annual;
  const trialOffer = !profile?.trialEndsAt ? annual?.trial ?? null : null;
  const price = annual?.base?.price ?? trialOffer?.price ?? money(chaser.y);
  const days = trialOffer?.trialDays ?? TRIAL_DAYS;
  // Without Play's offers yet (still loading), a member who never had a trial is offered one.
  const trial = trialOffer ? true : !offers && !profile?.trialEndsAt;
  const run = async (what: 'buy' | 'restore') => { setBusy(what); await (what === 'buy' ? subscribe() : restore()); setBusy(null); };
  const feature = (row: (typeof COMPARE)[number]) => {
    const v = t(`cmp.${row}.chaser`);
    return v === '✓' ? t(`cmp.${row}`) : `${t(`cmp.${row}`)}: ${v}`;
  };

  return (
    <BottomSheet title={t('paywall.title')} hideTitle onClose={() => set({ paywall: false })}>
      <div className="paywall">
        <div>
          <p className="paywall-name">{t('tier.chaser')}</p>
          <p className="paywall-sub">{t('paywall.plus')}</p>
        </div>
        <ul className="paywall-list">
          {COMPARE.map(row => (
            <li key={row}>
              <span className="paywall-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18"><path d={ROW_ICON[row]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              <span>{feature(row)}</span>
            </li>
          ))}
        </ul>
        <div role="radiogroup" aria-label={t('plans.pick')}>
          <div role="radio" aria-checked="true" tabIndex={0} className="paywall-option">
            <span className="paywall-radio" aria-hidden="true" />
            <span className="paywall-option-text"><b>{t('paywall.yearly')}</b><span>{t('paywall.perYear')}</span></span>
            <b className="paywall-price">{price}</b>
          </div>
        </div>
        <button type="button" className="btn paywall-cta" disabled={!!busy} onClick={() => run('buy')}>
          {busy === 'buy' ? t('common.oneMoment') : trial ? t('plans.ctaTrial', { days }) : t('paywall.subscribe', { price })}
        </button>
        <button type="button" className="btn paywall-restore" disabled={!!busy} onClick={() => run('restore')}>
          {busy === 'restore' ? t('common.oneMoment') : t('paywall.restore')}
        </button>
        <p className="paywall-foot">{trial ? t('paywall.footTrial', { days, price }) : t('paywall.foot')}</p>
      </div>
    </BottomSheet>
  );
}
