import { NextResponse } from 'next/server';
import { supabaseAdmin, userFromRequest } from '../../../../lib/billing';
import { cancelPlay, getPlaySubscription, playAccount, syncPlay } from '../../../../lib/play';

export const dynamic = 'force-dynamic';

/**
 * "Cancel subscription" in the app for a Google Play membership: POST with the user's Supabase access token.
 * Only the signed-in member's own Play purchase (the token on their profile) can be cancelled. Renewal stops;
 * the membership runs to the end of the paid period. The profile is then refreshed from Google, so the app
 * shows the new state straight away (the real-time notification that follows changes nothing further).
 */
export async function POST(req: Request) {
  if (!playAccount()) return NextResponse.json({ error: 'not_configured' }, { status: 503 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: 'signed_out' }, { status: 401 });
  const { data: p, error } = await supabaseAdmin().from('profiles').select('billing_source, play_purchase_token').eq('id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'failed' }, { status: 500 });
  const token = p?.billing_source === 'play' ? p.play_purchase_token : null;
  if (!token) return NextResponse.json({ error: 'no_play_subscription' }, { status: 404 });
  try {
    await cancelPlay(token);
    const sub = await getPlaySubscription(token);
    const s = sub ? await syncPlay(user.id, token, sub) : null;
    console.log('play cancel', user.id.slice(0, 8), s?.status ?? 'unknown');
    return NextResponse.json({ ok: true, status: s?.status ?? null, expiry: s?.expiry ?? null, cancelAtPeriodEnd: s?.cancelAtPeriodEnd ?? true });
  } catch (e) {
    console.error('play cancel', user.id.slice(0, 8), (e as Error).message);
    return NextResponse.json({ error: 'failed' }, { status: 502 });
  }
}
