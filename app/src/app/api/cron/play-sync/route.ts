import { NextResponse } from 'next/server';
import { supabaseAdmin } from '../../../../lib/billing';
import { playAccount, reconcilePlay } from '../../../../lib/play';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Hourly from Supabase pg_cron (supabase/migrations/…_play_sync.sql) with a single-use ticket, as
 * /api/cron/social: Play memberships whose paid period has ended are checked with Google again, so a
 * cancelled one moves to Free on its billing date even if Google's real-time notification never arrived.
 */
export async function POST(req: Request) {
  const ticket = req.headers.get('x-cron-ticket');
  if (!ticket || !/^[0-9a-f-]{36}$/i.test(ticket)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  let db;
  try { db = supabaseAdmin(); } catch { return NextResponse.json({ error: 'not_configured' }, { status: 503 }); }
  const { data: ok, error } = await db.rpc('consume_cron_ticket', { t: ticket });
  if (error || ok !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!playAccount()) return NextResponse.json({ ok: true, skipped: 'not_configured' });
  try {
    const r = await reconcilePlay();
    if (r.checked) console.log('play sync', JSON.stringify(r));
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    console.error('play sync', (e as Error).message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
