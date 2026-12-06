#!/usr/bin/env python3
"""
Fetch and preprocess real data and images for the Polar Lights "Learn" articles.

Run from the app/ directory (Python 3.12, open internet):
    pip install requests numpy pillow
    python scripts/learn-data.py

Writes (minified JSON, each with "source" and "retrieved"):
  content/learn/data/sunspots.json
  content/learn/data/solar-cycle-status.json
  content/learn/data/kp-recurrence.json
  content/learn/data/ap-by-month.json
  content/learn/data/storm-2024-05.json
  content/learn/data/two-storms.json
  content/learn/data/substorm-night.json
and images:
  public/learn/viz/v3-1.webp   (SDO/AIA 193 coronal hole, annotated)
  public/learn/viz/v4-2.webp   (SOHO/LASCO C3 halo CME sequence)

Each item runs independently: a failure is reported and the others still run.
The process exits non-zero only if a required item failed.

Event choices (made by exploring the data beforehand; evidence in comments below):
  * Coronal-hole high-speed stream: 2017-03-26 12 UT to 2017-03-29 12 UT.
  * May 2024 CME storm: 2024-05-10 12 UT to 2024-05-13 12 UT (shock ~17:05 UT on 10 May).
  * Substorm night: 2025-01-17 18 UT to 2025-01-18 06 UT.
  * Coronal hole image: SDO/AIA 193, 2023-12-02 ~12:00 UT.
  * Halo CME: SOHO/LASCO C3, 2024-10-09 (CME from the X1.8 flare at ~01:56 UT).
  * Hemispheric power: not included. NOAA's archived POES hemispheric power text files at
    NCEI (poes-metop-space-environment-monitor/access/l2/v01r00/txt) end in 2014, and SWPC's
    aurora-nowcast-hemi-power.txt only covers a rolling recent window, so no reliable archive
    exists for a 2024-2025 night. Charts use AE/AL instead.
"""
from __future__ import annotations

import datetime as dt
import io
import json
import math
import os
import sys
import time
import traceback
from collections import deque

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RETRIEVED = "2026-12-06"
DATA_DIR = os.path.join("content", "learn", "data")
VIZ_DIR = os.path.join("public", "learn", "viz")
UA = {"User-Agent": "learn-data-script/1.0 (python-requests)"}
SUMMARY: list[str] = []

SILSO_M = "https://www.sidc.be/SILSO/INFO/snmtotcsv.php"
SILSO_S = "https://www.sidc.be/SILSO/INFO/snmstotcsv.php"
GFZ_KP = "https://kp.gfz-potsdam.de/app/files/Kp_ap_Ap_SN_F107_since_1932.txt"
GFZ_JSON = "https://kp.gfz-potsdam.de/app/json/"
OMNI_1MIN = "https://spdf.gsfc.nasa.gov/pub/data/omni/high_res_omni/monthly_1min/omni_min{y}{m:02d}.asc"
OMNI_HOURLY = "https://spdf.gsfc.nasa.gov/pub/data/omni/low_res_omni/omni2_{y}.dat"
HV = "https://api.helioviewer.org/v2/"

SRC_SILSO = ("SILSO, Royal Observatory of Belgium, Brussels: monthly mean total sunspot number (V2.0) "
             "and 13-month smoothed monthly total sunspot number")
SRC_GFZ = ("GFZ German Research Centre for Geosciences, Potsdam: Kp, ap and Ap indices "
           "(Matzka et al. 2021, doi:10.5880/Kp.0001)")
SRC_OMNI = ("NASA GSFC Space Physics Data Facility OMNI data (King and Papitashvili 2005), solar wind "
            "time-shifted to the bow shock nose; AE/AL/AU and SYM-H from the WDC for Geomagnetism, Kyoto")


# --------------------------------------------------------------------------- helpers
def log(msg: str) -> None:
    print(msg, flush=True)


def fetch(url: str, params: dict | None = None, timeout: int = 120, tries: int = 4) -> bytes:
    last = None
    for k in range(tries):
        try:
            r = requests.get(url, params=params, timeout=timeout, headers=UA)
            r.raise_for_status()
            if not r.content:
                raise RuntimeError("empty response")
            return r.content
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(3 * (k + 1))
    raise RuntimeError(f"download failed after {tries} tries: {url} ({last})")


_cache: dict[str, bytes] = {}


def fetch_text(url: str, **kw) -> str:
    if url not in _cache:
        _cache[url] = fetch(url, **kw)
    return _cache[url].decode("utf-8", "replace")


