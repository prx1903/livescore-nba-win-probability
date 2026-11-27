"""Builds the demo page: docs/index.html, one self-contained file.

Sources (edit these, never docs/index.html itself):
  app/demo/src/page.html     page structure; the lines /*@style*/, /*@data*/ and /*@script*/ are filled in here
  app/demo/src/style.css     styles
  app/demo/src/fonts/        the two fonts of the page (embedded as data URLs; SIL Open Font License 1.1)
  app/demo/src/js/*.js       page code, joined in file-name order
  app/demo/day_data.json     the games of the day (built by build_day_data.py)
  app/demo/test_pool.json    generated test games; the page shows three of them, drawn at random (build_test_pool.py)
  data/processed/games.csv   results before the day, for the standings
  results/baseline_report.txt, results/season_type_report.txt   accuracy numbers shown in the Model view
  results/v2/metrics.json, results/v2/sim_params.json           accuracy and parameters of the model shown in the page
  results/v2/model_health.json                                   model health by test season and month (src/v2/model_health.py)

Usage (from the repository root): python -I app/demo/build_page.py [output file]   -> docs/index.html
tests/test_demo_page.py checks that docs/index.html is exactly what this script builds."""
import json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SRC = os.path.join(ROOT, 'app', 'demo', 'src')


def read(*parts):
    return open(os.path.join(*parts), encoding='utf-8', newline='').read()


def find(pattern, text, what):
    m = re.search(pattern, text, flags=re.M)
    if not m:
        raise SystemExit(f'build_page: could not read {what}; has the report format changed?')
    return m.groups()


def accuracy():
    """Accuracy numbers of the delivered model on the test seasons, read from the text reports in results/.
    The reports are written by the training scripts with Turkish labels; the patterns below match those labels."""
    rep = read(ROOT, 'results', 'baseline_report.txt')
    test = rep.split('== TEST')[1]
    best, = find(r'Seçilen özellik kümesi \(doğrulama Brier\): (.+)$', rep, 'the selected feature set')
    ll, br = find(r'^' + re.escape(best.strip()) + r'\s+logloss=([\d.]+) brier=([\d.]+)$', test, 'the test scores of the model')
    _, br_spread = find(r'^pregame_only\(spread\)\s+logloss=([\d.]+) brier=([\d.]+)$', test, 'the test scores of the line alone')
    cal = [dict(n=int(n), p=float(p), o=float(o))
           for n, p, o in re.findall(r'n=\s*(\d+) tahmin=([\d.]+) gerçek=([\d.]+)', rep)]
    by_time = {lab: dict(n=int(n), m=float(m), s=float(s))
               for lab, n, m, s in re.findall(r'^\s+(\S+)\s+n=\s*(\d+) model=([\d.]+) spread=([\d.]+)$', rep, re.M)}
    order = ['36-48dk', '24-36dk', '12-24dk', '5-12dk', '<5dk', 'OT']      # first quarter ... last 5 minutes, overtime
    if len(cal) != 10 or set(by_time) != set(order):
        raise SystemExit('build_page: calibration or time table of baseline_report.txt has an unexpected shape')
    st = read(ROOT, 'results', 'season_type_report.txt')
    rows = []
    for lab, key in (('normal sezon', 'regular'), ('playoff', 'playoff'), ('play-in', 'playin')):
        n, snaps, _, b, lo, hi, l = find(rf'^{lab}\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+\[([\d.]+),\s*([\d.]+)\]\s+([\d.]+)\s*$',
                                         st, 'the row "' + lab + '" of season_type_report.txt')
        rows.append(dict(key=key, n=int(n), snaps=int(snaps), brier=float(b), lo=float(lo), hi=float(hi), ll=float(l)))
    diff = [float(x) for x in find(r'Playoff - normal sezon Brier farkı: ([+-][\d.]+)\s+%95 aralık \[([+-][\d.]+), ([+-][\d.]+)\]',
                                   st, 'the playoff difference')]
    # The page shows the score-distribution model: its numbers come from results/v2/metrics.json (same snapshots).
    # The logistic model stays as the comparison ('logit') and in the season-type table.
    met = json.loads(read(ROOT, 'results', 'v2', 'metrics.json'))
    win, buckets = met['win'], met['buckets']
    if ([b['label'] for b in buckets] != ['36-48 dk', '24-36 dk', '12-24 dk', '5-12 dk', 'Son 5 dk', 'Uzatma']
            or [b['n'] for b in buckets] != [by_time[b]['n'] for b in order] or win['n'] != sum(c['n'] for c in cal)):
        raise SystemExit('build_page: results/v2/metrics.json and baseline_report.txt do not describe the same snapshots')
    return {'cal': [dict(n=c['n'], p=round(c['pred'], 3), o=round(c['obs'], 3)) for c in met['calib']],
            'time': [dict(n=b['n'], m=round(b['new'], 4), s=by_time[o]['s']) for b, o in zip(buckets, order)],
            'overall': {'m': round(win['brier_new'], 4), 's': float(br_spread), 'll': round(win['ll_new'], 4), 'n': win['n'],
                        'games': sum(r['n'] for r in rows), 'logit': {'m': float(br), 'll': float(ll)},
                        'diff': [round(x, 4) for x in win['diff_new_delivered']]},
            'season': {'rows': rows, 'diff': diff},
            'health': health()}


