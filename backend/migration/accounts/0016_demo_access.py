from django.conf import settings
from django.db import migrations, models

import accounts.models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0015_credit_purchase_ga_client_id"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.CreateModel(
            name="DemoAccess",
            fields=[
                ("user", models.OneToOneField(
                    on_delete=models.PROTECT, primary_key=True, related_name="demo_access",
                    serialize=False, to=settings.AUTH_USER_MODEL,
                )),
                ("label", models.CharField(max_length=100, verbose_name="발급 용도")),
                ("created_at", models.DateTimeField(auto_now_add=True, verbose_name="발급 일시")),
                ("expires_at", models.DateTimeField(default=accounts.models.demo_expiry, verbose_name="만료 일시 (한국시간)")),
            ],
            options={
                "db_table": "accounts_demo_access",
                "verbose_name": "데모 계정",
                "verbose_name_plural": "데모 계정",
            },
        ),
    ]
