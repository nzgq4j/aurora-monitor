import data from '../../../../content/learn/data/kp-recurrence.json';
import { dateText } from './chartKit';
import { RecurrenceCalendarClient, type Period } from './RecurrenceCalendarClient';

/**
 * V3.3: daily maximum Kp in 27-day Bartels rotation rows, for 2016–2017 (default) and 2025–2026. Data: GFZ Potsdam.
 * Server part: reduces each period to its first day, first Bartels rotation/day and the daily values.
 */
export function RecurrenceCalendar() {
  const periods: Period[] = data.periods.map((p, i) => ({
    label: i === 0 ? '2016–2017' : '2025–2026',
    detail: i === 0 ? 'Declining phase of Cycle 24' : `After the Cycle 25 maximum, to ${dateText(Date.parse(p.dates[p.dates.length - 1]))} (recent days preliminary)`,
    start: Date.parse(p.dates[0]),
    rot0: p.bartels[0],
    day0: p.bartelsDay[0],
    kp: p.kpMax.map(v => Math.round(v * 1000) / 1000),
  }));
  return <RecurrenceCalendarClient periods={periods} />;
}
