# Demo page

`docs/index.html` is one self-contained page (the interface is in English; the two fonts are embedded, so it
looks the same without internet). It is built from `app/demo/src`
by `build_page.py`; edit the sources, not the page. It replays the NBA night of
18 December 2025: 12 real games on one day clock, and four generated test games that are not part of that night.

## Time
- Day clock and game clock run 1:1: at 1x the game clock loses one second per second; a game lasts 48 minutes
  (longer with overtime). Breaks between quarters and stoppages are not modelled.
- Speeds 1x, 5x, 10x, 20x (default), 50x, 60x. The speed of each was measured (8-10 s each); the largest deviation
  was 0.2%. The page draws 60 frames per second.
- Top bar: play/pause (also the space bar), a slider over the day, speed choice. Arrow keys change the game, in the order shown in the list.
- The day runs from 02:00 to 04:23 (143 minutes at 1x, 7 minutes at 20x). The page opens paused at 02:51 with
  6 real games live, 2 finished and 4 not started; three of the four test games are live.
- The game clock also runs between events: period and time left come from the day clock, the score from the last
  event. Events arrive on average 6, at most 30 game seconds apart.

## Views
Three views (top bar): Games, Stats, Model. Explanations sit behind the "i" buttons, not on the screen.
- **Games:** the fixture list of the day, grouped live / upcoming / final / test games, with filters. Each card: status,
  scores, a small win-probability curve and a ring with the favourite's probability (the winner, "W", when the game is
  over). A card opens the game in Stats. Side column: game of the moment (the live real game closest to 50%; before
  the first tip-off the next game), the prediction record of the night (finished real games: how often the pregame
  favourite won, the upsets with the winner's pregame chance, and the Brier score of the in-game probabilities next to
  0.250 for a coin flip) and the standings, East or West (record before the night from `data/processed/games.csv`,
  regular season, NBA Cup final not counted; tonight's real games are added as they end; simplified tiebreakers: win
  percentage, then wins). Test games count in none of them.
- **Stats:** one game; the centre column changes with the phase of the game.
  Pregame: probability ring, final score difference (seven ranges: 11+, 6-10, 1-5 for each team and "Tie -> OT"),
  projected score, overtime probability, line, strength scale and home advantage.
  Live: probability bar, win-probability curve (the dot on the left is the pregame value), court, score by period,
  final score difference, "Why this probability" (the parts of the expected margin as bars), team stats, score margin
  and four cards (lead changes, biggest lead, time in front, longest unanswered run).
  Final: result badge (did the pregame favourite win), the full curve, "Predicted vs actual difference" (the pregame
  forecast of the score difference with the real range outlined; a game that went to overtime was tied after four
  quarters), this game's Brier score (model and pregame probability alone) and the winner's lowest probability.
  A finished game shows its result: the winner has 100% (the model's value at the last event can be 99% in a
  one-point game).
- **Court (Stats):** full court, 94 x 50 ft. Live mode: the ball moves frame by frame with the game clock (pass points,
  arcing shot, rebound, free throw, turnover, travel to half court on a change of possession) and the last 10 shots of
  the current half are marked; the home team attacks the left basket in the first half and the right one from Q3 on
  (the data does not record the real sides; this is a visual choice). Shot chart mode: every shot so far, the away
  team at the left basket and the home team at the right one, with period and team filters and the shooting
  percentage by zone (paint, mid-range, 3PT). Shot and rebound locations, times and teams come from the data; pass
  points and rebound directions are only visual.
- **Team stats (Stats):** field goals and 3-pointers from the located shots, free throws, offensive and defensive
  rebounds, turnovers from the event classes, fouls from the event texts (the team of a foul is the team that
  committed it: after all 265 shooting fouls of the day the free throws go to the other team).
- **Data feed:** every event of every game passes the checks of `src/feed_checks.py` (same rules and warning texts;
  `tests/test_feed_parity.py` compares the JavaScript port with the Python checks on 16,000 random events). The badge on the game screen, the row in
  the list and the data panel show the state: normal, warning (a warning in the last 120 game seconds) or stale (no
  new event for more than 30 s of day clock; at 1x these are real seconds). The feed test in the model view applies to
  the selected game: "missing events" drops about 30% of its events (fixed seed, the last event always arrives),
  "40 s delay" stops its feed for 40 s in the middle of the game. That game's score, probability, curve, court and last
  events then come only from the events that arrived. The real data of this day gives no warning.
- **Home advantage** (Stats, pregame): the model takes the expected margin from the pre-game line
  (expected margin = a + b x line), and the line already contains the home advantage. The panel splits the expected
  margin into a home part (b x H) and a team-strength part; H is the league-wide home edge learned by the team ratings
  (`src/v2/ratings.py`, value before the game). This split is an estimate and the panel says so. The season chart shows
  the mean regulation margin and the mean line of regular-season games; the current season uses only games before
  18 December 2025.