def health():
    """Model health on the test seasons (results/v2/model_health.json, written by src/v2/model_health.py)."""
    h = json.loads(read(ROOT, 'results', 'v2', 'model_health.json'))
    return {'overall': {'brier': h['overall']['brier'], 'ece': h['overall']['ece']},
            'seasons': [{k: x[k] for k in ('season', 'games', 'n', 'brier', 'ece')} for x in h['seasons']],
            'months': [{k: x[k] for k in ('month', 'season', 'games', 'brier')} for x in h['months']]}


def models():
    """Parameters of the score-distribution model (MODEL) for the page code."""
    sim = json.loads(read(ROOT, 'results', 'v2', 'sim_params.json'))
    if sim['kt'] is not None or sim['km'] is not None or set(sim['beta']) != {'ms'}:
        raise SystemExit('build_page: sim_params.json has terms that the page code (js/25_models.js) does not implement')
    model = {k: sim[k] for k in ('share', 'Vm', 'Vt', 'Cmt', 'h', 'H_EDGES', 'v_per', 'OT')}
    model['b'] = sim['beta']['ms']
    return model


# Conferences of the 30 teams (league structure, not in the data), abbreviations as in data/processed/games.csv.
CONF = {'East': ['ATL', 'BKN', 'BOS', 'CHA', 'CHI', 'CLE', 'DET', 'IND', 'MIA', 'MIL', 'NY', 'ORL', 'PHI', 'TOR', 'WSH'],
        'West': ['DAL', 'DEN', 'GS', 'HOU', 'LAC', 'LAL', 'MEM', 'MIN', 'NO', 'OKC', 'PHX', 'POR', 'SA', 'SAC', 'UTAH']}
# The NBA Cup final (New York - San Antonio, 16 Dec 2025) is a regular-season game in the data but does not count in the standings.
CUP_FINAL = {401809839: ('2025-12-16', 'NY', 'SA')}


