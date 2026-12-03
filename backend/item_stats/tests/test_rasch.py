import math
import unittest
from collections import Counter

from item_stats.rasch import fit_rasch


class RaschTests(unittest.TestCase):
    def test_known_conditional_likelihood_with_missing_items_and_multiple_scores(self):
        # With easiness weights 3:2:1 the exact probability of each pattern
        # conditional on the observed subset and its score is proportional to
        # the product of the weights for all correctly answered items.
        patterns = Counter({
            (7, 1): 15, (7, 2): 10, (7, 4): 5,
            (7, 3): 18, (7, 5): 9, (7, 6): 6,
            (5, 1): 12, (5, 4): 4, (7, 7): 20, (7, 0): 40,
        })
        fit = fit_rasch(patterns, 3)
        mean = math.log(6) / 3
        for i, weight, informative in [(0, 3, 79), (1, 2, 63), (2, 1, 79)]:
            self.assertAlmostEqual(fit[i][0], mean - math.log(weight), places=6)
            self.assertEqual(fit[i][1], informative)

    def test_disconnected_sparse_and_extreme_items(self):
        patterns = Counter({
            (7, 5): 12, (7, 6): 4,  # third item always correct
            (24, 8): 5, (24, 16): 5,  # separate scale
            (96, 32): 2, (96, 64): 2,  # too few observations
        })
        fit = fit_rasch(patterns, 7)
        self.assertEqual(fit.keys(), {0, 1, 3, 4})
        self.assertAlmostEqual(fit[1][0] - fit[0][0], math.log(3), places=6)
        self.assertEqual(fit[3], (0.0, 10))
        self.assertEqual(fit[4], (0.0, 10))
