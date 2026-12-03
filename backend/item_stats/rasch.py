"""Conditional maximum likelihood for binary Rasch responses on a single exam form."""
import math
from collections import Counter, defaultdict


# Count only attempts whose score contributes information at fixed ability.
MIN_INFORMATIVE_RESPONSES = 10


def _indices(mask):
    while mask:
        bit = mask & -mask
        yield bit.bit_length() - 1
        mask ^= bit


def _fit_component(indices, patterns):
    """Return centered difficulties, or None when the likelihood does not converge."""
    n = len(indices)
    local = {index: position for position, index in enumerate(indices)}
    observed = [0] * n
    totals = [0] * n
    score_counts = defaultdict(Counter)
    for (seen, correct), count in patterns.items():
        subset = tuple(local[i] for i in _indices(seen))
        score_counts[subset][correct.bit_count()] += count
        for i in subset:
            totals[i] += count
        for i in _indices(correct):
            observed[local[i]] += count

    def evaluate(easiness):
        # For a given answered subset and total score r the denominator is the
        # r-th elementary symmetric polynomial of exp(easiness). Reverse
        # differentiation gives all expected item scores in the same O(n*r) pass.
        weights = [math.exp(x) for x in easiness]
        loss = -sum(value * count for value, count in zip(easiness, observed))
        gradient = [-float(count) for count in observed]
        for subset, scores in score_counts.items():
            degree = max(scores)
            polys = [[1.0] + [0.0] * degree]
            for i in subset:
                prev = polys[-1]
                polys.append([1.0] + [prev[j] + weights[i] * prev[j - 1] for j in range(1, degree + 1)])
            derivatives = [0.0] * (degree + 1)
            for score, count in scores.items():
                denominator = polys[-1][score]
                loss += count * math.log(denominator)
                derivatives[score] = count / denominator
            for pos in reversed(range(len(subset))):
                i = subset[pos]
                gradient[i] += weights[i] * sum(derivatives[j] * polys[pos][j - 1] for j in range(1, degree + 1))
                for j in range(1, degree):
                    derivatives[j] += weights[i] * derivatives[j + 1]
        return loss, gradient

    easiness = [0.0] * n
    loss, gradient = evaluate(easiness)
    for _ in range(500):
        if max(abs(g) / t for g, t in zip(gradient, totals)) < 1e-8:
            return {i: (-easiness[k], totals[k]) for k, i in enumerate(indices)}
        # Scale by each item's sample size; centering fixes the arbitrary origin.
        direction = [-4 * g / t for g, t in zip(gradient, totals)]
        mean = sum(direction) / n
        direction = [value - mean for value in direction]
        slope = sum(g * d for g, d in zip(gradient, direction))
        step = 1.0
        while step >= 1e-8:
            candidate = [v + step * d for v, d in zip(easiness, direction)]
            # At most 50 questions per form. This bound also avoids overflow
            # in the score-polynomial recursion for numerically extreme fits.
            if max(map(abs, candidate)) <= 12:
                next_loss, next_gradient = evaluate(candidate)
                if next_loss <= loss + 1e-4 * step * slope + 1e-10:
                    break
            step *= 0.5
        else:
            return None
        easiness, loss, gradient = candidate, next_loss, next_gradient
    return None


def fit_rasch(patterns, item_count):
    """Map item index to (difficulty, informative N); patterns count (seen, correct) bitsets."""
    def fit(mask):
        informative = Counter()
        totals = [0] * item_count
        wins = [0] * item_count
        for (seen, correct), count in patterns.items():
            seen &= mask
            correct &= seen
            if not correct or correct == seen:
                continue
            informative[seen, correct] += count
            for i in _indices(seen):
                totals[i] += count
            for i in _indices(correct):
                wins[i] |= seen ^ correct
        eligible = sum(1 << i for i in _indices(mask) if totals[i] >= MIN_INFORMATIVE_RESPONSES)
        if eligible.bit_count() < 2:
            return {}
        if eligible != mask:
            return fit(eligible)
        indices = list(_indices(mask))
        # Finite CML estimates require paths of observed wins in both directions.
        # Independently calibrate identifiable groups; extremes contribute no fit.
        for k in indices:
            for i in indices:
                if wins[i] & (1 << k):
                    wins[i] |= wins[k]
        pending = mask
        result = {}
        while pending:
            i = next(_indices(pending))
            component = sum(1 << j for j in _indices(pending) if wins[i] & (1 << j) and wins[j] & (1 << i))
            if component == mask:
                return _fit_component(indices, informative) or {}
            pending &= ~(component | (1 << i))
            if component.bit_count() > 1:
                result.update(fit(component))
        return result

    return fit((1 << item_count) - 1)
