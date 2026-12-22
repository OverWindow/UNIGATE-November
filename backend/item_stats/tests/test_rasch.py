import math
import unittest
from collections import Counter
from unittest.mock import patch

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
            (9, 1): 12,  # a one-way win cannot link two scales
            (96, 32): 2, (96, 64): 2,  # too few observations
        })
        components = []
        fit = fit_rasch(patterns, 7, components=components)
        self.assertCountEqual(components, [(0, 1), (3, 4)])
        self.assertEqual(fit.keys(), {0, 1, 3, 4})
        self.assertAlmostEqual(fit[1][0] - fit[0][0], math.log(3), places=6)
        self.assertEqual(fit[3], (0.0, 10))
        self.assertEqual(fit[4], (0.0, 10))

    def test_only_groups_still_eligible_after_splitting_are_reported(self):
        patterns = Counter({
            (3, 1): 4, (3, 2): 4,
            (12, 4): 5, (12, 8): 5,
            (15, 3): 2,  # all correct or all wrong after splitting
        })
        components = []
        fit = fit_rasch(patterns, 4, components=components)
        self.assertEqual(components, [(2, 3)])
        self.assertEqual(fit, {2: (0.0, 10), 3: (0.0, 10)})

    def test_failed_fit_has_no_component(self):
        components = []
        with patch("item_stats.rasch._fit_component", return_value=None):
            fit = fit_rasch(Counter({(3, 1): 5, (3, 2): 5}), 2, components=components)
        self.assertEqual(fit, {})
        self.assertEqual(components, [])

    def test_indirect_return_paths_link_a_cycle(self):
        # No pair has direct wins in both directions: 0 -> 1 -> 2 -> 0.
        patterns = Counter({(3, 1): 5, (6, 2): 5, (5, 4): 5})
        components = []
        fit = fit_rasch(patterns, 3, components=components)
        self.assertEqual(components, [(0, 1, 2)])
        self.assertEqual(fit, {i: (0.0, 10) for i in range(3)})

    def test_long_chain_of_overlapping_subsets_in_a_sparse_catalog(self):
        patterns = Counter()
        size = 1200
        for i in range(size - 1):
            patterns[3 << i, 1 << i] = 5
            patterns[3 << i, 2 << i] = 5
        components = []
        fit = fit_rasch(patterns, 3000, components=components)
        self.assertEqual(components, [tuple(range(size))])
        self.assertEqual(len(fit), size)
        self.assertEqual(fit[0], (0.0, 10))
        self.assertEqual(fit[1], (0.0, 20))
        self.assertEqual(fit[size - 1], (0.0, 10))

    def test_sparse_bridges_between_rounds_with_unequal_scores(self):
        patterns = Counter()
        for offset in range(0, 500, 50):
            seen = ((1 << 50) - 1) << offset
            first_half = ((1 << 25) - 1) << offset
            patterns[seen, first_half] = 15
            patterns[seen, seen ^ first_half] = 10
            if offset:
                pair = (1 << offset) | (1 << (offset - 50))
                patterns[pair, 1 << offset] = 6
                patterns[pair, 1 << (offset - 50)] = 6
        components = []
        fit = fit_rasch(patterns, 500, components=components)
        self.assertEqual(components, [tuple(range(500))])
        self.assertAlmostEqual(sum(b for b, _ in fit.values()) / 500, 0)
        self.assertAlmostEqual(fit[0][0], fit[450][0], places=5)
        self.assertLess(fit[0][0], fit[49][0])
