from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('pbt', '0009_attempt_finalized_at'),
    ]

    operations = [
        migrations.AlterField(
            model_name='examattemptfeedback',
            name='language',
            field=models.CharField(choices=[('ko', '한국어'), ('en', 'English'), ('id', 'Bahasa Indonesia'), ('zh', '中文（简体）'), ('vi', 'Tiếng Việt')], max_length=2),
        ),
    ]
