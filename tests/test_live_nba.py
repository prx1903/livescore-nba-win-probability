"""Live data connector (src/live_nba.py) without network: clock parsing, team codes, events, feed checks and probability.
The actions below are written by hand in the live feed's format (field names from the nba_api documentation); they are
not data from NBA.com. Usage: python tests/test_live_nba.py"""
import os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, os.path.join(ROOT, 'src'))
import live_nba as L


def act(n, period, clock, home, away, typ='2pt', sub='', made=None):
    a = {'actionNumber': n, 'period': period, 'clock': clock, 'scoreHome': str(home), 'scoreAway': str(away),
         'actionType': typ, 'subType': sub, 'teamTricode': 'GSW', 'description': ''}
    if made is not None:
        a.update(isFieldGoal=1, shotResult='Made' if made else 'Missed')
    return a


def test_clock_and_elapsed():
    assert L.clock_secs('PT03M59.00S') == 239.0 and L.clock_secs('PT00M04.30S') == 4.3 and L.clock_secs('PT12M00.00S') == 720
    assert L.clock_secs('') is None and L.clock_secs(None) is None and L.clock_secs('3:59') is None
    assert L.elapsed(1, 720) == 0 and L.elapsed(4, 0) == 2880 and L.elapsed(5, 300) == 2880 and L.elapsed(6, 0) == 3480


def test_team_codes_match_the_project_data():
    import csv
    teams = {r['home_abbrev'] for r in csv.DictReader(open(os.path.join(ROOT, 'data', 'processed', 'games.csv'), encoding='utf-8'))
             if r['file_year'] == '2026'}
    nba = ['ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA',
           'MIL', 'MIN', 'NOP', 'NYK', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS']
    assert {L.team(t) for t in nba} == teams


def _game():
    model, mu_m, mu_t, season = L.load_model_and_expectations('BOS', 'LAL')
    return L.LiveGame('BOS', 'LAL', mu_m, mu_t, model)


def test_polls_add_only_new_events_and_bad_ones_are_skipped():
    g = _game()
    p0 = g.probability()
    assert abs(p0 - g.pregame()) < 1e-12 and 0 < p0 < 1
    first = [act(2, 1, 'PT12M00.00S', 0, 0, 'period', 'start'), act(7, 1, 'PT11M40.00S', 2, 0, made=True)]
    assert g.update(first, 100.0) == 2
    assert g.update(first, 110.0) == 0                                   # same poll again: nothing new
    nxt = first + [act(9, 1, 'PT11M50.00S', 2, 2), act(12, 1, None, 2, 2), act(15, 1, 'PT11M20.00S', 2, 3, '1pt')]
    assert g.update(nxt, 120.0) == 1                                     # clock went back / missing clock: skipped
    s = g.state(125.0)
    assert (s['home_score'], s['away_score'], s['accepted'], s['skipped']) == (2, 3, 3, 2)
    assert not s['stale'] and not s['final'] and 0 < s['home_win_prob'] < 1
    assert g.state(125.0 + L.STALE_AFTER_SEC + 1)['stale']


def test_end_of_game():
    g = _game()
    g.update([act(1, 4, 'PT00M01.00S', 100, 98), act(2, 4, 'PT00M00.00S', 100, 98, 'period', 'end')], 0.0)
    s = g.state(1.0)
    assert s['final'] and s['home_win_prob'] == 1.0 and not s['stale']
    g = _game()                                                          # tie after four periods: not over
    g.update([act(1, 4, 'PT00M00.00S', 100, 100, 'period', 'end')], 0.0)
    assert not g.state(1.0)['final']


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import _js
    _js.run_tests(globals())
