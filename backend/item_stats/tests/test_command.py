from datetime import datetime, timezone
from io import StringIO
from unittest.mock import patch

from django.core.management import CommandError, call_command
from django.db import DatabaseError
from django.test import SimpleTestCase


class CommandTests(SimpleTestCase):
    def test_most_recent_0200_korean_cutoff(self):
        cases = (
            (datetime(2026, 11, 30, 16, 59, tzinfo=timezone.utc), "2026-11-30T02:00:00+09:00"),
            (datetime(2026, 11, 30, 17, 0, tzinfo=timezone.utc), "2026-12-01T02:00:00+09:00"),
            (datetime(2026, 11, 30, 17, 1, tzinfo=timezone.utc), "2026-12-01T02:00:00+09:00"),
        )
        with patch(
            "item_stats.management.commands.rebuild_item_stats.rebuild_item_stats",
            return_value={"items": 2, "responses": 12, "calibrated": 0,
                          "unavailable_sets": 0, "confirmed_reading_responses": 3, "confirmed_listening_responses": 7},
        ) as rebuild:
            for now, expected in cases:
                with self.subTest(now=now), patch("django.utils.timezone.now", return_value=now):
                    output = StringIO()
                    call_command("rebuild_item_stats", stdout=output)
                    self.assertEqual(rebuild.call_args.args[0].isoformat(), expected)
                    self.assertIn("responses=12", output.getvalue())
                    self.assertIn("confirmed_reading_responses=3", output.getvalue())
                    self.assertIn("confirmed_listening_responses=7", output.getvalue())

    def test_rejects_invalid_naive_and_future_cutoffs_before_opening_database(self):
        for value in ("not-a-date", "2026-01-01", "2500-01-01T00:00:00+09:00"):
            with self.subTest(value=value), self.assertRaises(CommandError):
                call_command("rebuild_item_stats", as_of=value)

    def test_database_failures_do_not_print_connection_details(self):
        with patch("item_stats.management.commands.rebuild_item_stats.rebuild_item_stats",
                   side_effect=DatabaseError("private connection detail")):
            with self.assertRaises(CommandError) as failure:
                call_command("rebuild_item_stats")
        self.assertNotIn("private connection detail", str(failure.exception))
