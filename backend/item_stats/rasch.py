"""Conditional maximum likelihood for binary Rasch responses with partial overlap."""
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
    previous_direction = None
    previous_norm = 0.0
    for _ in range(max(500, n // 2)):
        if max(abs(g) / t for g, t in zip(gradient, totals)) < 1e-8:
            return {i: (-easiness[k], totals[k]) for k, i in enumerate(indices)}
        # Scale by each item's sample size; centering fixes the arbitrary origin.
        direction = [-4 * g / t for g, t in zip(gradient, totals)]
        mean = sum(direction) / n
        direction = [value - mean for value in direction]
        slope = sum(g * d for g, d in zip(gradient, direction))
        # Fletcher–Reeves accelerates weakly linked rounds. Restart if descent stalls.
        norm = -slope
        if previous_direction is not None:
            beta = norm / previous_norm
            conjugate = [d + beta * prev for d, prev in zip(direction, previous_direction)]
            cg_slope = sum(g * d for g, d in zip(gradient, conjugate))
            if cg_slope < 0.001 * slope:
                direction, slope = conjugate, cg_slope
        previous_direction, previous_norm = direction, norm
        step = 1.0
        while step >= 1e-8:
            candidate = [v + step * d for v, d in zip(easiness, direction)]
            # At most 50 questions per response pattern. This avoids overflow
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


def _components(mask, patterns):
    """Find mutually reachable groups of wins with two iterative DFS passes."""
    wins, losses = defaultdict(int), defaultdict(int)
    for seen, correct in patterns:
        wrong = seen ^ correct
        for i in _indices(correct):
            wins[i] |= wrong
        for i in _indices(wrong):
            losses[i] |= correct

    visited = set()

    def postorder(start, edges):
        visited.add(start)
        stack = [(start, _indices(edges[start]))]
        while stack:
            i, neighbors = stack[-1]
            j = next(neighbors, None)
            if j is None:
                stack.pop()
                yield i
            elif j not in visited:
                visited.add(j)
                stack.append((j, _indices(edges[j])))

    order = []
    for i in _indices(mask):
        if i not in visited:
            order.extend(postorder(i, wins))
    visited.clear()
    for i in reversed(order):
        if i not in visited:
            group = sum(1 << j for j in postorder(i, losses))
            if group.bit_count() > 1:
                yield group


def fit_rasch(patterns, item_count, *, components=None):
    """Fit (seen, correct) bitsets and return item index -> (difficulty, informative N).

    If supplied, components receives the index tuples of successfully fitted groups.
    """
    result = {}
    pending = [((1 << item_count) - 1, patterns)]
    while pending:
        mask, subset = pending.pop()
        informative = Counter()
        totals = Counter()
        for (seen, correct), count in subset.items():
            seen &= mask
            correct &= seen
            if not correct or correct == seen:
                continue
            informative[seen, correct] += count
            for i in _indices(seen):
                totals[i] += count
        eligible = sum(1 << i for i, n in totals.items() if n >= MIN_INFORMATIVE_RESPONSES)
        if eligible.bit_count() < 2:
            continue
        if eligible != mask:
            pending.append((eligible, informative))
            continue
        groups = list(_components(mask, informative))
        if groups == [mask]:
            indices = tuple(_indices(mask))
            estimates = _fit_component(indices, informative)
            if estimates:
                result.update(estimates)
                if components is not None:
                    components.append(indices)
            continue

        # Splitting can turn a mixed response into an extreme score, reducing N.
        # Recheck only the patterns that remain informative within each group.
        owner = {i: group for group in groups for i in _indices(group)}
        parts = defaultdict(Counter)
        for (seen, correct), count in informative.items():
            for group in {owner[i] for i in _indices(correct) if i in owner}:
                if group & (seen ^ correct):
                    parts[group][seen, correct] = count
        pending.extend(parts.items())
    return result
