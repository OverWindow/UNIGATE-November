from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand, CommandError
from django.db import DatabaseError
from django.utils import timezone

from item_stats.batch import rebuild_item_stats


class Command(BaseCommand):
    help = "Recompute latest PBT and IBT item rates and Rasch difficulties through a cutoff (default: most recent 02:00 KST)."

    def add_arguments(self, parser):
        parser.add_argument("--as-of", help="Exclusive ISO-8601 cutoff, including its UTC offset.")

    def handle(self, *args, **options):
        value = options["as_of"]
        try:
            if value:
                as_of = datetime.fromisoformat(value)
            else:
                now = timezone.localtime(timezone=ZoneInfo("Asia/Seoul"))
                as_of = now.replace(hour=2, minute=0, second=0, microsecond=0)
                if now < as_of:
                    as_of -= timedelta(days=1)
            summary = rebuild_item_stats(as_of)
        except ValueError as exc:
            raise CommandError(str(exc)) from None
        except DatabaseError:
            raise CommandError("Statistics database unavailable. Check migrations and the Hub schema.") from None
        self.stdout.write(
            f"cutoff={as_of.isoformat()} items={summary['items']} responses={summary['responses']} "
            f"calibrated={summary['calibrated']} unavailable_sets={summary['unavailable_sets']} "
            f"confirmed_reading_responses={summary['confirmed_reading_responses']} "
            f"confirmed_listening_responses={summary['confirmed_listening_responses']}"
        )
