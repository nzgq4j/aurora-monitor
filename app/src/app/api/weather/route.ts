import { NextResponse, type NextRequest } from 'next/server';
import { viewingWeather } from '../../../lib/weather';

export type { ViewingWeather } from '../../../lib/weather';

/** Viewing weather at a point: temperature and feels-like, wind, visibility, precipitation and dew (Open-Meteo). */
export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lon = Number(req.nextUrl.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ error: 'lat and lon are required' }, { status: 400 });
  }
  const w = await viewingWeather(lat, lon);
  if (!w) return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  return NextResponse.json(w, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=900' } });
}
