import uuid

from django.conf import settings
from django.db import IntegrityError, connection, transaction
from django.db.migrations.exceptions import IrreversibleError
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone


class SharedAbilityMigrationTests(TransactionTestCase):
    def test_preserves_reading_data_and_scopes_uniqueness_to_section(self):
        before = [("pbt", "0011_reading_ability")]
        after = [("pbt", "0012_shared_abilities")]
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes("pbt")
        executor.migrate(before)
        try:
            apps = executor.loader.project_state(before).apps
            User = apps.get_model(settings.AUTH_USER_MODEL)
            ReadingAbility = apps.get_model("pbt", "ReadingAbility")
            ReadingResponse = apps.get_model("pbt", "ReadingResponse")
            item_id, now = uuid.uuid4(), timezone.now()
            for index in range(2):
                user = User.objects.create(username=f"migration-reader-{index}")
                ReadingAbility.objects.create(
                    user=user, theta=0.4 if index else None, initial_theta=0.2 if index else None,
                    posterior_sd=0.8 if index else None, answered_count=1,
                    placement_completed_at=now if index else None,
                    placement_state={"initialCount": 1} if index else {"pending": {"position": 32}},
                    scale_version="pbt-reading-1-v1",
                )
                ReadingResponse.objects.create(
                    id=101 + index, user=user, item_id=item_id, item_version="a" * 64,
                    position=7, difficulty=-0.55, is_correct=bool(index), source="placement",
                    answered_at=now,
                )
            profiles = list(ReadingAbility.objects.order_by("user_id").values())
            responses = list(ReadingResponse.objects.order_by("id").values())

            apps = MigrationExecutor(connection).migrate(after).apps
            Ability = apps.get_model("pbt", "Ability")
            Response = apps.get_model("pbt", "AbilityResponse")
            # Profiles gain a surrogate PK. Response PKs and all prior fields must survive.
            self.assertEqual(
                list(Ability.objects.filter(section="reading").order_by("user_id").values(*profiles[0])),
                profiles,
            )
            self.assertEqual(
                list(Response.objects.filter(section="reading").order_by("id").values(*responses[0])),
                responses,
            )
            listening = {"user_id": profiles[0]["user_id"], "section": "listening"}
            Ability.objects.create(**listening, scale_version="pbt-listening-1-v1")
            answer = {**listening, "item_id": item_id, "item_version": "b" * 64, "position": 1,
                      "difficulty": 0.25, "is_correct": True, "source": "placement", "answered_at": now}
            Response.objects.create(**answer)
            with self.assertRaises(IntegrityError), transaction.atomic():
                Ability.objects.create(**listening, scale_version="another-scale")
            with self.assertRaises(IntegrityError), transaction.atomic():
                Response.objects.create(**{**answer, "item_version": "c" * 64})

            with self.assertRaises(IrreversibleError):
                MigrationExecutor(connection).migrate(before)
            self.assertTrue(Ability.objects.filter(**listening).exists())
            self.assertTrue(Response.objects.filter(**listening).exists())
        finally:
            MigrationExecutor(connection).migrate(latest)
