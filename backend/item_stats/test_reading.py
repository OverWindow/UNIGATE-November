import math
import unittest

from item_stats import listening_scale, reading, reading_scale
from item_stats.reading import band, estimate, expected_score, level, topik_grade


class ReadingTests(unittest.TestCase):
    def test_no_responses_leave_prior_unchanged(self):
        self.assertEqual(estimate([]), (0.0, 1.0))

    def test_short_diagnostic_paths(self):
        difficulties = (-0.55358, -0.1291, -0.086314)
        # Independent fine-grid integration for items 7, 32 and optional 26.
        for path, mean, sd, rating, group in [
            ("000", -1.018741, 0.793957, 30, "basic"),
            ("001", -0.403558, 0.778137, 42, "standard"),
            ("01", -0.102270, 0.837753, 48, "standard"),
            ("10", -0.102270, 0.837753, 48, "standard"),
            ("110", 0.203411, 0.783600, 54, "standard"),
            ("111", 0.835485, 0.809566, 67, "challenge"),
        ]:
            with self.subTest(path=path):
                theta, uncertainty = estimate(zip(difficulties, (bit == "1" for bit in path)))
                self.assertAlmostEqual(theta, mean, places=6)
                self.assertAlmostEqual(uncertainty, sd, places=6)
                self.assertEqual((level(theta), band(theta)), (rating, group))

    def test_extreme_difficulties_and_uniform_answers(self):
        for sign in (-1, 1):
            theta, sd = estimate([(sign * 1000.0, sign > 0)] * 30)
            self.assertAlmostEqual(theta, sign * 30)
            self.assertAlmostEqual(sd, 1.0)

    def test_expected_score_integrates_over_the_posterior(self):
        # One success at b=0 gives 58.68% after integration, versus 60.19% at EAP.
        self.assertEqual(expected_score([(0, True)], [0]), 59)
        self.assertEqual(expected_score([(0, False)], [0]), 41)
        difficulties = (-0.55358, -0.1291, -0.086314)
        for path, expected in [("000", 34), ("01", 48), ("111", 63)]:
            answers = zip(difficulties, (bit == "1" for bit in path))
            self.assertEqual(expected_score(answers, iter(range(-2, 3))), expected)

    def test_expected_score_prior_extremes_and_invalid_scale(self):
        self.assertEqual(expected_score([], [1]), 30)
        self.assertEqual(expected_score([], [-1000]), 100)
        self.assertEqual(expected_score([], [1000]), 0)
        for items in ([], [math.inf], [math.nan], [None], [True]):
            with self.assertRaises(ValueError):
                expected_score([(0, True)], items)

    def test_expected_score_matches_direct_integration_for_both_forms(self):
        for scale, positions in [(reading_scale, (7, 32, 26)), (listening_scale, (7, 14, 9))]:
            items = tuple(b for _, b in scale.ITEMS.values())
            for path in ("01", "10", "000", "001", "110", "111", "0" * 20, "1" * 20, "01" * 15):
                with self.subTest(scale=scale.VERSION, path=path):
                    questions = positions if len(path) <= 3 else tuple(scale.ITEMS)
                    answers = [(scale.ITEMS[p][1], bit == "1") for p, bit in zip(questions, path)]
                    grid, weights, total = reading._posterior(answers)
                    direct = math.fsum(
                        w * sum(math.exp(-reading._softplus(b - theta)) for b in items)
                        for theta, w in zip(grid, weights)
                    )
                    expected = round(100 * direct / (total * len(items)))
                    self.assertEqual(expected_score(iter(answers), iter(items)), expected)

    def test_expected_score_reuses_grid_across_different_answers(self):
        reading._expected_correct.cache_clear()
        self.addCleanup(reading._expected_correct.cache_clear)
        first = expected_score([(-2, True)], [0, 1])
        initial = reading._expected_correct.cache_info()
        second = expected_score([(2, True)], iter([0, 1]))
        reused = reading._expected_correct.cache_info()
        self.assertNotEqual(first, second)
        self.assertEqual(reused.misses, initial.misses)
        self.assertGreater(reused.hits, initial.hits)
        self.assertNotEqual(expected_score([(2, True)], [0, 2]), second)
        self.assertGreater(reading._expected_correct.cache_info().misses, reused.misses)

    def test_topik_ii_pbt_grade_boundaries(self):
        for total, grade in [(0, 0), (119, 0), (120, 3), (149, 3), (150, 4),
                             (189, 4), (190, 5), (229, 5), (230, 6), (300, 6)]:
            self.assertEqual(topik_grade(total), grade)
        for total in (-1, 301, True, 119.9, None):
            with self.assertRaises(ValueError):
                topik_grade(total)

    def test_scale_boundaries(self):
        self.assertEqual([level(t) for t in (-10, 0, 10)], [1, 50, 100])
        self.assertEqual([band(t) for t in (-0.501, -0.5, 0.5, 0.501)],
                         ["basic", "standard", "standard", "challenge"])

    def test_invalid_inputs(self):
        for value in (math.inf, -math.inf, math.nan, True, None):
            with self.assertRaises(ValueError):
                estimate([(value, False)])
            for convert in (level, band):
                with self.assertRaises(ValueError):
                    convert(value)
        for answer in (None, 1, "false"):
            with self.assertRaises(ValueError):
                estimate([(0.0, answer)])
