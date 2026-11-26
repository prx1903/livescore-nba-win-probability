"""
Live feed simulation: plays a past game event by event, like a live broadcast.
  producer (thread)  -> queue (Queue) -> consumer: checks the event, updates the score/clock state, computes the probability, prints it.

Usage:
  python3 live_replay.py --data <data_folder> --model model_coefficients.json --game <game_id> [--speed 20] [--out live_state.json]
  --speed 0   : no waiting (for tests). --speed 1: game clock at real speed (breaks between quarters are skipped).
  --list      : shows a few game_ids from the test games in the data folder.
After every event the latest state is written to the --out file; an interface can read this file to show the game live.

Generated game (not real; src/simulation/game_simulator.py):
  python3 live_replay.py --model model_coefficients.json --sim --home BOS --away LAL --season 2025 [--sim-seed 7] [--speed 60]
  If --home/--away/--season are not given, they are picked at random. Strengths come from that season's team ratings; the same seed gives the same game.
  --data is not needed; without --repo the repository root is used.

Missing and late data (see feed_checks.py):
  - Broken or missing events are skipped or accepted with a warning; the model uses only the last accepted state.
  - If no new event arrives for --stale-after seconds (real time), "stale": true is written to the state file and a warning is printed.
  - If there is no pregame line, this is reported clearly.
  Producing missing/late data for tests:
  --drop-rate 0.3          : drop 30% of events at random (repeatable with --seed)
  --delay-at 200 --delay-sec 40 : stop the feed for 40 s before event 200
"""
import argparse, json, os, queue, random, threading, time
import pandas as pd
from winprob import load_model, predict
from feed_checks import FeedState, check_event, data_age, is_stale, spread_or_default, STALE_AFTER_SEC

ap = argparse.ArgumentParser()
ap.add_argument('--data'); ap.add_argument('--model')
ap.add_argument('--game', type=int); ap.add_argument('--speed', type=float, default=20.0)
ap.add_argument('--out', default='live_state.json'); ap.add_argument('--list', action='store_true')
ap.add_argument('--stale-after', type=float, default=STALE_AFTER_SEC)
ap.add_argument('--drop-rate', type=float, default=0.0); ap.add_argument('--seed', type=int, default=0)
ap.add_argument('--delay-at', type=int, default=-1); ap.add_argument('--delay-sec', type=float, default=0.0)
ap.add_argument('--sim', action='store_true'); ap.add_argument('--home', default='random')
ap.add_argument('--away', default='random'); ap.add_argument('--season', default='random')
ap.add_argument('--sim-seed', type=int, default=0)
ap.add_argument('--repo', default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
a = ap.parse_args()
if not a.list and not a.model:
    ap.error('--model is required (model file, for example models/model_coefficients.json)')

if a.sim:
    # synthetic game: same event columns as pbp_clean, so the rest of the script is unchanged
    import sys
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'simulation'))
    import game_simulator as gs
    inp = gs.Inputs(a.repo)
    year, home, away = gs.pick_matchup(inp, a.season, a.home, a.away, seed=a.sim_seed)
    info, ev = gs.simulate_game(inp, year, home, away, seed=a.sim_seed)
    a.game = info['game_id']
    g = pd.Series(dict(home_abbrev=home, away_abbrev=away, spread_home=info['spread_home'],
                       game_date=f'generated game ({year - 1}-{str(year)[2:]} strengths, seed {a.sim_seed})',
                       home_final=info['home_final'], away_final=info['away_final'], home_win_final=info['home_win_final']))
else:
    if not a.data:
        ap.error('--data is required (or --sim)')
    games = pd.read_csv(os.path.join(a.data, 'games.csv')).set_index('game_id')
    if a.list:
        print(games[(games.file_year >= 2023) & games.is_valid & games.has_ot].head(10)[['game_date', 'home_abbrev', 'away_abbrev', 'home_final', 'away_final']])
        raise SystemExit
    if a.game is None:
        ap.error('--game is required: the game number (see --list for examples)')
    if a.game not in games.index:
        ap.error(f'--game {a.game}: no game with this number ({os.path.join(a.data, "games.csv")}); see --list for examples')
    g = games.loc[a.game]
    year = int(g.file_year)
    ev = pd.read_parquet(os.path.join(a.data, 'pbp_clean', f'pbp_clean_{year}.parquet'))
    ev = ev[ev.game_id == a.game].sort_values('game_play_number').reset_index(drop=True)
