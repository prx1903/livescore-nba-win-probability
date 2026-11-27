"""Games view: test-game pool, random pick, standings and the day's prediction record (app/demo, docs/index.html).
Usage: python tests/test_games_view.py"""
import ast, json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _js

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = _js.page_source()
DAY = json.load(open(os.path.join(ROOT, 'app', 'demo', 'day_data.json'), encoding='utf-8'))
POOL = json.load(open(os.path.join(ROOT, 'app', 'demo', 'test_pool.json'), encoding='utf-8'))
STAND = _js.json_const(SRC, 'STAND')
TESTPOOL = _js.json_const(SRC, 'TESTPOOL')


def test_pool_has_twenty_distinct_generated_games():
    g = POOL['games']
    assert len(g) == 20 and all(x['syn'] == 1 for x in g)
    assert len({x['seed'] for x in g}) == 20 and len({x['id'] for x in g}) == 20
    day_ids = {x['id'] for x in DAY['games']}
    assert not day_ids & {x['id'] for x in g}
    teams = set(STAND['conf']['East'] + STAND['conf']['West'])
    assert all(x['home'] in teams and x['away'] in teams and x['home'] != x['away'] for x in g)
    for x in g:
        last = x['ev'][-1]
        assert last[0] == x['dur'] and last[2] != last[3] and x['np'] >= 4 and bool(x['ot']) == (x['np'] > 4)
        assert all(0 <= e[1] <= 1 for e in x['ev'])


def test_page_event_types_of_the_pool_point_to_the_same_texts():
    types = DAY['types'] + TESTPOOL['types']
    for raw, emb in zip(POOL['games'], TESTPOOL['games']):
        assert [types[e[6]] for e in emb['ev']] == [POOL['types'][e[6]] for e in raw['ev']]


def test_pool_uses_the_same_event_classes_as_the_day_file():
    def body(path):
        tree = ast.parse(open(os.path.join(ROOT, 'app', 'demo', path), encoding='utf-8').read())
        f = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'kind')
        f.body = [s for s in f.body if not (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant))]   # docstring
        return ast.dump(f)
    assert body('build_day_data.py') == body('build_test_pool.py')


def test_three_test_games_with_different_teams_at_fixed_times():
    if not _js.node():
        return 'skip: Node is not installed'
    code = _js.js_const(SRC, 'TEST_TIPS') + _js.js_function(SRC, 'pickTests') + _js.js_function(SRC, 'prng') + '''
    const out=[];for(let s=1;s<=300;s++){const r=prng(s);out.push(pickTests(INPUT.pool,INPUT.taken,r).map(g=>[g.id,g.home,g.away,g.tip]))}
    console.log(JSON.stringify(out));'''
    taken = [t for x in DAY['games'] if x.get('syn') for t in (x['home'], x['away'])]
    out = _js.run_node(code, {'pool': POOL['games'], 'taken': taken})
    tips = [int(t) for t in _js.js_const(SRC, 'TEST_TIPS').split('[')[1].split(']')[0].split(',')]
    seen = set()
    for pick in out:
        teams = [t for _, h, a, _ in pick for t in (h, a)]
        assert len(pick) == 3 and len(set(teams)) == 6 and not set(teams) & set(taken)
        assert [p[3] for p in pick] == tips
        seen |= {p[0] for p in pick}
    assert len(seen) >= 15          # different loads show different games


def test_standings_before_the_day():
    rec, conf = STAND['rec'], STAND['conf']
    assert len(conf['East']) == len(conf['West']) == 15 and not set(conf['East']) & set(conf['West'])
    assert sum(r[0] for r in rec.values()) == sum(r[1] for r in rec.values()) == STAND['n']
    # checked against the ESPN standings before 18 Dec 2025 (NBA Cup final not counted)
    assert rec['OKC'][:2] == [24, 2] and rec['DET'][:2] == [21, 5] and rec['NY'][:2] == [18, 7] and rec['SA'][:2] == [18, 7]
    assert rec['OKC'][2] == -1 and rec['DET'][2] == 4 and rec['NY'][2] == 5


def test_standings_and_record_count_only_finished_real_games():
    if not _js.node():
        return 'skip: Node is not installed'
    code = ('let G,ST;' + _js.js_const(SRC, 'STAND') + _js.js_function(SRC, 'dayRecords') + _js.js_function(SRC, 'confRows') + '''
    G=INPUT.G; ST=INPUT.ST; const r=dayRecords();
    console.log(JSON.stringify({r, east:confRows(r,STAND.conf.East).slice(0,3)}));''')
    G = [{'home': 'OKC', 'away': 'LAC'}, {'home': 'DET', 'away': 'NY', 'syn': 1}, {'home': 'SA', 'away': 'WSH'}]
    ST = [{'s': 'final', 'h': 90, 'a': 100}, {'s': 'final', 'h': 100, 'a': 90}, {'s': 'live', 'h': 50, 'a': 40}]
    out = _js.run_node(code, {'G': G, 'ST': ST})
    r = out['r']
    assert r['OKC'] == [24, 3, -2] and r['LAC'][0] == STAND['rec']['LAC'][0] + 1 and r['LAC'][2] == max(STAND['rec']['LAC'][2], 0) + 1
    assert r['DET'] == STAND['rec']['DET'] and r['NY'] == STAND['rec']['NY']          # test game: not counted
    assert r['SA'] == STAND['rec']['SA']                                                 # live: not yet counted
    assert [x['t'] for x in out['east']] == ['DET', 'NY', 'TOR'] and out['east'][1]['gb'] == 2.5


def test_list_groups_test_games_last():
    if not _js.node():
        return 'skip: Node is not installed'
    code = _js.js_function(SRC, 'listOrder') + '''
    console.log(JSON.stringify(INPUT.map(([st,f])=>listOrder(st,f).map(g=>[g.k,g.ix]))));'''
    st = [{'s': 'live'}, {'s': 'live', 'test': 1}, {'s': 'final'}, {'s': 'pre', 'test': 1}]
    out = _js.run_node(code, [[st, 'all'], [st, 'test'], [st, 'live']])
    assert out[0] == [['live', [0]], ['final', [2]], ['test', [1, 3]]]
    assert out[1] == [['test', [1, 3]]] and out[2] == [['live', [0]]]


if __name__ == '__main__':
    _js.run_tests(globals())
