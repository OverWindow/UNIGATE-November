from django.db import migrations, models


def apply_schema(apps, schema_editor):
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("SELECT to_regclass('topik_bank.vocabulary')")
        # Hub provisions missing source tables with the complete current schema.
        if cursor.fetchone()[0] is None:
            return
        schema_editor.execute(
            "ALTER TABLE topik_bank.vocabulary ADD COLUMN IF NOT EXISTS example_details JSONB",
            params=None,
        )
        cursor.execute("""SELECT format_type(atttypid, atttypmod), attnotnull, atthasdef, attidentity
            FROM pg_attribute WHERE attrelid='topik_bank.vocabulary'::regclass
            AND attname='example_details' AND NOT attisdropped""")
        if cursor.fetchone() != ("jsonb", False, False, ""):
            raise RuntimeError("Incompatible vocabulary example_details column; check the Hub schema before migrating.")


class Migration(migrations.Migration):
    dependencies = [("question_bank", "0009_writing_models")]

    # Reversing would discard examples transferred from Hub.
    operations = [
        migrations.RunPython(apply_schema),
        migrations.SeparateDatabaseAndState(state_operations=[
            migrations.AddField(model_name="vocabulary", name="example_details", field=models.JSONField(null=True)),
        ]),
    ]
