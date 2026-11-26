"""
Live data feed checks: catch missing, broken or late data.

The model computes the probability only from the last accepted state (score, period, time left).
If an event is rejected or suspicious, the reason comes back as a plain warning text;
the interface shows this text to the user.

Rules:
  - If one of the score, period or clock fields is empty, the event is skipped.
  - If an event sequence number (seq) is given: a number lower than or equal to the previous one marks the event as a
    repeat / out of order and it is skipped; if there is a gap, the event is accepted and the number of missing events is reported.
  - If the game clock goes back, the event is skipped (out of order or broken event).
  - If the score goes down, the previous score is kept and a warning is given (same as the "running maximum" rule of the data pipeline).
    Note: a real referee correction can also lower the score; in that case the warning is shown to the user.
  - If the period jumps by more than one, or more than MAX_GAP_GAME_SEC of game time passes between two events,
    the event is accepted with an "events may be missing" warning.
  - If no new event arrives for more than STALE_AFTER_SEC seconds of real time, the data is marked "stale".
  - If there is no pregame line (spread), 0 (even game) is used and this is reported clearly.
"""
import math
from dataclasses import dataclass
from typing import Optional

MAX_GAP_GAME_SEC = 120.0
STALE_AFTER_SEC = 30.0


@dataclass
class FeedState:
    home: int = 0
    away: int = 0
    period: int = 1
    elapsed: float = 0.0          # game time elapsed (s): regulation 0-2880, each overtime +300
    secs_left: float = 2880.0     # seconds left in regulation; in overtime, seconds left in that overtime
    n_accepted: int = 0
    n_rejected: int = 0
    n_warnings: int = 0
    last_seq: Optional[int] = None   # None until the first numbered event (a feed may start counting at 0)


def _missing(x):
    return x is None or (isinstance(x, float) and math.isnan(x))


def check_event(state, home, away, period, elapsed, secs_left, seq=None):
    """Checks a new event. Returns (accepted, warnings). If accepted, state is updated."""
    if any(_missing(v) for v in (home, away, period, elapsed, secs_left)):
        state.n_rejected += 1
        return False, ['Event has a missing field; skipped.']
    home, away, period = int(home), int(away), int(period)
    elapsed, secs_left = float(elapsed), float(secs_left)
    warnings = []
    if seq is not None and not _missing(seq):
        seq = int(seq)
        if state.last_seq is not None and seq <= state.last_seq:
            state.n_rejected += 1
            return False, [f'Event repeated or out of order (sequence {state.last_seq} -> {seq}); skipped.']
        if state.last_seq is not None and seq > state.last_seq + 1:
            warnings.append(f'{seq - state.last_seq - 1} event(s) missing (sequence {state.last_seq} -> {seq}); score and clock taken from the latest event.')
    if state.n_accepted and elapsed < state.elapsed - 0.5:
        state.n_rejected += 1
        return False, [f'Game clock went back ({state.elapsed:.0f} -> {elapsed:.0f} s); event skipped.']
    if home < state.home or away < state.away:
        warnings.append(f'Score went down ({state.away}-{state.home} -> {away}-{home}); previous score kept.')
        home, away = max(home, state.home), max(away, state.away)
    if period > state.period + 1:
        warnings.append(f'Period jumped {state.period} -> {period}; events may be missing in between.')
    if state.n_accepted and elapsed - state.elapsed > MAX_GAP_GAME_SEC:
        warnings.append(f'No events for {elapsed - state.elapsed:.0f} s of game time; data may be incomplete.')
    state.home, state.away, state.period = home, away, period
    state.elapsed, state.secs_left = elapsed, secs_left
    state.n_accepted += 1
    if seq is not None and not _missing(seq):
        state.last_seq = seq
    state.n_warnings += len(warnings)
    return True, warnings


def data_age(last_event_wall, now_wall):
    """Real time (s) since the last event."""
    return max(0.0, now_wall - last_event_wall)


def is_stale(age_sec, stale_after=STALE_AFTER_SEC):
    return age_sec > stale_after


def spread_or_default(spread):
    """Returns (line to use, warning or None)."""
    if _missing(spread):
        return 0.0, 'No pregame line (strength gap): the two teams are treated as even; the probability comes from the score only.'
    return float(spread), None
