from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('surveys', '0002_signup_survey_response'),
    ]

    operations = [
        migrations.AlterField(
            model_name='signupsurveyresponse',
            name='language',
            field=models.CharField(choices=[('ko', '한국어'), ('en', 'English'), ('id', 'Bahasa Indonesia'), ('zh', '中文（简体）'), ('vi', 'Tiếng Việt')], max_length=2),
        ),
    ]