def standings(date):
    """Record of every team before the day: wins, losses and the current streak (+3: three wins, -2: two losses)."""
    import csv
    rows = [r for r in csv.DictReader(open(os.path.join(ROOT, 'data', 'processed', 'games.csv'), encoding='utf-8'))
            if r['file_year'] == '2026' and r['season_type'] == '2' and r['is_valid'] == 'True']
    for gid, (d, home, away) in CUP_FINAL.items():
        r = [r for r in rows if int(r['game_id']) == gid]
        assert len(r) == 1 and (r[0]['game_date'], r[0]['home_abbrev'], r[0]['away_abbrev']) == (d, home, away), 'cup final not found'
    rows = sorted((r for r in rows if r['game_date'] < date and int(r['game_id']) not in CUP_FINAL),
                  key=lambda r: (r['game_date'], int(r['game_id'])))
    teams = CONF['East'] + CONF['West']
    if {t for r in rows for t in (r['home_abbrev'], r['away_abbrev'])} != set(teams):
        raise SystemExit('build_page: the teams of games.csv and the conference table differ')
    rec = {t: [0, 0, 0] for t in teams}
    for r in rows:
        hw = int(r['home_final']) > int(r['away_final'])
        for t, won in ((r['home_abbrev'], hw), (r['away_abbrev'], not hw)):
            x = rec[t]; x[0 if won else 1] += 1
            x[2] = (max(x[2], 0) + 1) if won else (min(x[2], 0) - 1)
    return {'conf': CONF, 'rec': rec, 'n': len(rows)}


def test_pool(day):
    """Generated test games. Event types are numbered as in the day's list (DAY.types); texts that the day does not have
    are numbered after it, in the list 'types' that the page appends to DAY.types."""
    pool = json.load(open(os.path.join(ROOT, 'app', 'demo', 'test_pool.json'), encoding='utf-8'))
    extra, remap = [], []
    for t in pool['types']:
        if t not in day['types'] and t not in extra:
            extra.append(t)
        remap.append(day['types'].index(t) if t in day['types'] else len(day['types']) + extra.index(t))
    for g in pool['games']:
        for e in g['ev']:
            e[6] = remap[e[6]]
    return {'types': extra, 'games': pool['games']}


def data_block():
    """The generated JavaScript constants (one line each)."""
    day = json.load(open(os.path.join(ROOT, 'app', 'demo', 'day_data.json'), encoding='utf-8'))
    dumps = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    model = models()
    pool = test_pool(day)
    return ('const DAY=' + dumps(day) + ';\nconst TESTPOOL=' + dumps(pool) + ';\nconst STAND=' + dumps(standings(day['date']))
            + ';\nconst ACC=' + dumps(accuracy()) + ';\nconst MODEL=' + dumps(model) + ';\n')


FONTS = [('Figtree', w, f'figtree-latin-{w}-normal.woff2') for w in (400, 500, 600, 700)] + \
        [('Big Shoulders Display', w, f'big-shoulders-display-latin-{w}-normal.woff2') for w in (600, 700, 800)]


def font_faces():
    """@font-face rules with the fonts embedded as data URLs, so the page looks the same without internet.
    Files: app/demo/src/fonts (latin subset from the Fontsource packages, SIL Open Font License 1.1, see OFL-*.txt)."""
    import base64
    rules = []
    for family, weight, name in FONTS:
        data = base64.b64encode(open(os.path.join(SRC, 'fonts', name), 'rb').read()).decode('ascii')
        rules.append(f"@font-face{{font-family:'{family}';font-style:normal;font-weight:{weight};font-display:swap;"
                     f"src:url(data:font/woff2;base64,{data}) format('woff2')}}\n")
    return ''.join(rules)


def build():
    js_dir = os.path.join(SRC, 'js')
    script = ''.join(read(js_dir, f) for f in sorted(os.listdir(js_dir)) if f.endswith('.js'))
    page = read(SRC, 'page.html')
    style = font_faces() + read(SRC, 'style.css')
    for marker, content in (('/*@style*/\n', style), ('/*@data*/\n', data_block()), ('/*@script*/\n', script)):
        assert page.count(marker) == 1, 'marker must appear exactly once in page.html: ' + marker.strip()
        page = page.replace(marker, content)
    return page


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'docs', 'index.html')
    html = build()
    open(out, 'w', encoding='utf-8', newline='').write(html)
    print('built', out, '|', len(html.encode('utf-8')), 'bytes')
