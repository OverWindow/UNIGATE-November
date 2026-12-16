from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('writing', '0002_evaluation_feedback_language'),
    ]

    operations = [
        migrations.AlterField(
            model_name='evaluation',
            name='feedback_language',
            field=models.CharField(choices=[('ko', '한국어'), ('en', 'English'), ('id', 'Bahasa Indonesia'), ('zh', '中文（简体）'), ('vi', 'Tiếng Việt')], default='ko', max_length=2),
        ),
    ]
