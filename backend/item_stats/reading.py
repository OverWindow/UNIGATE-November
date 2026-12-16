"""Rasch scoring for one calibrated PBT section at a time."""

import math
from collections.abc import Iterable
from functools import lru_cache


def _check_number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("Expected a finite number.")


def _softplus(x):
    return max(x, 0.0) + math.log1p(math.exp(-abs(x)))


def _posterior(responses):
    easy, hard = [], []
    score = 0
    for difficulty, correct in responses:
        _check_number(difficulty)
        if not isinstance(correct, bool):
            raise ValueError("Expected a graded response.")
        (easy if difficulty < 0 else hard).append(difficulty)
        score += correct

    # Factor out theta-independent constants on each side of zero for stability.
    def log_posterior(theta):
        return (
            -0.5 * theta**2 + (score - len(easy)) * theta
            - sum(_softplus(b - theta) for b in easy)
            - sum(_softplus(theta - b) for b in hard)
        )

    # The mode lies between -wrong and +score, with at most Gaussian tails.
    wrong = len(easy) + len(hard) - score
    grid = [i / 10 for i in range(-10 * (wrong + 8), 10 * (score + 8) + 1)]
    logs = [log_posterior(t) for t in grid]
    peak = max(logs)
    weights = [math.exp(value - peak) for value in logs]
    return grid, weights, math.fsum(weights)


def estimate(responses: Iterable[tuple[float, bool]]) -> tuple[float, float]:
    """Return EAP and posterior SD using one standard normal prior."""
    responses = tuple(responses)
    if not responses:
        return 0.0, 1.0
    grid, weights, total = _posterior(responses)
    mean = math.fsum(t * w for t, w in zip(grid, weights)) / total
    variance = math.fsum((t - mean)**2 * w for t, w in zip(grid, weights)) / total
    return mean, math.sqrt(variance)


# Across all 20-answer windows each form spans 561 points (-28 to 28).
@lru_cache(maxsize=2048)
def _expected_correct(items, theta):
    return sum(math.exp(-_softplus(b - theta)) for b in items)


def expected_score(responses: Iterable[tuple[float, bool]], difficulties: Iterable[float]) -> int:
    """Average the form's expected percent correct over the full posterior."""
    items = tuple(difficulties)
    if not items:
        raise ValueError("Expected a nonempty item scale.")
    for b in items:
        _check_number(b)
    grid, weights, total = _posterior(responses)
    expected = math.fsum(w * _expected_correct(items, theta) for theta, w in zip(grid, weights))
    return round(100 * expected / (total * len(items)))


def topik_grade(total: int) -> int:
    """TOPIK II PBT cutoffs for a three-section total, including writing."""
    if isinstance(total, bool) or not isinstance(total, int) or not 0 <= total <= 300:
        raise ValueError("Expected a PBT total from 0 to 300.")
    for threshold, grade in ((230, 6), (190, 5), (150, 4), (120, 3)):
        if total >= threshold:
            return grade
    return 0


def level(theta: float) -> int:
    _check_number(theta)
    return round(max(1, min(100, 50 + 20 * theta)))


def band(theta: float) -> str:
    _check_number(theta)
    if theta < -0.5:
        return "basic"
    if theta > 0.5:
        return "challenge"
    return "standard"
