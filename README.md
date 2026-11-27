# NBA live win probability

[![tests](https://github.com/prx1903/livescore-nba-win-probability/actions/workflows/tests.yml/badge.svg)](https://github.com/prx1903/livescore-nba-win-probability/actions/workflows/tests.yml)
[![docker](https://github.com/prx1903/livescore-nba-win-probability/actions/workflows/docker.yml/badge.svg)](https://github.com/prx1903/livescore-nba-win-probability/actions/workflows/docker.yml)

A research project that estimates, at every moment of an NBA game, which team will win: the win probability of each
of the two teams (they add up to 1). It also gives the probability of overtime, the expected final score and the
outcome of each period, and it can replay games event by event as if they were live. Internally the models compute
the home team's probability p; the away team's is 1 − p.

**Demo:** `docs/index.html` (one file; open it in a browser), or as an app in Streamlit or Docker (see *How to run
the app* below). It replays one NBA night (12 real games of 18 December 2025, plus four
generated test games): a fixture list of the day with live standings and the night's prediction record, a page per game with pregame, live and final probability views, a full
court with the ball and the shots, team stats, and a model view with accuracy and model-health charts.
Every probability on the demo screen comes from the score-distribution model (`src/v2`, see `app/demo/NOTES.md`).
The interface is in English; the comments of the training and data scripts and the text reports in `results/` are
in Turkish.

## Results (test seasons 2022-23 to 2025-26, 5,273 games)

| Model | Brier score | Log loss |
|---|---|---|
| Pre-game line (spread) only | 0.2045 | 0.5943 |
| **Logistic model** (model of the course report): score margin, time left, pre-game line | **0.1519** | **0.4557** |
| Score-distribution model (`src/v2`, shown in the demo) | 0.1521 | 0.4561 |

- Difference logistic − spread only: −0.0530, 95% game-clustered bootstrap interval [−0.0564, −0.0496].
  The table averages over all snapshots; the difference is averaged within each game first (every game counts
  once), so it is not exactly 0.1519 − 0.2045.
- The score-distribution model is as accurate as the logistic model for the win probability (difference not
  distinguishable from zero) and also gives overtime, final-score and period-outcome probabilities. The demo uses it
  for every number on the screen, so that the win probability, overtime probability and score ranges agree with each
  other; the logistic model stays as the comparison in the demo's model view.
- A model search (gradient boosting, splines, calibration wrappers, ensembles, rolling windows) found no candidate
  that beats the logistic model under a rule written before the test (`results/experiments/README.md`).
- The feature set was chosen on the validation season 2021-22 (training 2012-13 to 2020-21); the final model was
  trained on 2012-13 to 2021-22.

Details: `results/baseline_report.txt`, `results/season_type_report.txt`, `results/v2/model_report.txt`,
`results/v2/model_health.json` (test seasons month by month).

## Repository structure

```
src/
  download_raw.py           download the raw play-by-play files and check them against data/raw/MANIFEST.csv
  build_dataset.py          clean the raw data -> data/processed (games.csv, pbp_clean/, cleaning_report.txt)
  train_baseline.py         logistic model -> models/model_coefficients.json, results/baseline_report.txt
  winprob.py                prediction function shared by training, replay and demo
  live_replay.py            live-feed replay: producer thread -> queue -> model -> output
  feed_checks.py            checks for missing, broken, repeated and late events
  live_nba.py               live data connector: NBA.com live play-by-play (nba_api) -> feed checks -> model (not used by the demo page)
  eval_by_season_type.py    accuracy for regular season, playoff and play-in
  audit_seasons.py          season-by-season audit of the raw files
  v2/                       score-distribution model (team ratings, snapshots, model, Python reference)
  experiments/              model search (forward validation, one-time test)
  simulation/               game simulator: synthetic games from team strengths (see its README)
  exploration/              one-off scripts used while exploring the data
app/demo/                   sources (src/), scripts and data that build the demo page (see NOTES.md)
app/streamlit/app.py        the Streamlit app (shows the built page); Dockerfile and requirements-app.txt package it
docs/index.html             the demo page (one self-contained file), built by app/demo/build_page.py
data/                       data notes, MANIFEST.csv, games.csv, cleaning report (large files are not in git)
models/                     model files
results/                    reports and outputs of every step
tests/                      tests (run each file with python)
```

## Setup

Tested with Python 3.13 (all steps) and 3.10 (cleaning step); other versions were not tried.

```
pip install -r requirements.txt
```

## How to run the app

**Without installing anything.** The whole app is one file, `docs/index.html` (data, model numbers and fonts are
inside it). Open [docs/index.html](docs/index.html) on GitHub, click *Download raw file* and open the downloaded file
in a browser. It works offline.

**With Docker (ready image).** Every push to `main` publishes the tested image to the GitHub Container Registry:

```
docker run --rm -p 8501:8501 ghcr.io/prx1903/livescore-nba-win-probability:latest
```
Then open http://localhost:8501. The image is built for x86-64 (amd64) computers.

**With Docker (build it yourself)**, from a copy of this repository:

```
docker build -t nba-livescore .
docker run --rm -p 8501:8501 nba-livescore
```

**With Python:** `pip install streamlit` and `streamlit run app/streamlit/app.py`.

The app runs on the computer of whoever starts it; it is not hosted anywhere. On every push GitHub builds the image,
starts it, checks that the app answers and then publishes it (`.github/workflows/docker.yml`).

## Live data connector

`src/live_nba.py` reads a game that is being played now from NBA.com's live feed (the `nba_api` package, live
endpoints, no API key), passes every new event through the feed checks and prints the home team's win probability
from the score-distribution model; the latest state is also written to a JSON file. It is a separate layer: the demo
page does not use it.

```
pip install nba_api
python src/live_nba.py --list                      # today's games and their ids
python src/live_nba.py --game <game id> --interval 15
```
Pregame strengths are the latest team ratings in `results/v2` (end of 2025-26). The tests (`tests/test_live_nba.py`)
run without network on hand-written events in the feed's format; the connector was not run against the live feed
from the development environment (no access to NBA.com there).

## Rebuilding everything

Run from the repository root (on Windows use `python`).

```
# 1. Raw data (about 340 MB for 2013-2026; skipped if already in data/raw)
python src/download_raw.py --out data/raw --from 2013 --to 2026

# 2. Cleaning -> data/processed
python -I src/build_dataset.py data/raw data/processed 2013 2026

# 3. Logistic model -> models/ and results/
python src/train_baseline.py data/processed models results

# 4. Replay of one game in the terminal (list example ids with --list)
python src/live_replay.py --data data/processed --model models/model_coefficients.json --game 401585662 --speed 60
# replay with 30% of events dropped and a 40 s pause before event 150
python src/live_replay.py --data data/processed --model models/model_coefficients.json --game 401585662 --speed 0 --drop-rate 0.3 --delay-at 150 --delay-sec 40

# 5. Accuracy by season type
python src/eval_by_season_type.py data/processed models/model_coefficients.json results

# 6. Score-distribution model -> results/v2
python -I src/v2/prep.py data/processed results/v2
python -I src/v2/ratings.py data/processed results/v2
python -I src/v2/model.py results/v2 models/model_coefficients.json
python -I src/v2/model_health.py results/v2          # error and calibration by test season and month -> model_health.json

# 7. Model search (needs lightgbm; about 8 minutes)
python -I src/experiments/snapshots.py data/processed results/v2/pregame.parquet results/experiments/snapshots.parquet
python -I src/experiments/run_validation.py src/experiments/config.json
python -I src/experiments/run_test.py src/experiments/config.json

# 8. Game simulator (see src/simulation/README.md)
python -I src/simulation/estimate_rates.py data/processed results/simulation/rates.json
python -I src/simulation/calibrate.py .
python -I src/simulation/validate.py .

# 9. Demo page (see app/demo/NOTES.md)
python -I app/demo/build_day_data.py     # games of the day -> app/demo/day_data.json (needs the 2026 data files)
python -I app/demo/build_test_pool.py    # 20 generated test games, random seeds and teams -> app/demo/test_pool.json
python -I app/demo/build_page.py         # app/demo/src + data and result files -> docs/index.html

# Tests
python tests/test_feed_checks.py
python tests/test_models.py
python tests/test_simulator.py
python tests/test_live_replay.py
python tests/test_feed_parity.py        # page (JavaScript) feed checks = feed_checks.py; needs Node
python tests/test_model_parity.py       # page (JavaScript) model = v2/refmodel.py; needs Node
python tests/test_streamlit_app.py      # the Streamlit app starts; needs streamlit
python tests/test_demo_page.py          # numbers on the page = results/; page functions in Node
python tests/test_docs_consistency.py   # numbers in the documentation = data and result files
python tests/test_docker_files.py       # the Docker image gets the files the app reads
python tests/test_live_nba.py           # live connector without network: clock, team codes, feed checks, end of game
python tests/test_games_view.py         # test-game pool, standings and prediction record; page functions in Node
```
The tests also run on GitHub for every push (`.github/workflows/tests.yml`); the Docker image is built and started
there too (`.github/workflows/docker.yml`).

Do not use `python -I` for `live_replay.py`: it imports the local `winprob.py`.

## Data and attribution

Play-by-play data: [sportsdataverse/hoopR-nba-data](https://github.com/sportsdataverse/hoopR-nba-data),
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The upstream repository states that its
play-by-play comes from ESPN. This project cleaned the data (score, clock and validity corrections listed in
`data/README.md`) and derived the files in `data/processed`, `results` and the demo from it.
The raw and cleaned play-by-play files are not in git because of their size; `src/download_raw.py` and
`src/build_dataset.py` rebuild them.

## Known limitations

- The demo replays past games; the live connector (`src/live_nba.py`) is a separate command-line layer and was tested
  only offline. Missing and late data were tested by dropping and delaying events in the replay.
- The score correction (running maximum within a game) was not checked against a second source.
- Whether the pre-game line is the opening or closing line is not documented upstream. The 2002-2012 files carry a
  constant placeholder line, so the analysis starts with 2012-13.
- Play-in games are identified by their date range, not by documentation.
- Seasons drift (lower home-win rate after 2020, higher totals); the models have no season effect.
- The test seasons were evaluated more than once during development, so the test results are not from a strictly
  single-use hold-out.
- The model has no player, possession, foul or injury information.
- Synthetic games from `src/simulation` are for demonstrations and system tests only; they are generated from the
  same pre-game expectations the models use and are never used to measure accuracy.

## License

No license has been chosen for the code; all rights are reserved by the author. The data has its own license
(see above).
