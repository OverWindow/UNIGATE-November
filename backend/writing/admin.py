from django.contrib import admin

from accounts.admin import ReadOnlyAdmin
from .models import Evaluation


@admin.register(Evaluation)
class EvaluationAdmin(ReadOnlyAdmin):
    list_display = ["id", "user_id", "type_slot", "status", "credit_cost", "total_score", "created_at"]
    list_filter = ["status", "type_slot"]

    def lookup_allowed(self, lookup, value, request=None):
        # Match the dashboard's count without allowing other nested user filters.
        if lookup == "user__demo_access__isnull" and value == "True":
            return True
        return super().lookup_allowed(lookup, value, request)