- **Model:** Brier score, log loss, the Brier score of always saying 50% (exactly 0.25), errors by season type (including playoff), calibration curve for both teams (every
  test moment counted once for each team), error by time remaining (test seasons 2022-23 to 2025-26, numbers from
  `results/v2/metrics.json`; the line alone from `results/baseline_report.txt`) and model health: the Brier score of
  every test month and the calibration gap of every test season (`results/v2/model_health.json`, recomputed by
  `src/v2/model_health.py` from the saved parameters on the same snapshots; the script stops if its overall Brier score
  differs from metrics.json). For each finished real game, its own error. The generated game is excluded from every
  accuracy number.

- **Model on the screen:** every probability of the match screen comes from the score-distribution model (`src/v2`),
  so the win probability, the overtime probability, the expected score and the score ranges agree with each other.
  `build_day_data.py` computes it for every event with `src/v2/refmodel.py`; the page has the same calculation in
  JavaScript (`ScoreModel`) and `tests/test_model_parity.py` compares the two. The logistic model
  (`models/model_coefficients.json`, the model of the course report) is shown in the Model view as the comparison.
- **Probability text:** before the end of a game a value that rounds to 100 is written ">99%" (and "<1%");
  only a finished game shows 100%.
- **Final score difference:** probability that the margin at the end of regulation (or of the overtime being
  played) falls in seven ranges, with the overtime probability and the expected final score.
- **Why this probability:** the pieces of the expected final margin (current margin, team strength,
  home advantage, lead shrink) and its typical error.
- **Strength scale and team colours:** the pre-game line on an axis; every game is drawn in the colours of its two
  teams (colour table from the earlier prototype, no logos).
- **Numbers of the Model view** are read from `results/v2/metrics.json`, `results/v2/model_health.json`, `results/baseline_report.txt` and `results/season_type_report.txt` when
  the page is built; none is typed into the sources (`tests/test_demo_page.py` checks this).

## What is real and what is not
- Real: the 12 games, teams, scores, period scores and event texts (from `data/processed`; final scores match
  `games.csv`). Win probabilities are computed for every event with the score-distribution model (`results/v2/sim_params.json`). Shot locations
  come from `data/raw/play_by_play_2026.parquet` (`coordinate_x_raw`, `coordinate_y_raw`), matched to the clean data
  by `game_play_number` (6,092 events, all 2,239 shots with a location).
- Error on this day's 12 real games (Brier): model 0.196, pre-game probability alone 0.197
  (snapshots every 60 s, the end of regulation excluded, as in the test; always measured on the complete events,
  also while a feed test is running). Twelve games are a small
  sample; on the 5,273 test games the values are 0.152 and 0.204.
- Not real: the start times (assigned for the presentation, see above). Hatched boxes are places for content that is
  not built yet.
- Test games are not real games, are labelled "TEST" in the lists and on the game screen, and are never used to
  measure accuracy: `src/simulation/game_simulator.py` generates them from the same pregame expectations that the
  model uses (2025-26 team strengths), so the model would be graded on its own inputs. Their event texts are generic
  and their shot locations are drawn from the training season 2022 shot distribution
  (`results/simulation/shot_locations.json`).
  - They are not part of the night of 18 December and show no clock time of the night: they run on their own clock,
    moved by the same play button and speed, and a test game that has not started shows the minutes until its start.
    Teams with a real game that night can therefore appear in a test game; a team plays in at most one test game.
  - MIN @ CHI, in day_data.json, seed 1.
  - Three more, drawn at random each time the page opens from the pool `app/demo/test_pool.json`; at the opening
    moment two of them are live and one starts later. `build_test_pool.py` made the 20 pool games with seeds and teams
    from the operating system's random source and prints no results, so the games were not chosen; each game's seed is
    stored and it can be generated again.

## Data source
Play-by-play: [sportsdataverse/hoopR-nba-data](https://github.com/sportsdataverse/hoopR-nba-data), CC BY 4.0
(see the main README). The page states the source in the model view.

## Rebuilding
```
python -I app/demo/build_day_data.py     # -> app/demo/day_data.json
python -I app/demo/build_test_pool.py    # -> app/demo/test_pool.json (new random games)
python -I app/demo/build_page.py         # -> docs/index.html
```
Page sources: `src/page.html` (structure), `src/style.css`, `src/js/*.js` (joined in file-name order). `build_page.py`
adds the generated constants: `DAY` (day_data.json), `TESTPOOL` (test_pool.json), `STAND` (standings before the day), `ACC` (accuracy numbers from `results/`) and `MODEL` (`results/v2/sim_params.json`). `embed_day_data.py` is the old command
and now only calls `build_page.py`.
`build_day_data.py` needs the cleaned 2026 play-by-play and the raw 2026 file (not in git). Other locations can be
given with the environment variables `LIVESCORE_REPO` and `LIVESCORE_RAW`.
