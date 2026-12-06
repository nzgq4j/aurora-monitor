'use client';

import { useEffect, useState } from 'react';
import { playBilling } from '../lib/playBilling';
import { useStore } from '../store';
import { useI18n } from '../i18n/I18n';

const link = { fontWeight: 700, fontSize: 15, color: 'var(--green)', alignSelf: 'flex-start' } as const;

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
      style={{ ...link, alignSelf: 'center', textAlign: 'center', marginTop: 4, opacity: busy ? .6 : 1 }}>
      {busy ? t('common.oneMoment') : t('paywall.restore')}
    </button>
  );
}
