"""Pool of generated test games for the demo page: app/demo/test_pool.json.

The page picks three games from this pool at random every time it is opened and shows them as "Test games",
next to the generated game of the day file (day_data.json, seed 1). Test games are never used to measure accuracy:
they are generated from the same pre-game expectations that the model uses.
Seeds and teams are drawn from the operating system's random source, so nobody chooses (or knows) the games;
the seed of every game is stored, so each game can be generated again with src/simulation/simulate_game.py.
This script prints counts only, no results.
Event row and shot row: same format as build_day_data.py ('types' is the pool's own list of event texts).
Usage (from the repository root): python -I app/demo/build_test_pool.py [number of games]   -> app/demo/test_pool.json"""
import json, math, os, random, sys

U = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(U, 'app', 'demo', 'test_pool.json')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 20
SEASON = 2026                                     # 2025-26 team strengths, as for the generated game of the day
DAY_SIM_SEED = 1                                  # seed of the generated game in day_data.json (not reused)

sys.path.insert(0, os.path.join(U, 'src', 'v2'))
sys.path.insert(0, os.path.join(U, 'src', 'simulation'))
import pandas as pd
from refmodel import Ref
import game_simulator as gs

REF = Ref(json.load(open(U + "/results/v2/sim_params.json", encoding="utf-8")))


def kind(t, shooting):
    """Event class for the court animation; same rule as kind() in build_day_data.py (a test checks this)."""
    tl = t.lower()
    if tl.startswith('free throw'):
        return 2
    if shooting:
        return 1
    if 'rebound' in tl:
        return 3 if 'offensive' in tl else (4 if 'defensive' in tl else 0)
    if ('turnover' in tl and 'no turnover' not in tl) or tl == 'traveling':
        return 5
    if tl.startswith('end'):
        return 7
    if ('jump' in tl and 'ball' in tl) or tl.startswith('start of period'):
        return 6
    return 0


def main():
    rng = random.SystemRandom()
    inp = gs.Inputs(U)
    teams = inp.teams(SEASON)
    pre = inp.pregame
    H = round(float(pre[pre.file_year == SEASON].H.iloc[-1]), 3)
    types, tidx, games, seeds = [], {}, [], set()

    def ti(t):
        if t not in tidx:
            tidx[t] = len(types); types.append(t)
        return tidx[t]

    while len(games) < N:
        seed = rng.randrange(2, 2 ** 31)
        if seed in seeds or seed == DAY_SIM_SEED:
            continue
        seeds.add(seed)
        home, away = rng.sample(teams, 2)
        info, ev = gs.simulate_game(inp, SEASON, home, away, seed=seed)
        mu_m, mu_t = float(info['mu_m']), float(info['mu_t'])
        rows = [[int(e.game_seconds_elapsed),
                 round(REF.state(float(e.game_seconds_elapsed), int(e.period_number), int(e.home_score), int(e.away_score), mu_m, mu_t)['pw'], 3),
                 int(e.home_score), int(e.away_score), int(e.period_number), str(e.clock_display_value), ti(str(e.type_text)),
                 -1 if pd.isna(e.team_id) else int(e.team_id == 1), kind(str(e.type_text), bool(e.shooting_play))]
                for e in ev.itertuples()]
        shots = [[k, float(e.shot_x), float(e.shot_y), int(e.team_id == 1), int(bool(e.scoring_play)),
                  (3 if '3-pt' in e.type_text else 2) if e.scoring_play else 0]
                 for k, e in enumerate(ev.itertuples()) if pd.notna(e.shot_x)]
        last = rows[-1]
        # checks (no results are printed)
        assert all(a[0] <= b[0] and a[2] <= b[2] and a[3] <= b[3] for a, b in zip(rows, rows[1:])), seed
        assert (last[2], last[3]) == (info['home_final'], info['away_final']) and last[2] != last[3], seed
        assert all(0 <= r[1] <= 1 and not math.isnan(r[1]) for r in rows), seed
        games.append({'id': int(info['game_id']), 'home': home, 'away': away, 'dur': last[0], 'sp': round(float(info['spread_home']), 1),
                      'pre': round(REF.state(0.0, 1, 0, 0, mu_m, mu_t)['pw'], 3), 'np': int(info['n_periods']),
                      'ot': int(info['has_ot']), 'syn': 1, 'seed': seed, 'H': H, 'mu': round(mu_m, 3), 'mt': round(mu_t, 3),
                      'synNote': f"generated from {SEASON - 1}-{str(SEASON)[2:]} team strengths (seed {seed})",
                      'sh': shots, 'ev': rows})
    json.dump({'season': SEASON, 'types': types, 'games': games}, open(OUT, 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    print('test games', len(games), '| events', sum(len(g['ev']) for g in games), '| file', os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
