from django.db import models
from django.db.models import Q


class ItemStats(models.Model):
    item_id = models.UUIDField(primary_key=True)
    item_version = models.CharField(max_length=64)
    correct_rate = models.DecimalField(max_digits=5, decimal_places=2, null=True)
    response_count = models.PositiveIntegerField(default=0, db_default=0)
    stats_as_of = models.DateTimeField()
    irt_model = models.TextField(null=True)
    irt_difficulty = models.FloatField(null=True)
    irt_discrimination = models.FloatField(null=True)
    irt_guessing = models.FloatField(null=True)
    irt_response_count = models.PositiveIntegerField(null=True)
    irt_calibrated_at = models.DateTimeField(null=True)
    irt_scale_id = models.UUIDField(null=True)

    class Meta:
        db_table = "item_stats"
        constraints = [
            models.CheckConstraint(condition=Q(correct_rate__range=(0, 100)), name="item_stats_rate_valid"),
            models.CheckConstraint(condition=Q(irt_model__in=("1PL", "2PL", "3PL")), name="item_stats_model_valid"),
            models.CheckConstraint(condition=Q(irt_guessing__gte=0, irt_guessing__lt=1), name="item_stats_guess_valid"),
        ]
