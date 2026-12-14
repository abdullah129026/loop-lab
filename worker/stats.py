"""Wilson intervals and the promotion rule from PLAN 0.3.

A revision is kept only if its paired gain on val beats
max(measured noise spread, one task) and its time and cost sit inside
the baseline bands (10% tolerance or the measured spread, whichever is
wider). Cost is tokens: the provider is free tier, so dollars are 0 and
tokens are the honest cost unit.
"""

import math


def wilson(passes, n, z=1.96):
    """Wilson score interval for a pass rate. Returns (low, high)."""
    if n <= 0:
        return (0.0, 0.0)
    p = passes / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    margin = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return (max(0.0, centre - margin), min(1.0, centre + margin))


def spread(values):
    if not values:
        return 0.0
    return max(values) - min(values)


def mean(values):
    return sum(values) / len(values) if values else 0.0


def paired_gain(baseline_task_results, candidate_task_results):
    """Mean per-task gain of the candidate over the baseline runs.

    baseline_task_results: one list of bools per baseline run, same task
    order as candidate_task_results. Pairing on the same tasks is what
    makes a small set comparable at all.
    """
    if not candidate_task_results or not baseline_task_results:
        return 0.0
    gains = []
    for i, cand in enumerate(candidate_task_results):
        base = mean([1.0 if run[i] else 0.0 for run in baseline_task_results
                     if i < len(run)])
        gains.append((1.0 if cand else 0.0) - base)
    return mean(gains)


def _band(values):
    """Upper edge of a baseline band: mean plus the wider of 10% or spread."""
    m = mean(values)
    return m + max(0.10 * abs(m), spread(values))


def promotion(baseline_rates, candidate_rate, n_val,
              baseline_times, candidate_time,
              baseline_costs, candidate_cost,
              gain=None):
    """Decide kept/dropped. gain defaults to candidate minus baseline mean.

    Pass an explicit paired gain when per-task results are available.
    Returns a dict the caller stores on the revision row.
    """
    noise = spread(baseline_rates)
    one_task = 1.0 / n_val if n_val > 0 else 1.0
    threshold = max(noise, one_task)
    if gain is None:
        gain = candidate_rate - mean(baseline_rates)
    time_band = _band(baseline_times)
    cost_band = _band(baseline_costs)
    reasons = []
    if not gain > threshold:
        reasons.append(
            "gain %.4f does not beat max(noise %.4f, one task %.4f)"
            % (gain, noise, one_task))
    if candidate_time > time_band:
        reasons.append("time %.1fs outside baseline band %.1fs"
                       % (candidate_time, time_band))
    if candidate_cost > cost_band:
        reasons.append("cost %s tokens outside baseline band %.0f tokens"
                       % (candidate_cost, cost_band))
    return {
        "kept": not reasons,
        "gain": gain,
        "noise": noise,
        "threshold": threshold,
        "time_band": time_band,
        "cost_band": cost_band,
        "drop_reason": "; ".join(reasons) if reasons else None,
    }