def write_json(name: str, obj: dict) -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    path = os.path.join(DATA_DIR, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    SUMMARY.append(f"{path}: {os.path.getsize(path):,} bytes")


def iso(t: dt.datetime) -> str:
    return t.strftime("%Y-%m-%dT%H:%MZ")


def clean(x: float, nd: int | None = 1):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    if nd is None or nd == 0:
        return int(round(float(x)))
    return round(float(x), nd)


# --------------------------------------------------------------------------- GFZ Kp
_kp_rows: list[dict] | None = None


def kp_rows() -> list[dict]:
    """Parse the GFZ Kp/ap/Ap file. Columns: YYYY MM DD days days_m Bsr dB Kp1..Kp8 ap1..ap8 Ap SN F10.7obs F10.7adj D"""
    global _kp_rows
    if _kp_rows is None:
        rows = []
        for line in fetch_text(GFZ_KP, timeout=180).splitlines():
            if line.startswith("#"):
                continue
            p = line.split()
            if len(p) < 28:
                continue
            rows.append(dict(date=dt.date(int(p[0]), int(p[1]), int(p[2])), bsr=int(p[5]), db=int(p[6]),
                             kp=[float(x) for x in p[7:15]], Ap=int(p[23]), D=int(p[27])))
        if not rows:
            raise RuntimeError("no rows parsed from GFZ Kp file")
        _kp_rows = rows
    return _kp_rows


def kp3(t0: dt.datetime, hours: int) -> tuple[list[str], list[float]]:
    ts, vs = [], []
    t1 = t0 + dt.timedelta(hours=hours)
    for r in kp_rows():
        if not (t0.date() - dt.timedelta(days=1) <= r["date"] <= t1.date()):
            continue
        for i in range(8):
            t = dt.datetime.combine(r["date"], dt.time(3 * i))
            if t0 <= t < t1 and r["kp"][i] >= 0:
                ts.append(iso(t))
                vs.append(r["kp"][i])
    return ts, vs


# --------------------------------------------------------------------------- OMNI
# High-resolution (1-min) ASCII record, whitespace-separated (0-based index), per hroformat.txt:
# 0 year, 1 doy, 2 hour, 3 minute, 13 |B| (F8.2, fill 9999.99), 17 By GSM, 18 Bz GSM (fill 9999.99),
# 21 flow speed (F8.1, fill 99999.9), 25 proton density (F7.2, fill 999.99),
# 37 AE, 38 AL, 39 AU (I6, fill 99999), 41 SYM-H (I6, fill 99999).
HRO_COLS = {"Bt": (13, 9999.0), "Bz": (18, 9999.0), "V": (21, 99999.0), "N": (25, 999.0),
            "AE": (37, 99999), "AL": (38, 99999), "SYMH": (41, 99999)}


def omni_1min(t0: dt.datetime, t1: dt.datetime) -> tuple[np.ndarray, dict[str, np.ndarray]]:
    """Return minute offsets from t0 and series (NaN for fill) for [t0, t1)."""
    months = sorted({(t0.year, t0.month), ((t1 - dt.timedelta(minutes=1)).year, (t1 - dt.timedelta(minutes=1)).month)})
    mins, cols = [], {k: [] for k in HRO_COLS}
    for (y, m) in months:
        txt = fetch_text(OMNI_1MIN.format(y=y, m=m), timeout=300)
        a = np.loadtxt(io.StringIO(txt))
        if a.ndim != 2 or a.shape[1] < 46:
            raise RuntimeError(f"unexpected OMNI 1-min format for {y}-{m:02d}: shape {a.shape}")
        base = dt.datetime(y, 1, 1)
        off = ((a[:, 1] - 1) * 1440 + a[:, 2] * 60 + a[:, 3]) + (base - t0).total_seconds() / 60
        sel = (off >= 0) & (off < (t1 - t0).total_seconds() / 60)
        mins.append(off[sel])
        for k, (c, fill) in HRO_COLS.items():
            x = a[sel, c].astype(float)
            x[np.abs(x) >= fill * 0.999] = np.nan
            cols[k].append(x)
    return np.concatenate(mins).astype(int), {k: np.concatenate(v) for k, v in cols.items()}


def bin_series(minutes: np.ndarray, x: np.ndarray, width: int, n: int, how: str = "mean") -> list[float]:
    out = []
    b = minutes // width
    for i in range(n):
        s = x[b == i]
        s = s[~np.isnan(s)]
        if len(s) == 0:
            out.append(float("nan"))
        else:
            out.append(float(np.median(s) if how == "median" else s.mean()))
    return out


# OMNI2 hourly record (omni2.text), whitespace-separated (0-based index):
# 0 year, 1 doy, 2 hour, 8 |B| avg, 16 Bz GSM (fill 999.9), 23 proton density (fill 999.9),
# 24 flow speed (fill 9999.), 38 Kp*10, 40 Dst.
def omni_hourly_speed(t0: dt.datetime, hours: int) -> list[int | None]:
    years = sorted({t0.year, (t0 + dt.timedelta(hours=hours - 1)).year})
    vals: dict[dt.datetime, float] = {}
    for y in years:
        a = np.loadtxt(io.StringIO(fetch_text(OMNI_HOURLY.format(y=y), timeout=180)))
        for r in a:
            t = dt.datetime(int(r[0]), 1, 1) + dt.timedelta(days=int(r[1]) - 1, hours=int(r[2]))
            vals[t] = float(r[24])
    out = []
    for h in range(hours):
        v = vals.get(t0 + dt.timedelta(hours=h))
        out.append(None if v is None or v >= 9999 else int(round(v)))
    return out


# --------------------------------------------------------------------------- 1 + 2: sunspots
def item_sunspots() -> None:
    def silso(url):
        d = {}
        for line in fetch_text(url).splitlines():
            p = line.strip().split(";")
            if len(p) < 4:
                continue
            try:
                y, m, v = int(p[0]), int(p[1]), float(p[3])
            except ValueError:
                continue
            d[f"{y:04d}-{m:02d}"] = None if v < 0 else round(v, 1)
        if not d:
            raise RuntimeError(f"no data parsed from {url}")
        return d

    mo, sm = silso(SILSO_M), silso(SILSO_S)
    months = sorted(k for k in mo if k >= "1996-01" and mo[k] is not None)
    bounds = [(23, "1996-08", "2008-12"), (24, "2008-12", "2019-12"), (25, "2019-12", None)]
    cycles = []
    for c, a, b in bounds:
        ks = [k for k in months if k >= a and (b is None or k <= b) and sm.get(k) is not None]
        mx = max(ks, key=lambda k: sm[k])
        cycles.append({"cycle": c, "minMonth": a, "maxMonth": mx, "maxSmoothed": sm[mx]})
    write_json("sunspots.json", {
        "source": SRC_SILSO, "sourceUrls": [SILSO_M, SILSO_S], "retrieved": RETRIEVED,
        "months": months, "monthly": [mo[k] for k in months], "smoothed": [sm.get(k) for k in months],
        "cycles": cycles,
        "notes": "Cycle minima (start months) are the SILSO smoothed minima 1996-08, 2008-12 and 2019-12; "
                 "maxMonth/maxSmoothed are the highest 13-month smoothed values within each cycle in this data. "
                 "The smoothed value needs 6 months of data on either side, so the last 6 months are null.",
    })
    last_s = [k for k in months if sm.get(k) is not None][-1]
    c25 = cycles[2]
    ya, ma = map(int, c25["maxMonth"].split("-"))
    yb, mb = map(int, last_s.split("-"))
    status = {
        "source": SRC_SILSO, "sourceUrls": [SILSO_M, SILSO_S], "retrieved": RETRIEVED,
        "latestSmoothed": sm[last_s], "latestSmoothedMonth": last_s,
        "latestMonthly": mo[months[-1]], "latestMonthlyMonth": months[-1],
        "cycle25MaxSmoothed": c25["maxSmoothed"], "cycle25MaxMonth": c25["maxMonth"],
        "monthsSinceMax": (yb - ya) * 12 + (mb - ma),
        "monthsSinceMaxNote": "months from the Cycle 25 smoothed maximum to the latest available smoothed month",
    }
    write_json("solar-cycle-status.json", status)
    SUMMARY.append("  cycles: " + "; ".join(f"C{c['cycle']} max {c['maxSmoothed']} in {c['maxMonth']}" for c in cycles))
    SUMMARY.append(f"  latest smoothed {sm[last_s]} ({last_s}); latest monthly {mo[months[-1]]} ({months[-1]})")


# --------------------------------------------------------------------------- 3: kp recurrence
def item_kp_recurrence() -> None:
    rows = kp_rows()

    def period(label, a, b):
        sel = [r for r in rows if a <= r["date"] <= b and min(r["kp"]) >= 0]
        return {"label": label, "dates": [r["date"].isoformat() for r in sel],
                "kpMax": [max(r["kp"]) for r in sel], "Ap": [r["Ap"] for r in sel],
                "bartels": [r["bsr"] for r in sel], "bartelsDay": [r["db"] for r in sel]}

    last = rows[-1]["date"]
    write_json("kp-recurrence.json", {
        "source": SRC_GFZ, "sourceUrl": GFZ_KP, "retrieved": RETRIEVED,
        "notes": "kpMax is the largest of the eight 3-hourly Kp values of the UT day (thirds as decimals, "
                 "e.g. 4.667 = 5-, 5.333 = 5+). Ap is the daily equivalent amplitude. bartels is the Bartels "
                 "27-day solar rotation number and bartelsDay the day (1-27) within it, both from the GFZ file. "
                 "The most recent days may be preliminary (nowcast) values.",
        "periods": [period("2016-2017 (declining phase of Cycle 24)", dt.date(2016, 1, 1), dt.date(2017, 12, 31)),
                    period(f"2025-01-01 to {last.isoformat()}", dt.date(2025, 1, 1), last)],
    })
    SUMMARY.append(f"  Kp data through {last.isoformat()}")


# --------------------------------------------------------------------------- 4: ap by month
def item_ap_by_month() -> None:
    rows = kp_rows()

    def agg(y0, y1):
        s = [[] for _ in range(12)]
        for r in rows:
            if y0 <= r["date"].year <= y1 and r["Ap"] >= 0:
                s[r["date"].month - 1].append(r["Ap"])
        return [round(float(np.mean(x)), 1) for x in s], [int(sum(v >= 30 for v in x)) for x in s]

    last_full = max(r["date"].year for r in rows if r["date"].month == 12 and r["date"].day == 31)
    m_all, s_all = agg(1932, last_full)
    m_rec, s_rec = agg(1996, last_full)
    write_json("ap-by-month.json", {
        "source": SRC_GFZ, "sourceUrl": GFZ_KP, "retrieved": RETRIEVED,
        "months": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        "meanApAll": m_all, "meanAp1996": m_rec, "stormDaysAll": s_all, "stormDays1996": s_rec,
        "periodAll": f"1932-{last_full}", "period1996": f"1996-{last_full}",
        "yearsAll": last_full - 1932 + 1, "years1996": last_full - 1996 + 1,
        "notes": "meanAp = mean of daily Ap for each calendar month over complete years; stormDays = number of "
                 "days with daily Ap >= 30 in that calendar month, summed over all years of the period.",
    })
    SUMMARY.append(f"  meanAp 1932-{last_full}: {m_all}")


# --------------------------------------------------------------------------- 5: May 2024 storm
def item_storm_2024() -> None:
    t0, t1 = dt.datetime(2024, 5, 10), dt.datetime(2024, 5, 13)
    kt, kv = kp3(t0, 72)
    hp = json.loads(fetch(GFZ_JSON, params={"start": "2024-05-10T00:00:00Z", "end": "2024-05-13T00:00:00Z",
                                            "index": "Hp30"}).decode())
    hp_t = [s.replace(":00Z", "Z") for s in hp["datetime"]]
    hp_v = hp["Hp30"]
    # keep [t0, t1)
    keep = [i for i, s in enumerate(hp["datetime"]) if s < "2024-05-13T00:00:00Z"]
    hp_t, hp_v = [hp_t[i] for i in keep], [hp_v[i] for i in keep]

    mins, d = omni_1min(t0, t1)
    n = 72 * 12
    out = {"t": [iso(t0 + dt.timedelta(minutes=5 * i)) for i in range(n)]}
    spec = [("Bt", "Bt", "mean", 1), ("Bz", "BzGSM", "mean", 1), ("V", "speed", "median", 0),
            ("N", "density", "median", 1), ("AE", "AE", "mean", 0), ("AL", "AL", "mean", 0), ("SYMH", "SYMH", "mean", 0)]
    for k, name, how, nd in spec:
        out[name] = [clean(v, nd) for v in bin_series(mins, d[k], 5, n, how)]

    # Shock: first minute after 12 UT on 10 May where speed exceeds the median of the previous 15 min by > 150 km/s
    shock = None
    order = np.argsort(mins)
    m_s, v_s = mins[order], d["V"][order]
    for i in range(15, len(m_s)):
        if m_s[i] < 12 * 60:
            continue
        prev = v_s[max(0, i - 15):i]
        prev = prev[~np.isnan(prev)]
        if len(prev) and not np.isnan(v_s[i]) and v_s[i] - np.median(prev) > 150:
            shock = t0 + dt.timedelta(minutes=int(m_s[i]))
            pre_v, post_v = float(np.median(prev)), float(np.nanmedian(v_s[i:i + 10]))
            break
    if shock is None:
        raise RuntimeError("could not find the shock in OMNI data")

    write_json("storm-2024-05.json", {
        "source": "Kp and Hp30: GFZ Potsdam (Kp: Matzka et al. 2021, doi:10.5880/Kp.0001; Hp30: Yamazaki et al. 2022, "
                  "doi:10.5880/Hpo.0002). Solar wind, IMF, AE, AL and SYM-H: " + SRC_OMNI + ".",
        "sourceUrls": [GFZ_KP, GFZ_JSON + "?start=2024-05-10T00:00:00Z&end=2024-05-13T00:00:00Z&index=Hp30",
                       OMNI_1MIN.format(y=2024, m=5)],
        "retrieved": RETRIEVED, "start": iso(t0), "end": iso(t1),
        "kp": {"t": kt, "values": kv, "note": "3-hourly Kp; t is the start of each 3-hour interval (UT)."},
        "hp30": {"t": hp_t, "values": hp_v,
                 "note": "Hp30 half-hourly index; t is the start of each 30-min interval (UT). Hp30 is open-ended and can exceed 9."},
        "omni5min": dict(out, note="5-min values from OMNI 1-min data. Means for Bt and BzGSM (nT), AE, AL and SYMH (nT); "
                                   "medians for speed (km/s) and density (per cm^3) to suppress single-minute spikes in the "
                                   "disturbed sheath. null = no data. t is the start of each 5-min bin (UT)."),
        "shockArrival": iso(shock),
        "shockNote": f"Interplanetary shock at the bow shock nose (OMNI time base): solar wind speed jumped from about "
                     f"{int(round(pre_v, -1))} to about {int(round(post_v, -1))} km/s within a minute, with a sharp rise in "
                     f"density, field strength and SYM-H (sudden commencement).",
    })
    SUMMARY.append(f"  shock arrival {iso(shock)} (V {pre_v:.0f} -> {post_v:.0f} km/s); max Kp {max(kv)}; max Hp30 {max(hp_v)}")


# --------------------------------------------------------------------------- 6: two storms
# (a) Coronal-hole high-speed stream, 2017-03-26 12 UT + 72 h.
# Evidence (OMNI2 hourly speed, GFZ Kp), found by scanning 2016-2018 and 2025 for gradual rises from
# < 420 to > 600 km/s with no hourly jump > 60 km/s and Kp max 5-6+:
#   speed ~380-420 km/s on 26 Mar; density pile-up (CIR compression, up to ~27 cm^-3) 27 Mar 00-05 UT;
#   speed rises steadily 27 Mar 03 UT -> 21 UT (410 -> 660 km/s; largest hourly change ~36 km/s, no shock),
#   peaks ~700 km/s on 28 Mar 06 UT and stays > 650 km/s through 28 Mar. GFZ Kp peaks at 6+ (6.333) on
#   27 Mar 18-21 UT, Kp 4+ to 6- in most other intervals of 27 Mar. The source was a large coronal hole.
# (b) May 2024 CME storm, 2024-05-10 12 UT + 72 h (shock at ~17:05 UT on 10 May; Kp 9).
def item_two_storms() -> None:
    events = [
        ("coronalHole", dt.datetime(2017, 3, 26, 12),
         "Coronal-hole high-speed stream, 26-29 March 2017. Solar wind speed rose gradually from about 400 km/s "
         "to about 700 km/s over roughly a day (27-28 March) with no shock, as a fast stream from a large coronal "
         "hole overtook slower wind; Kp reached 6+ on 27 March and stayed between about 4 and 6- for roughly a day."),
        ("cme", dt.datetime(2024, 5, 10, 12),
         "CME-driven storm, 10-13 May 2024. A series of coronal mass ejections arrived; the first shock hit at about "
         "17:05 UT on 10 May, when speed jumped from about 450 to over 700 km/s within a minute. Kp reached 9 "
         "(the strongest storm since 2003)."),
    ]
    out = {"source": SRC_GFZ + "; hourly solar wind speed: NASA GSFC SPDF OMNI2 hourly data (King and Papitashvili 2005).",
           "sourceUrls": [GFZ_KP, OMNI_HOURLY.format(y=2017), OMNI_HOURLY.format(y=2024)],
           "retrieved": RETRIEVED, "events": []}
    for key, t0, desc in events:
        kt, kv = kp3(t0, 72)
        sp = omni_hourly_speed(t0, 72)
        out["events"].append({"id": key, "start": iso(t0), "end": iso(t0 + dt.timedelta(hours=72)),
                              "description": desc, "kp": {"t": kt, "values": kv},
                              "speedHourly": {"t": [iso(t0 + dt.timedelta(hours=h)) for h in range(72)], "values": sp}})
        sv = [v for v in sp if v is not None]
        jumps = [abs(b - a) for a, b in zip(sp, sp[1:]) if a is not None and b is not None]
        SUMMARY.append(f"  {key}: {iso(t0)} Kp max {max(kv)}, speed {min(sv)}-{max(sv)} km/s, max hourly jump {max(jumps)} km/s")
    out["note"] = "Kp t = start of each 3-hour interval (UT); speed t = start of each hour (UT); null = no data."
    write_json("two-storms.json", out)


# --------------------------------------------------------------------------- 7: substorm night
# Night chosen by scanning all 2024-2025 OMNI 1-min nights (18-06 UT) for 2-3 isolated AL drops below
# -450 nT, no AL below -1200 nT, SYM-H staying above -40 nT (no storm) and < 2 % missing AL, then
# comparing the best candidates (2025-01-17, 2025-12-17, 2024-04-04, 2025-05-18, 2024-01-01, 2024-07-31).
# 2025-01-17/18: two well-separated substorms with sharp expansions (AL to about -520 nT near 19:54 UT and
# about -710 nT near 23:00 UT), a quiet interval between them (AL above about -150 nT from ~21:00 to 22:30 UT)
# and a quiet second half of the night (AL mostly above -100 nT after 00 UT). SYM-H no lower than about
# -37 nT; GFZ Kp 2- to 4 through the night. Runner-up: 2025-12-17/18 (about -800 and -770 nT, but Kp 5-).
SUBSTORM_START = dt.datetime(2025, 1, 17, 18)


def detect_substorms(t0: dt.datetime, al2: np.ndarray, bz2: np.ndarray) -> list[dict]:
    """Detect substorms in 2-min AL (sample k = t0 + 2k min).
    Trigger: AL falls >= 150 nT within 10 min from a level above -250 nT.
    Peak: AL minimum within 2 h of the trigger.
    Onset: start of the steepest 10-min AL decrease between trigger and peak (the latest sample within
    25 nT of the highest AL in the 16 min up to the end of that steepest decrease).
    Recovery end: first time after the peak when AL is back above max(25 % of the peak, -150 nT).
    Growth start: the southward turning of the 10-min mean IMF Bz (GSM) 20-90 min before onset after which
    Bz stays mostly (> 70 %) southward until onset; null if there is none."""
    a = al2.copy()
    n = len(a)
    tm = lambda k: iso(t0 + dt.timedelta(minutes=2 * k))  # noqa: E731
    bzs = np.convolve(np.nan_to_num(bz2, nan=0.0), np.ones(5) / 5, mode="same")
    ev, i = [], 5
    while i < n - 5:
        if np.isnan(a[i]) or np.isnan(a[i - 5]):
            i += 1
            continue
        pre = np.nanmax(a[max(0, i - 15):i])
        if a[i] - a[i - 5] <= -150 and pre > -250:
            pk = i + int(np.nanargmin(a[i:i + 60]))
            peak = a[pk]
            drops = [a[k] - a[k - 5] if not (np.isnan(a[k]) or np.isnan(a[k - 5])) else 0 for k in range(i, pk + 1)]
            j = i + int(np.argmin(drops))
            w0 = max(0, j - 8)
            seg = a[w0:j + 1]
            # latest sample still within 25 nT of the highest level before the steep decrease
            onset = w0 + int(np.where(seg >= np.nanmax(seg) - 25)[0][-1])
            r = pk
            while r < n - 1 and not (a[r] > max(0.25 * peak, -150)):
                r += 1
            growth = None
            for k in range(onset - 10, max(1, onset - 45), -1):
                if bzs[k] < 0 <= bzs[k - 1] and np.mean(bzs[k:onset] < 0) > 0.7:
                    growth = k
                    break
            if peak <= -350:
                ev.append({"growthStart": tm(growth) if growth is not None else None, "onset": tm(onset),
                           "peak": tm(pk), "peakAL": int(round(peak)),
                           "recoveryEnd": tm(r) if r < n - 1 else None})
            i = r + 5
            continue
        i += 1
    return ev


def item_substorm_night() -> None:
    t0 = SUBSTORM_START
    t1 = t0 + dt.timedelta(hours=12)
    mins, d = omni_1min(t0, t1)
    n = 12 * 30
    series = {k: np.array(bin_series(mins, d[k], 2, n)) for k in ("AL", "AE", "SYMH", "Bz")}
    events = detect_substorms(t0, series["AL"], series["Bz"])
    if not events:
        raise RuntimeError("no substorms detected on the chosen night")
    kt, kv = kp3(t0, 12)
    write_json("substorm-night.json", {
        "source": SRC_OMNI + ". Kp: " + SRC_GFZ + ".",
        "sourceUrls": [OMNI_1MIN.format(y=t0.year, m=t0.month), GFZ_KP],
        "retrieved": RETRIEVED, "date": f"{t0.date().isoformat()} to {t1.date().isoformat()}",
        "start": iso(t0), "end": iso(t1),
        "t": [iso(t0 + dt.timedelta(minutes=2 * i)) for i in range(n)],
        "AL": [clean(v, 0) for v in series["AL"]], "AE": [clean(v, 0) for v in series["AE"]],
        "SYMH": [clean(v, 0) for v in series["SYMH"]], "BzGSM": [clean(v, 1) for v in series["Bz"]],
        "kp": {"t": kt, "values": kv},
        "substorms": events,
        "notes": "2-min means of OMNI 1-min AL, AE, SYM-H (nT) and IMF Bz GSM (nT); t = start of each 2-min bin (UT). "
                 "Phase times are derived automatically (approximate, to a few minutes): onset = start of the steepest "
                 "10-min AL decrease; peak = AL minimum; recoveryEnd = AL back above 25 % of the peak value (or -150 nT); "
                 "growthStart = southward turning of the 10-min mean IMF Bz that persists until onset (null if none).",
    })
    for e in events:
        SUMMARY.append(f"  substorm: growth {e['growthStart']} onset {e['onset']} peak {e['peak']} "
                       f"({e['peakAL']} nT) recovery end {e['recoveryEnd']}")
    SUMMARY.append(f"  night SYM-H min {np.nanmin(series['SYMH']):.0f} nT, Kp max {max(kv) if kv else None}")


# --------------------------------------------------------------------------- images
def font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    names = ["DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"]
    dirs = ["/usr/share/fonts/truetype/dejavu/", "/usr/share/fonts/dejavu/", "/usr/share/fonts/dejavu-sans-fonts/",
            "/usr/share/fonts/TTF/", ""]
    for d in dirs:
        for nme in names:
            try:
                return ImageFont.truetype(d + nme, size)
            except OSError:
                continue
    raise RuntimeError("DejaVu Sans font not found")


def hv_closest(date: str, source_id: int) -> dict:
    return json.loads(fetch(HV + "getClosestImage/", params={"date": date, "sourceId": source_id}, timeout=60))


def hv_screenshot(date: str, layers: str, scale: float, size: int = 1024) -> Image.Image:
    p = {"date": date, "imageScale": scale, "layers": layers, "x0": 0, "y0": 0, "width": size, "height": size,
         "display": "true", "watermark": "false"}
    data = fetch(HV + "takeScreenshot/", params=p, timeout=240)
    try:
        return Image.open(io.BytesIO(data)).convert("RGB")
    except Exception as e:  # noqa: BLE001
        raise RuntimeError(f"helioviewer did not return an image ({data[:200]!r})") from e


def largest_component(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    lab = np.zeros((h, w), dtype=np.int32)
    best, best_n, cur = 0, 0, 0
    for y0 in range(h):
        for x0 in range(w):
            if mask[y0, x0] and not lab[y0, x0]:
                cur += 1
                q = deque([(y0, x0)])
                lab[y0, x0] = cur
                cnt = 0
                while q:
                    y, x = q.popleft()
                    cnt += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                            lab[yy, xx] = cur
                            q.append((yy, xx))
                if cnt > best_n:
                    best, best_n = cur, cnt
    return lab == best


# Coronal hole date: 2023-12-02 ~12:00 UT. Evidence: helioviewer AIA 193 screenshots (2.4"/px) for ten
# candidate dates in 2023-2025; fraction of the central half of the disk darker than 35 % of the disk median
# was 0.21 on 2023-12-02 (0.17 on 12-03, <= 0.13 on all others), with the dark region centred near disk
# centre. This is the very large coronal hole widely reported in early December 2023.
CH_DATE = "2023-12-02T12:00:00Z"
GREEN = (0x6C, 0xFF, 0x2B)


def item_v3_1() -> None:
    meta = hv_closest(CH_DATE, 11)  # sourceId 11 = SDO AIA 193
    obs = meta["date"]  # "YYYY-MM-DD HH:MM:SS"
    scale = 2.4
    img = hv_screenshot(CH_DATE, "[SDO,AIA,AIA,193,1,100]", scale)
    W = img.size[0]
    r_px = float(meta["rsun"]) * float(meta["scale"]) / scale  # solar radius in screenshot pixels
    g = np.asarray(img.convert("L")).astype(float)
    yy, xx = np.mgrid[:W, :W]
    rr = np.hypot(xx - W / 2, yy - W / 2)
    med = np.median(g[rr < 0.9 * r_px])
    # Dark-region mask on a blurred image, inside 0.92 R (avoid the naturally darker limb), at 1/4 resolution
    blur = np.asarray(img.convert("L").filter(ImageFilter.GaussianBlur(6))).astype(float)
    small = 4
    bs = blur[::small, ::small]
    rs = rr[::small, ::small]
    mask = (bs < 0.38 * med) & (rs < 0.92 * r_px)
    comp = largest_component(mask)
    area_frac = comp.sum() * small * small / (math.pi * r_px ** 2)
    # Smooth outline: upsample, blur, threshold
    m_img = Image.fromarray((comp * 255).astype(np.uint8)).resize((W, W), Image.BILINEAR).filter(ImageFilter.GaussianBlur(10))
    OUT = 1200
    m_img = m_img.resize((OUT, OUT), Image.BILINEAR)
    m = np.asarray(m_img) > 110
    inner = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7))) > 0
    edge = m & ~inner
    base = img.resize((OUT, OUT), Image.LANCZOS)
    arr = np.asarray(base).copy()
    arr[edge] = GREEN
    out = Image.fromarray(arr)
    dr = ImageDraw.Draw(out)
    ys, xs = np.nonzero(m)
    f_big, f_small = font(60), font(26, bold=False)
    label = "Coronal hole"
    tb = dr.textbbox((0, 0), label, font=f_big)
    tw, th = tb[2], tb[3]
    # Put the label beside the outline (left if there is room, else right), level with its centre
    if xs.min() - tw - 30 >= 20:
        tx = int(xs.min() - tw - 30)
    else:
        tx = int(min(xs.max() + 30, OUT - tw - 20))
    ty = int(min(max(ys.mean() - th / 2, 20), OUT - th - 80))
    dr.text((tx, ty), label, font=f_big, fill=GREEN, stroke_width=4, stroke_fill=(0, 0, 0))
    credit = f"NASA/SDO AIA 193 Å · {obs[:16].replace('T', ' ')} UT"
    cw = dr.textbbox((0, 0), credit, font=f_small)[2]
    dr.text((OUT - cw - 20, OUT - 44), credit, font=f_small, fill=(0xC9, 0xD0, 0xCB), stroke_width=2, stroke_fill=(0, 0, 0))
    os.makedirs(VIZ_DIR, exist_ok=True)
    path = os.path.join(VIZ_DIR, "v3-1.webp")
    out.save(path, "WEBP", quality=80, method=6)
    SUMMARY.append(f"{path}: {os.path.getsize(path):,} bytes; AIA 193 image {obs} UT; outlined area ~{area_frac * 100:.0f}% of disk")


