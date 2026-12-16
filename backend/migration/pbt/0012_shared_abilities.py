from django.conf import settings
from django.db import migrations, models
from django.db.migrations.exceptions import IrreversibleError


def require_reading_only(apps, schema_editor):
    for model in ("Ability", "AbilityResponse"):
        rows = apps.get_model("pbt", model).objects.using(schema_editor.connection.alias)
        if rows.exclude(section="reading").exists():
            raise IrreversibleError("The reading-only schema cannot preserve listening records.")


class Migration(migrations.Migration):
    dependencies = [("pbt", "0011_reading_ability")]

    operations = [
        migrations.RenameModel("ReadingAbility", "Ability"),
        migrations.RenameModel("ReadingResponse", "AbilityResponse"),
        migrations.AlterModelTable("ability", "user_abilities"),
        migrations.AlterModelTable("abilityresponse", "user_ability_responses"),
        migrations.AddField(
            "ability", "section",
            models.CharField(max_length=10, choices=[("reading", "읽기"), ("listening", "듣기")], default="reading"),
            preserve_default=False,
        ),
        migrations.AddField(
            "abilityresponse", "section",
            models.CharField(max_length=10, choices=[("reading", "읽기"), ("listening", "듣기")], default="reading"),
            preserve_default=False,
        ),
        migrations.AlterField("ability", "user", models.ForeignKey(settings.AUTH_USER_MODEL, models.CASCADE)),
        migrations.AddField("ability", "id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
        migrations.AddConstraint("ability", models.UniqueConstraint(fields=["user", "section"], name="ability_per_user_section")),
        migrations.AddConstraint("ability", models.CheckConstraint(condition=models.Q(section__in=["reading", "listening"]), name="ability_section_valid")),
        migrations.RemoveConstraint("abilityresponse", "reading_first_response"),
        migrations.AddConstraint("abilityresponse", models.UniqueConstraint(fields=["user", "section", "item_id"], name="ability_first_response")),
        migrations.AddConstraint("abilityresponse", models.CheckConstraint(condition=models.Q(section__in=["reading", "listening"]), name="ability_response_section_valid")),
        migrations.RunPython(migrations.RunPython.noop, require_reading_only),
    ]
