"""
Live data connector for NBA games (code layer; the demo page does not use it).

Reads the live play-by-play of a game from NBA.com through the nba_api package (live endpoints on cdn.nba.com, no
API key), passes every new event through the same feed checks as the replay (feed_checks.py) and computes the home
team's win probability with the score-distribution model of the demo page (src/v2/refmodel.py).

Usage (from the repository root; needs internet and `pip install nba_api`):
  python src/live_nba.py --list                          today's games with their game ids
  python src/live_nba.py --game 0022600123 [--interval 15] [--out live_nba_state.json]
After every poll the latest state is printed and written to --out (same idea as live_replay.py).

Limits (stated in the output as well):
  - Pregame strengths are the team ratings after each team's last game of the latest season in results/v2
    (2025-26); games of a later season use those end-of-season strengths.
  - Polling: one request every --interval seconds (at least 5). NBA.com gives no rate limit for the live feed;
    the package's documentation advises pausing between requests.
  - The live feed numbers its events with gaps (actionNumber is "sequential but not consecutive"), so the sequence
    check of feed_checks is not used; repeats are dropped by actionNumber, and the clock and score checks apply.
"""
import argparse, json, math, os, re, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'src'))
sys.path.insert(0, os.path.join(ROOT, 'src', 'v2'))
sys.path.insert(0, os.path.join(ROOT, 'src', 'simulation'))
from feed_checks import FeedState, check_event, is_stale, STALE_AFTER_SEC

# NBA.com team codes that differ from the abbreviations of the project data (data/processed/games.csv)
TRICODE = {'GSW': 'GS', 'NYK': 'NY', 'SAS': 'SA', 'NOP': 'NO', 'UTA': 'UTAH', 'WAS': 'WSH'}
MIN_INTERVAL = 5.0
_CLOCK = re.compile(r'^PT(?:(\d+)M)?(?:([\d.]+)S)?$')


def team(code):
    """Project abbreviation for an NBA.com team code."""
    return TRICODE.get(code, code)


def clock_secs(clock):
    """Seconds left in the period from the live feed's clock ('PT03M59.00S'); None if it cannot be read."""
    m = _CLOCK.match(str(clock or ''))
    if not m or (m.group(1) is None and m.group(2) is None):
        return None
    return int(m.group(1) or 0) * 60 + float(m.group(2) or 0)


def elapsed(period, secs_left):
    """Game time elapsed (s): regulation 0-2880, each overtime 300 s more (as in the project data)."""
    if period <= 4:
        return (period - 1) * 720 + (720 - secs_left)
    return 2880 + (period - 5) * 300 + (300 - secs_left)


def _int(x):
    try:
        return int(str(x).strip())
    except (TypeError, ValueError):
        return None


def to_event(a):
    """One live-feed action -> event in the project's terms (fields that cannot be read become None; the feed checks
    then skip the event)."""
    period = _int(a.get('period'))
    left = clock_secs(a.get('clock'))
    return {'n': _int(a.get('actionNumber')), 'period': period, 'secs_left': left,
            'elapsed': None if period is None or left is None else elapsed(period, left),
            'home': _int(a.get('scoreHome')), 'away': _int(a.get('scoreAway')),
            'type': str(a.get('actionType') or ''), 'team': team(a.get('teamTricode')) if a.get('teamTricode') else None,
            'shot': bool(a.get('isFieldGoal')), 'made': a.get('shotResult') == 'Made', 'text': a.get('description') or ''}