# Halo CME: 2024-10-09, from the X1.8 flare (peak ~01:56 UT) in AR 13848; the CME reached Earth on
# 10 October and drove a severe (G4) storm. Evidence: helioviewer LASCO C3 frames compared with the
# 00:30 UT pre-event frame: brightening around 0-1/12 of position-angle sectors at 02:06-02:30 UT,
# 11/12 sectors at 03:06 and 04:06 UT (a full ring), 7/12 at 04:30 and 5/12 at 05:06 UT as it fades.
# The first frame (02:30 UT) shows the corona before the ring appears. Note: a saturated bright diagonal
# streak at the upper right is present in all 9 October frames (absent in May 2024 frames, slowly moving);
# it is almost certainly comet C/2023 A3 (Tsuchinshan-ATLAS), which crossed the LASCO C3 field around
# 7-11 October 2024. It is not part of the CME.
CME_FRAMES = ["2024-10-09T02:30:00Z", "2024-10-09T03:06:00Z", "2024-10-09T04:06:00Z", "2024-10-09T05:06:00Z"]


def item_v4_2() -> None:
    tiles, labels = [], []
    for t in CME_FRAMES:
        meta = hv_closest(t, 5)  # sourceId 5 = SOHO LASCO C3
        # 32 arcsec/px over 1024 px shows about +/-17 solar radii around the Sun
        im = hv_screenshot(meta["date"].replace(" ", "T") + "Z", "[SOHO,LASCO,C3,white-light,1,100]", 32)
        tiles.append(im)
        labels.append(meta["date"][11:16] + " UT")
    T, gap, pad_top, lab_h, credit_h = 760, 24, 24, 90, 60
    Wd = 2 * T + 3 * gap
    Ht = pad_top + 2 * (T + lab_h) + gap + credit_h
    sheet = Image.new("RGB", (Wd, Ht), (0, 0, 0))
    dr = ImageDraw.Draw(sheet)
    f_lab, f_small = font(52), font(28, bold=False)
    for k, (im, lab) in enumerate(zip(tiles, labels)):
        x = gap + (k % 2) * (T + gap)
        y = pad_top + (k // 2) * (T + lab_h + gap)
        sheet.paste(im.resize((T, T), Image.LANCZOS), (x, y))
        tw = dr.textbbox((0, 0), lab, font=f_lab)[2]
        dr.text((x + (T - tw) // 2, y + T + 14), lab, font=f_lab, fill=(255, 255, 255))
    credit = "SOHO/LASCO C3 (ESA & NASA) · 9 October 2024"
    cw = dr.textbbox((0, 0), credit, font=f_small)[2]
    dr.text(((Wd - cw) // 2, Ht - credit_h + 10), credit, font=f_small, fill=(0xC9, 0xD0, 0xCB))
    sheet = sheet.resize((1600, int(Ht * 1600 / Wd)), Image.LANCZOS)
    os.makedirs(VIZ_DIR, exist_ok=True)
    path = os.path.join(VIZ_DIR, "v4-2.webp")
    sheet.save(path, "WEBP", quality=80, method=6)
    SUMMARY.append(f"{path}: {os.path.getsize(path):,} bytes; LASCO C3 frames {', '.join(labels)} on 2024-10-09")


# --------------------------------------------------------------------------- main
ITEMS = [
    ("sunspots + solar-cycle-status", item_sunspots, True),
    ("kp-recurrence", item_kp_recurrence, True),
    ("ap-by-month", item_ap_by_month, True),
    ("storm-2024-05", item_storm_2024, True),
    ("two-storms", item_two_storms, True),
    ("substorm-night", item_substorm_night, True),
    ("v3-1.webp (coronal hole)", item_v3_1, True),
    ("v4-2.webp (halo CME)", item_v4_2, True),
]


def main() -> int:
    if not os.path.isdir(os.path.join("content", "learn")):
        print("Run this script from the app/ directory (content/learn not found).", file=sys.stderr)
        return 2
    only = set(sys.argv[1:])
    failed = []
    for name, fn, required in ITEMS:
        if only and not any(o in name for o in only):
            continue
        log(f"== {name}")
        t = time.time()
        try:
            fn()
            log(f"   ok ({time.time() - t:.0f} s)")
        except Exception as e:  # noqa: BLE001
            log(f"   FAILED: {e}")
            traceback.print_exc()
            failed.append((name, required))
    SUMMARY.append("hemispheric power: skipped (no public archive covering 2024-2025; NCEI POES text archive ends 2014, "
                   "SWPC hemi-power text file is a rolling recent window)")
    print()
    print("==== Summary ====")
    for s in SUMMARY:
        print(s)
    if failed:
        print("Failed items: " + ", ".join(n for n, _ in failed))
    return 1 if any(req for _, req in failed) else 0


if __name__ == "__main__":
    sys.exit(main())
