import { describe, expect, it } from 'vitest';
import { activityLevel } from './activityLevel';

const NOW = Date.UTC(2026, 11, 14, 20, 38);
const wind = (bz: number, ago = 5) => ({ t: NOW - ago * 6e4, bz });
const hemi = (north: number, ago = 10) => ({ t: NOW - ago * 6e4, north });

describe('activityLevel', () => {
  it('follows Kp when the solar wind is calm', () => {
    expect(activityLevel(2.67, wind(1), hemi(8), NOW)).toEqual({ level: 'quiet', g: 0, lifted: false });
    expect(activityLevel(4.33, wind(1), hemi(8), NOW).level).toBe('active');
  });
  it('lifts a low Kp when Bz is strongly south and hemispheric power is high', () => {
    expect(activityLevel(2.67, wind(-6.3), hemi(40), NOW)).toEqual({ level: 'active', g: 0, lifted: true });
    expect(activityLevel(2, wind(0), hemi(55), NOW).level).toBe('active');
  });
  it('lifts to unsettled on southward Bz or moderate power alone', () => {
    expect(activityLevel(1.67, wind(-5.5), hemi(10), NOW).level).toBe('unsettled');
    expect(activityLevel(1.67, wind(2), hemi(24), NOW).level).toBe('unsettled');
  });
  it('ignores stale live data', () => {
    expect(activityLevel(2, wind(-8, 90), hemi(60, 200), NOW)).toEqual({ level: 'quiet', g: 0, lifted: false });
  });
  it('keeps storms defined by Kp', () => {
    expect(activityLevel(5.33, wind(2), hemi(10), NOW)).toEqual({ level: 'storm', g: 1, lifted: false });
    expect(activityLevel(null, wind(-9), hemi(80), NOW).level).toBe('unavailable');
  });
});
