from django.db import migrations, models
from django.utils import timezone


def mark_existing_submissions(apps, schema_editor):
    # Earlier timed attempts record the deadline; their actual grading time is unknown.
    attempts = apps.get_model("pbt", "Attempt").objects.using(schema_editor.connection.alias)
    attempts.filter(status="submitted").update(finalized_at=timezone.now())


class Migration(migrations.Migration):
    dependencies = [("pbt", "0008_attempt_timed_session_token_hash")]

    operations = [
        migrations.AddField(
            model_name="attempt",
            name="finalized_at",
            field=models.DateTimeField(editable=False, null=True),
        ),
        migrations.RunPython(mark_existing_submissions, migrations.RunPython.noop),
    ]
