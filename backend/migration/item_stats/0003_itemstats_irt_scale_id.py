from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("item_stats", "0002_seed_legacy_irt")]

    operations = [
        migrations.AddField(
            model_name="itemstats",
            name="irt_scale_id",
            field=models.UUIDField(null=True),
        ),
    ]
