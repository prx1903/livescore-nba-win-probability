"""Model health: is the score-distribution model as accurate and as well calibrated in every test season and month?

Recomputes the model's win probability at every test snapshot (seasons 2022-23 to 2025-26, the same snapshots as
results/v2/metrics.json) from the saved parameters (results/v2/sim_params.json) and reports the error over time.
No parameter is fitted here: this is a report on the test seasons, not a model choice.

Usage (from the repository root):  python -I src/v2/model_health.py results/v2
Needs results/v2/snaps.parquet, pregame.parquet, sim_params.json, metrics.json; writes results/v2/model_health.json.
The script stops if its overall Brier score differs from metrics.json (a check that the snapshots and the model are
the same as in the report)."""
import json, os, sys
import numpy as np, pandas as pd
from scipy.stats import norm

work = sys.argv[1] if len(sys.argv) > 1 else os.path.join('results', 'v2')
P = json.load(open(os.path.join(work, 'sim_params.json'), encoding='utf-8'))
MET = json.load(open(os.path.join(work, 'metrics.json'), encoding='utf-8'))
if P['kt'] is not None or P['km'] is not None or set(P['beta']) != {'ms'}:
    raise SystemExit('model_health: sim_params.json has terms this script does not implement')

PG = pd.read_parquet(os.path.join(work, 'pregame.parquet'))
PG = PG[PG.sp.notna()]
S = pd.read_parquet(os.path.join(work, 'snaps.parquet'))
S = S.merge(PG[['game_id', 'file_year', 'game_date', 'mu_m', 'home_win_final']], on='game_id')
T = S[S.file_year >= 2023].copy()                       # test seasons, as in src/v2/model.py

GRID = np.arange(49) * 60.0


def win_prob(k, m, mu_m):
    """Home win probability; the same calculation as src/v2/refmodel.py, for many snapshots at once."""
    SH, Vm, OT, b = np.array(P['share']), np.array(P['Vm']), P['OT'], P['beta']['ms']
    s = np.interp(np.clip(k, 0, 2880), GRID, SH)
    mu = m + mu_m * s + b * m * s
    sd = np.sqrt(np.maximum(np.interp(np.clip(2880 - k, 0, 2880), GRID, Vm), 1e-9))
    x = np.clip((2880 - k) / 60.0, 1e-9, 48.0)
    g = np.clip(np.searchsorted(np.array(P['H_EDGES']), x, side='left') - 1, 0, len(P['h']) - 1)
    hb = np.array(P['h'])[g]
    mu_q = OT['c'] * mu_m * 300 / 2880
    pw_ot, pl_ot = 1 - norm.cdf((OT['h'] - mu_q) / np.sqrt(OT['v'])), norm.cdf((-OT['h'] - mu_q) / np.sqrt(OT['v']))
    q = pw_ot / (pw_ot + pl_ot)                          # home share of an overtime
    p_reg = 1 - norm.cdf((hb - mu) / sd) + (norm.cdf((hb - mu) / sd) - norm.cdf((-hb - mu) / sd)) * q
    tl = 300 - ((k - 2880) % 300)                        # seconds left in the overtime being played
    mu_o = m + OT['c'] * mu_m * tl / 2880
    sd_o = np.sqrt(np.maximum(OT['v'] * tl / 300, 1e-9))
    p_ot = 1 - norm.cdf((OT['h'] - mu_o) / sd_o) + (norm.cdf((OT['h'] - mu_o) / sd_o) - norm.cdf((-OT['h'] - mu_o) / sd_o)) * q
    return np.clip(np.where(k < 2880, p_reg, p_ot), 1e-6, 1 - 1e-6)


T['p'] = win_prob(T.k.values.astype(float), (T.home_score - T.away_score).values.astype(float), T.mu_m.values)
T['y'] = T.home_win_final.astype(float)
T['se'] = (T.p - T.y) ** 2
T['ll'] = -(T.y * np.log(T.p) + (1 - T.y) * np.log(1 - T.p))
overall = float(T.se.mean())
if len(T) != MET['win']['n'] or abs(overall - MET['win']['brier_new']) > 1e-9:
    raise SystemExit(f'model_health: {len(T)} snapshots, Brier {overall:.10f}; metrics.json has '
                     f"{MET['win']['n']}, {MET['win']['brier_new']:.10f}")


def calib(d, bins=10):
    """Both teams: every snapshot counts once for the home team (p) and once for the away team (1 - p)."""
    p, y = np.r_[d.p.values, 1 - d.p.values], np.r_[d.y.values, 1 - d.y.values]
    b = np.minimum((p * bins).astype(int), bins - 1)
    out = []
    for i in range(bins):
        sel = b == i
        if sel.any():
            out.append({'n': int(sel.sum()), 'p': round(float(p[sel].mean()), 4), 'o': round(float(y[sel].mean()), 4)})
    ece = sum(c['n'] * abs(c['p'] - c['o']) for c in out) / sum(c['n'] for c in out)
    return out, round(float(ece), 4)


season = lambda y: f'{y - 1}-{str(y)[2:]}'
seasons = []
for y, d in T.groupby('file_year'):
    cal, ece = calib(d)
    seasons.append({'season': season(int(y)), 'games': int(d.game_id.nunique()), 'n': int(len(d)),
                    'brier': round(float(d.se.mean()), 4), 'll': round(float(d.ll.mean()), 4), 'ece': ece, 'cal': cal})
T['month'] = pd.to_datetime(T.game_date).dt.strftime('%Y-%m')
months = [{'month': mo, 'season': season(int(d.file_year.iloc[0])), 'games': int(d.game_id.nunique()), 'n': int(len(d)),
           'brier': round(float(d.se.mean()), 4)}
          for mo, d in T.groupby('month') if d.game_id.nunique() >= 20]       # months with fewer games are left out
out = {'overall': {'n': int(len(T)), 'brier': round(overall, 4), 'ece': calib(T)[1]}, 'seasons': seasons, 'months': months,
       'note': 'test seasons only; recomputed from sim_params.json; months with fewer than 20 games left out'}
json.dump(out, open(os.path.join(work, 'model_health.json'), 'w', encoding='utf-8'), indent=1)
print('model_health.json |', len(T), 'snapshots | Brier', round(overall, 4), '(= metrics.json) |',
      ', '.join(f"{s['season']} {s['brier']:.4f} ECE {s['ece']:.4f}" for s in seasons), '|', len(months), 'months')