class LiveGame:
    """State of one game fed by repeated polls of its play-by-play."""

    def __init__(self, home, away, mu_m, mu_t, model):
        self.home, self.away, self.mu_m, self.mu_t, self.model = home, away, mu_m, mu_t, model
        self.feed, self.seen, self.warnings = FeedState(), set(), []
        self.last_new_wall = None
        self.final = False

    def pregame(self):
        return self.model.state(0.0, 1, 0, 0, self.mu_m, self.mu_t)['pw']

    def update(self, actions, now_wall):
        """Processes the actions not seen before (in feed order). Returns the number of accepted new events."""
        new = 0
        for a in actions:
            e = to_event(a)
            if e['n'] is not None and e['n'] in self.seen:
                continue                                         # already processed in an earlier poll
            if e['n'] is not None:
                self.seen.add(e['n'])
            ok, w = check_event(self.feed, e['home'], e['away'], e['period'], e['elapsed'], e['secs_left'])
            self.warnings += w
            if ok:
                new += 1
                # end of game: the feed's 'game end' action, or the end of the 4th period or an overtime with no tie
                sub = str(a.get('subType') or '')
                if (e['type'] == 'game' and sub == 'end') or (e['type'] == 'period' and sub == 'end' and e['period'] >= 4
                                                              and self.feed.home != self.feed.away):
                    self.final = True
        if new:
            self.last_new_wall = now_wall
        return new

    def probability(self):
        f = self.feed
        if not f.n_accepted:
            return self.pregame()
        if self.final:
            return 1.0 if f.home > f.away else 0.0
        return self.model.state(f.elapsed, f.period, f.home, f.away, self.mu_m, self.mu_t)['pw']

    def state(self, now_wall, stale_after=STALE_AFTER_SEC):
        f = self.feed
        age = None if self.last_new_wall is None else now_wall - self.last_new_wall
        return {'home': self.home, 'away': self.away, 'home_score': f.home, 'away_score': f.away, 'period': f.period,
                'secs_left': f.secs_left, 'home_win_prob': round(self.probability(), 4), 'pregame': round(self.pregame(), 4),
                'final': self.final, 'accepted': f.n_accepted, 'skipped': f.n_rejected, 'warnings': self.warnings[-5:],
                'stale': bool(age is not None and not self.final and is_stale(age, stale_after))}


def load_model_and_expectations(home, away, season=None):
    """Score-distribution model and the pregame expectations of the matchup (latest season with ratings)."""
    from refmodel import Ref
    import game_simulator as gs
    model = Ref(json.load(open(os.path.join(ROOT, 'results', 'v2', 'sim_params.json'), encoding='utf-8')))
    inp = gs.Inputs(ROOT)
    season = season or max(int(y) for y in inp.pregame.file_year.unique())
    for t in (home, away):
        if t not in inp.teams(season):
            raise SystemExit(f'no ratings for team {t} in file year {season}')
    exp = inp.expectations(season, home, away)
    return model, exp['mu_m'], exp['mu_t'], season


# ---------------------------------------------------------------- network (nba_api); not used by the tests
def todays_games(timeout=15):
    from nba_api.live.nba.endpoints import scoreboard
    games = scoreboard.ScoreBoard(timeout=timeout).games.get_dict()
    return [{'id': g['gameId'], 'away': team(g['awayTeam']['teamTricode']), 'home': team(g['homeTeam']['teamTricode']),
             'status': g.get('gameStatusText', '')} for g in games]


def game_actions(game_id, timeout=15):
    from nba_api.live.nba.endpoints import playbyplay
    return playbyplay.PlayByPlay(game_id, timeout=timeout).get_dict()['game']['actions']


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--list', action='store_true'); ap.add_argument('--game')
    ap.add_argument('--interval', type=float, default=15.0); ap.add_argument('--out', default='live_nba_state.json')
    ap.add_argument('--season', type=int, help='file year of the team ratings (default: latest)')
    a = ap.parse_args()
    if a.list:
        for g in todays_games():
            print(f"{g['id']}  {g['away']:>4} @ {g['home']:<4}  {g['status']}")
        return
    if not a.game:
        ap.error('--game or --list is required')
    match = [g for g in todays_games() if g['id'] == a.game]
    if not match:
        raise SystemExit(f'game {a.game} is not on today\'s scoreboard (see --list)')
    g = match[0]
    model, mu_m, mu_t, season = load_model_and_expectations(g['home'], g['away'], a.season)
    print(f"{g['away']} @ {g['home']} | pregame strengths: end of {season - 1}-{str(season)[2:]} | "
          f"expected margin {mu_m:+.1f} (home)")
    live = LiveGame(g['home'], g['away'], mu_m, mu_t, model)
    interval = max(MIN_INTERVAL, a.interval)
    while True:
        try:
            live.update(game_actions(a.game), time.time())
        except Exception as e:                                   # network or feed error: keep the last state
            print('WARNING: feed not reachable:', type(e).__name__, e)
        s = live.state(time.time())
        mins, secs = divmod(int(math.ceil(s['secs_left'])), 60)
        per = f"Q{s['period']}" if s['period'] <= 4 else f"OT{s['period'] - 4}"
        print(f"{per} {mins}:{secs:02d}  {s['away']} {s['away_score']} - {s['home_score']} {s['home']}  "
              f"home win {s['home_win_prob']:.1%}" + ('  STALE' if s['stale'] else '') + ('  FINAL' if s['final'] else ''))
        for w in s['warnings'][-1:]:
            print('  ', w)
        json.dump(s, open(a.out, 'w', encoding='utf-8'), indent=1)
        if s['final']:
            break
        time.sleep(interval)


if __name__ == '__main__':
    main()