model = load_model(a.model)
spread, spread_warning = spread_or_default(g.spread_home)
q = queue.Queue(maxsize=50); DONE = object()


def producer():
    rng = random.Random(a.seed)
    prev_t = 0.0
    for i, r in enumerate(ev.itertuples()):
        if a.speed > 0:
            time.sleep(max(r.game_seconds_elapsed - prev_t, 0) / a.speed)
        prev_t = max(prev_t, r.game_seconds_elapsed)
        if i == a.delay_at:
            time.sleep(a.delay_sec)  # test: delay
        if a.drop_rate > 0 and i < len(ev) - 1 and rng.random() < a.drop_rate:
            continue  # test: missing event (the last event is never dropped)
        q.put(r)
    q.put(DONE)


threading.Thread(target=producer, daemon=True).start()
print(f"{g.away_abbrev} @ {g.home_abbrev}  {g.game_date}  spread(home)={spread:+.1f}  speed={a.speed}x")
print('Note: the values shown are probabilities, not certain results.')
if spread_warning:
    print('WARNING:', spread_warning)
if a.sim:
    print('This game was generated, it is not a real game; the event texts are generic.')

fs = FeedState()
history, recent_warnings = [], []
last_wall = time.monotonic()
stale_reported = False
state = None


def write_state(stale, age):
    json.dump({'game_id': a.game, 'home': g.home_abbrev, 'away': g.away_abbrev, 'synthetic': a.sim, 'latest': state,
               'n_events': len(history), 'n_rejected': fs.n_rejected, 'n_warnings': fs.n_warnings,
               'data_age_sec': round(age, 1), 'stale': stale, 'spread_missing': spread_warning is not None,
               'warnings_recent': recent_warnings[-5:]},
              open(a.out, 'w', encoding='utf-8'), ensure_ascii=False)


while True:
    try:
        r = q.get(timeout=1.0)
    except queue.Empty:
        age = data_age(last_wall, time.monotonic())
        if is_stale(age, a.stale_after):
            if not stale_reported:
                msg = f'No new data for {age:.0f} s: the probability shown may be out of date.'
                print('WARNING:', msg); recent_warnings.append(msg); stale_reported = True
            if state is not None:
                write_state(True, age)
        continue
    if r is DONE:
        break
    last_wall = time.monotonic()
    if stale_reported:
        print('Data feed resumed.'); stale_reported = False
    ok, warns = check_event(fs, r.home_score, r.away_score, r.period_number, r.game_seconds_elapsed,
                            r.start_game_seconds_remaining, seq=r.game_play_number)
    for w in warns:
        print('WARNING:', w); recent_warnings.append(w)
    if not ok:
        continue
    p = predict(model, fs.home - fs.away, fs.secs_left, fs.period > 4, spread)
    state = {'period': fs.period, 'clock': r.clock_display_value, 'home': fs.home, 'away': fs.away,
             'p_home_win': round(p, 4), 'event': r.type_text}
    history.append(state)
    write_state(False, 0.0)
    print(f"P{state['period']} {state['clock']:>5}  {g.away_abbrev} {state['away']:3d} - {state['home']:3d} {g.home_abbrev}  "
          f"P({g.home_abbrev} wins)={p:5.1%}  {state['event']}")
result = f"{'generated result' if a.sim else 'actual'}: {'home team won' if g.home_win_final else 'away team won'}"
if history:
    # the last probability is the model's value at the last event, not the result
    print(f"Done. Final score {g.away_abbrev} {g.away_final} - {g.home_final} {g.home_abbrev}; the model's last probability "
          f"P({g.home_abbrev} wins)={history[-1]['p_home_win']:.1%}; {result}")
else:
    print(f"Done. No accepted events: the probability could not be computed. Recorded score {g.away_abbrev} {g.away_final} - "
          f"{g.home_final} {g.home_abbrev}; {result}")
print(f"Accepted events: {fs.n_accepted}, skipped: {fs.n_rejected}, warnings: {fs.n_warnings}")
