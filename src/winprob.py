"""The prediction function of the baseline model, defined in one place (same features as in training)."""
import json, math

def load_model(path):
    return json.load(open(path, encoding='utf-8'))

def features(margin, secs_left, is_ot, spread):
    """margin = home - away; secs_left = seconds left in regulation, in overtime seconds left in that overtime;
    spread > 0: home team favoured."""
    secs_left = max(float(secs_left), 0.0)      # an event after the horn can carry a clock slightly below zero
    return {
        'm_over_sqrt_tl': margin / math.sqrt(secs_left + 1.0),
        'is_ot': 1.0 if is_ot else 0.0,
        'spread_x_tl': spread * (secs_left / 2880.0),
        'spread_x_sqrt_tl': spread * math.sqrt(secs_left / 2880.0),
        'm': float(margin),
    }

def predict(model, margin, secs_left, is_ot, spread):
    """Home win probability. The model type is read from the 'kind' field;
    without that field the old coefficient model is assumed (behaviour unchanged)."""
    if spread is None or (isinstance(spread, float) and math.isnan(spread)):
        raise ValueError('spread is missing: use feed_checks.spread_or_default(spread)[0] '
                         '(it returns 0, teams treated as even, and a warning text)')
    k = model.get('kind', 'logistic_coeffs') if isinstance(model, dict) else 'logistic_coeffs'
    if k == 'sklearn':
        return float(model['estimator'].predict_proba(_design(model, margin, secs_left, is_ot, spread))[0, 1])
    if k == 'ensemble':
        ps = [predict(m, margin, secs_left, is_ot, spread) for m in model['_members']]
        return float(sum(ps) / len(ps))
    f = features(margin, secs_left, is_ot, spread)
    z = model['intercept'] + sum(c * f[n] for n, c in zip(model['features'], model['coef']))
    return 1.0 / (1.0 + math.exp(-z))


# ---------------------------------------------------------------------------
# One predict interface. The signatures and behaviour of load_model/features/predict
# above are unchanged; the part below adds new model types.
# The model file type is read from the 'kind' field:
#   'logistic_coeffs'  -> the coefficient dictionary above (default, older files)
#   'sklearn'          -> an sklearn model saved with joblib + a feature recipe
#   'ensemble'         -> the average probability of the member models
# sklearn/joblib are imported only when needed: the old JSON model keeps
# working with the standard library alone.
# ---------------------------------------------------------------------------
import os

def _kind(model):
    if isinstance(model, dict) and 'kind' in model:
        return model['kind']
    return 'logistic_coeffs'

def load(path):
    """Loads a model file by its type: JSON is the coefficient model, .joblib is sklearn."""
    if str(path).endswith('.joblib'):
        import joblib
        m = joblib.load(path)
        m['kind'] = m.get('kind', 'sklearn')
        return m
    m = load_model(path)
    if _kind(m) == 'ensemble':
        base = os.path.dirname(os.path.abspath(path))
        m['_members'] = [load(p if os.path.isabs(p) else os.path.join(base, p)) for p in m['members']]
    return m

def _design(model, margin, secs_left, is_ot, spread):
    f = features(margin, secs_left, is_ot, spread)
    f['m'] = float(margin); f['tl'] = max(float(secs_left), 0.0)
    f['spread'] = float(spread); f['is_ot'] = 1.0 if is_ot else 0.0
    return [[f[c] for c in model['input_features']]]

def predict_state(model, state):
    """state: {'margin','secs_left','is_ot','spread'}. The same call for every model type."""
    return predict(model, state['margin'], state['secs_left'], state['is_ot'], state['spread'])

def predict_many(model, states):
    """List of probabilities for several states. An empty list gives an empty list."""
    return [predict_state(model, s) for s in states]
