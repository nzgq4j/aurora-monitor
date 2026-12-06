"""Corrected geomagnetic (AACGM-v2) latitude on a global grid, for the Learn visuals (Kp visibility map,
geomagnetic latitude finder). Run from app/: pip install aacgmv2 && python scripts/learn-aacgm.py
Writes content/learn/data/aacgm-grid.json: mlat[i][j] at lat = -88 + 2i, lon = -180 + 4j, 110 km altitude
(aurora height), epoch 2025-07-01. Null where AACGM is undefined (near the geomagnetic equator)."""
import datetime, json, math
import aacgmv2
import numpy as np

when = datetime.datetime(2025, 7, 1)
lats = list(range(-88, 89, 2))
lons = list(range(-180, 181, 4))
grid = []
for la in lats:
    mlat, _mlon, _r = aacgmv2.convert_latlon_arr(np.full(len(lons), la, float), np.array(lons, float), 110.0, when, method_code='G2A')
    grid.append([None if not np.isfinite(v) else round(float(v), 1) for v in mlat])
out = {
    'source': f'AACGM-v2 (aacgmv2 {aacgmv2.__version__}, IGRF), 110 km altitude, epoch {when.date()}',
    'retrieved': '2026-12-06', 'lat0': -88, 'dlat': 2, 'lon0': -180, 'dlon': 4, 'mlat': grid,
}
with open('content/learn/data/aacgm-grid.json', 'w') as f:
    json.dump(out, f, separators=(',', ':'))
for name, la, lo in [('Edinburgh', 55.95, -3.19), ('Tromso', 69.65, 18.96), ('Fairbanks', 64.84, -147.72), ('Hobart', -42.88, 147.33), ('Chicago', 41.88, -87.63)]:
    m = aacgmv2.convert_latlon(la, lo, 110.0, when, method_code='G2A')[0]
    print(f'{name}: {m:.1f}')
