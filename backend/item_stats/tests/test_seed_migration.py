from datetime import datetime, timezone as dt_timezone
from decimal import Decimal
from importlib import import_module
from unittest.mock import patch

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone

from item_stats.models import ItemStats
from pbt.bank import load_set
from pbt.tests.test_core import BankFixtures


BEFORE = [("item_stats", "0001_initial")]
AFTER = [("item_stats", "0002_seed_legacy_irt")]


class EmptyBankMigrationTests(TransactionTestCase):
    def test_install_without_hub_data(self):
        MigrationExecutor(connection).migrate(BEFORE)
        MigrationExecutor(connection).migrate(AFTER)
        self.assertFalse(ItemStats.objects.exists())


class LegacyIrtMigrationTests(BankFixtures, TransactionTestCase):
    def test_seed_retry_and_reverse_preserve_live_stats(self):
        migration = import_module("migration.item_stats.0002_seed_legacy_irt")
        questions = load_set(self.reading.pk, "reading")[:6]
        new, live, fitted, partial, stale, revised = [q["source_item_id"] for q in questions]
        versions = {q["source_item_id"]: q["snapshot"]["_itemVersion"] for q in questions}
        seeds = tuple((str(pk), version, -0.5, 16) for pk, version in versions.items())
        # Simulate a Hub edit after freezing the seed, including a stale stats row claiming the old hash.
        self.reading.items.filter(pk=revised).update(correct_answer=1)

        MigrationExecutor(connection).migrate(BEFORE)
        try:
            now = timezone.now()
            ItemStats.objects.create(pk=live, item_version=versions[live], stats_as_of=now,
                                     response_count=8, correct_rate=Decimal("75.00"))
            ItemStats.objects.create(pk=fitted, item_version=versions[fitted], stats_as_of=now,
                                     irt_model="1PL", irt_difficulty=2, irt_response_count=20, irt_calibrated_at=now)
            ItemStats.objects.create(pk=partial, item_version=versions[partial], stats_as_of=now, irt_guessing=0.2)
            ItemStats.objects.create(pk=stale, item_version="0" * 64, stats_as_of=now)
            ItemStats.objects.create(pk=revised, item_version=versions[revised], stats_as_of=now)
            preserved = ItemStats.objects.exclude(pk=live).order_by("pk").values()
            before = list(preserved)

            with patch.object(migration, "SET_ID", str(self.reading.pk)), patch.object(migration, "SEEDS", seeds):
                MigrationExecutor(connection).migrate(AFTER)
                rows = ItemStats.objects.in_bulk([new, live])
                for pk in (new, live):
                    self.assertEqual((rows[pk].irt_model, rows[pk].irt_difficulty, rows[pk].irt_response_count),
                                     ("1PL", -0.5, 16))
                    self.assertIsNotNone(rows[pk].irt_calibrated_at)
                self.assertEqual((rows[live].response_count, rows[live].correct_rate, rows[live].stats_as_of),
                                 (8, Decimal("75.00"), now))
                self.assertEqual((rows[new].response_count, rows[new].correct_rate, rows[new].stats_as_of),
                                 (0, None, datetime(1970, 1, 1, tzinfo=dt_timezone.utc)))
                self.assertEqual(list(preserved.exclude(pk=new)), before)

                saved = list(ItemStats.objects.order_by("pk").values())
                # Replay the operation without changing the rows it published.
                MigrationExecutor(connection).migrate(BEFORE, fake=True)
                MigrationExecutor(connection).migrate(AFTER)
                self.assertEqual(list(ItemStats.objects.order_by("pk").values()), saved)

                # A subsequent live fit can produce the same numeric estimate.
                ItemStats.objects.filter(pk=new).update(irt_calibrated_at=now)
                MigrationExecutor(connection).migrate(BEFORE)
                rows = ItemStats.objects.in_bulk([new, live])
                self.assertEqual((rows[new].irt_difficulty, rows[new].irt_calibrated_at), (-0.5, now))
                self.assertEqual((rows[live].irt_model, rows[live].irt_difficulty, rows[live].irt_response_count,
                                  rows[live].irt_calibrated_at), (None, None, None, None))
                self.assertEqual((rows[live].response_count, rows[live].correct_rate, rows[live].stats_as_of),
                                 (8, Decimal("75.00"), now))
                self.assertEqual(list(preserved.exclude(pk=new)), before)
        finally:
            MigrationExecutor(connection).migrate(AFTER)
