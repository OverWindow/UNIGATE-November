"""Seed Rasch difficulties for TOPIK II PBT reading form 1 from the November 2026 export."""
from datetime import datetime, timezone

from django.db import migrations


SET_ID = "64c027ea-fa18-5cd3-8039-79ecde41916a"
CALIBRATED_AT = datetime.fromisoformat("2026-12-03T11:37:44+00:00")
# A newly seeded row has no live response aggregate yet.
EMPTY_LIVE_CUTOFF = datetime(1970, 1, 1, tzinfo=timezone.utc)

# Item UUID, presented-version SHA-256, centered difficulty, informative responses.
# Ordered by exam position. Item 22 no longer qualified after revision-time filtering.
SEEDS = (
    ("cf607c3e-7153-57d6-b01c-112043c2c0be", "7af3796de28ed1b52823563d0539dcd4ad86332033d15e6eedd515676754f1cc", -0.7603010120918862, 19),
    ("2dec7f8a-c68d-5651-a2c8-aab2bbb44015", "4e0a2e0977485a567150eb482540d5cc27fe9d9175aca805d562c7a0835d708e", -1.0941004939668093, 19),
    ("2c482cda-0be8-5404-8337-f153eae040d1", "e9d31a24d9c622f24aa6bfe4dd8f129005158a1c60dde653dc2d067358ff4837", -2.0039621528066287, 19),
    ("309e9bd8-aa53-5bcf-a48b-dbd7df410c5c", "27e06a9180c62071f6af181755a43a0e874cbad1ca0b7e662fc929ae8cef6d5d", -0.5809286610701627, 18),
    ("13169972-c8fe-5018-82c9-fe0165a14ef0", "07dfd3f3e7374aa34f9f34f34f5573ed57a8e051541d8daaf092a625dd7a6237", -1.37587730308241, 18),
    ("ecb87e1e-fe76-50ca-80e7-a1ac1ecf8a78", "58ec9646ff7cced9c8f76f13504788c8477d452afd8df6171d90caf2227140fc", -2.62651211728449, 17),
    ("81a2e6f3-97d4-5c29-aee9-2279b12fe24d", "3ad7d1305d2d000fcf647fcb03351d2e4cf0fb71480e5d619a28225e7e8e7e4d", -1.9113120882467476, 18),
    ("37945fd5-3ea6-5d82-9b6a-363c02dde03a", "c708961c0c63d2488bb491df4d09425dc75c4cbe6c45714a188a7bc840238a54", -0.3798794312288096, 17),
    ("a77a3db9-c3e7-5272-9640-fd90fdf4f412", "4b84504deda7ddee92145afe3bc251ad1bd627760249e85db67ba4998cdb0ceb", -0.3914525490911915, 14),
    ("d73f1b60-a512-5878-baf4-96f0e6049695", "373ed208af7f7a175c27c59e645abcad9b6bc99af54afca7d7fef36c560c71e4", -2.377440853795414, 12),
    ("de93ba26-ad80-597a-b505-42f5ded309e2", "6a8671603dc249e0cd5d527ac2d46b11f6218872550f51f7d3ea7a459f8fd79b", -0.9491907708680324, 14),
    ("77a78753-2684-59c6-ba28-69d2eae34614", "6c724caeaf23f3d913986c72b399c8b41c2f189fa35de03d241b0a36641598e9", -0.03877073940753498, 13),
    ("b631f72a-9870-57d3-bda6-0d1726d6ecca", "36c8a0104ee277a86b1413e2a64134d4d2f76b7cdddf60f885ed9eeff86749f3", -0.03877073940753463, 13),
    ("deec488f-904b-5857-be3c-cf69c14b1e69", "7fc346836f30b748850c5d5045913baeb3f9d700731164e75862d3b899989506", -0.03877073940753459, 13),
    ("49b993b1-6bfa-5f36-83ab-4ed7bad113de", "72fdff4929d93c025ab8064e942f1589c7ca096129bee602e8cab9c6bc296644", -0.8980340266736428, 12),
    ("6707ba5c-5dca-5d0f-82d0-0d8168a18aba", "82192e8ef787b75b8f3ed483ea81d57f57a2121b1030999a97f2d47765fc6949", 2.545246317780953, 13),
    ("19117966-b93e-525f-9594-639f47623c27", "848e0d8117a9027c1026275a32d29356cd3e9fbaa8c0893f6d4e24f81bc177fc", 0.5312408232500581, 13),
    ("c9bad473-55c3-5ae6-bd97-4cba5fc787a7", "5f1b5ceb2d65818ba9c69b6d0a2f285f6fd8ec867ec70f68c9e8e87113b340b0", 1.5678823591946873, 13),
    ("d7bd6b11-2d61-5981-bcfa-1b5009d5090b", "513506f260f6992386d2ecfb365cb86d89155f3ef0579126ce6e1b99f6f883f7", 1.0642150825563448, 13),
    ("20ce73d2-a8c7-5e51-8dba-f1da6c542906", "73a99ba7fde0c304b23b907b340e8bbffe435e6957f30d1ba8ea64cd3a2aa1f5", 0.07462969482049166, 11),
    ("cf9eda2a-4462-5c3c-ae99-27453966652d", "95495b2fc7de03690167bc190561f8a805ec4665d7a6f4c9849a40855a30bdba", -0.6018382630685976, 10),
    ("f1c1f648-2216-5166-a47d-3bf518d04bea", "38a9d38a6375c8878b2c450924c8ad33539c0fdcd8c844daafc5f567710d17c8", -0.16154626938817235, 12),
    ("6be17ba2-7620-5f00-874a-7caf5eff454f", "10db22a56fbeedec1f01a18a5caa17183f3f28d4ba9323f688c45abace1d1c2c", 0.07462969482049195, 11),
    ("ee6e616b-8f7e-50cc-ac71-a091ea629e8c", "512b1165f780c6c29749445913cf6e6cc0ad1cbda9c47891803be2a87f544022", 0.4656070123042934, 12),
    ("6ff78812-5f10-5e77-adff-e25980d44810", "f710f032761c847b8f14b22cf0f525510d47ee7bbf29816780d42fc10c2fa6f8", -1.2198152915875993, 13),
    ("35c9cc9d-325d-5edd-a95d-16eb1e6fc4a2", "3d2e65e4514e967f3f42ed26a483ca88fc56b0e1d58c8a05afb781608e5b9cdf", 1.5467881557835836, 12),
    ("1447a707-071d-512e-8492-41d2c0ba58d2", "c6dcf6c607cd1b78dde3ea75d2a38a158cce385f723296c2c79df6e62487e663", 0.22209561923634258, 10),
    ("6f4f3c26-828d-5f37-895a-b8f78a386a2f", "b33df39b911db6948e729a41ef138cc59b989f63c1c87ed9eb926d19a858b84a", -0.6018382630685976, 10),
    ("d310cdd0-3863-5ca3-9019-d22ac9cb618f", "702b2a7539354176591fef35937274539b9bc9ef64913b554b6ea8087a653139", -0.26257468321995825, 11),
    ("fc00847b-829f-5ec6-b678-cf7922eb8c2e", "a07d641370c59f7b2b34a446be33eb52155c623d7f67876e994e7841057c70bf", -0.03279500711779006, 10),
    ("23ed0b70-9b34-5149-a81c-4efb033e0dfc", "a8967cd6b6a544c2d1b3aaee49dc521702d34377329c6eb378d2c08595f28909", 0.586364367386428, 13),
    ("84962cb5-9b41-598f-a203-f159f21d9c61", "aa563cf7242e1ff0e1f096bc47279858f9ee262b55d549ebbe9fb4804ea73d38", -0.21712457278192518, 10),
    ("5c6ff594-8746-5603-8c3d-5c6cd46a6e80", "48f94a78589a3cc97e1d0152e7701e316d7d1b3efcdf0deee1d4ed543b1f1919", -1.200908081878632, 12),
    ("b0a9084c-5c8c-5176-95ca-16e5a05675bb", "72dab949f6418d78b572c20805e8beb5b9076c7e71c7dfac3aae245471a34630", -0.5127130631551242, 12),
    ("e5523ac6-48de-5624-9126-9f743a0f6c25", "62a2bc146f0d8095b9a0a69e917f4f74ba3e695b0e9bc91fc1c42ba8dc0753d2", 0.09309326818475061, 12),
    ("8d5f4d72-1021-5533-9cb6-e4df844b4468", "a060f5e750c3f9ee0270e59b0b481e34c5844be6cc282d752413afe88451b136", 0.6646009463687917, 12),
    ("40f3b962-6f1b-5815-b31d-a64b103b5436", "07a2700311462f10d827116a3d5d3c828feebaadd5ba2974ac54f40530434fe9", 0.09309326818475135, 12),
    ("6a794d4d-659a-5f6e-a708-3f1fb86a273a", "fa0e5d0cfe60939188385cce4cb447fbe445cfc6c7b10db2549b37375ed0971a", 1.1197117455119303, 10),
    ("25499f15-2737-5943-b9f5-66df111bc8b2", "f57fb21c8c9e357d8c2cf30ce7648b8fa2a496ed00ae4c559d474640b577d747", 1.7372165790866927, 10),
    ("ff21d655-0f7a-5d31-9aee-9628e9ad50d2", "5503019428bdf1806c2eb54f8ce274f21eb1a1933e59b439707152a18913e466", 1.7372165790866927, 10),
    ("5deca67b-5b5e-5cc2-9585-736210643e8c", "11db256ec98842dc39e5710f1c98443fcd90e40bd9823a930e1c47ec8379ccb2", 0.0930932681847511, 12),
    ("a3a36a72-ca8a-5367-b9e9-e39c699a947c", "68944b5ce587f3de7017514f37051e63a35f620ea88f058c2833f1cdd49d1a6f", -0.3444810013050944, 11),
    ("1e006414-ffaa-5e6b-a5e4-60a1f38f5da5", "18daa45dca1352862d2eb9b023ca0b965d671f560e3f5b3ef60a7b6b29225ef2", 0.6646009463687916, 12),
    ("fe4b12f4-d0e7-52ae-b087-632f436dc1f8", "94aa2b0318cb36a651255293f55530f2cf828ef1cb3220466925ca97ada27fab", 0.6646009463687911, 12),
    ("0aa34cb6-d18c-5445-b656-695271f99902", "b772e67684d8a76f99470cf76adc86dc6e829354fb69e8926206604fa997fb24", 0.1624415559483388, 11),
    ("d4851b6e-4157-5edc-a0b8-d4d6e3659c86", "f4a6c23125108202eb13d5c4f29b98800a4744545821c3d148cd490cbc44462c", 0.16244155594833903, 11),
    ("c0cd5dbf-29fc-5cd1-9c04-3516450e7d84", "d40ac24f01d7670b784bb6e0356ad94f23e96ed3af96520a8cc02872bfdd8d86", 2.318726962527939, 12),
    ("e47a4605-1161-5cb2-9fef-873fc0fabc7e", "b199147bf28cc15b3125bb4a2944dabca979372dae3f0d6543c71fc7f41698e0", 1.7668004797272925, 12),
    ("c83a4c17-340f-525c-8ab6-a934f2b55745", "ca6c481a568c3275c1495c5474aea87d424768e68fd2361157a17bacd45dc042", 0.6646009463687916, 12),
)


def lock_statistics(connection):
    # Share the live rebuild's transaction lock until the migration commits.
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(2026113001)")


def seed_difficulties(apps, schema_editor):
    from pbt.bank import BankNotReady, load_set

    connection = schema_editor.connection
    with connection.cursor() as cursor:
        cursor.execute("SELECT to_regclass('topik_bank.question_sets')")
        if cursor.fetchone()[0] is None:
            print("  Reading 1 IRT seed skipped: Hub is not installed.")
            return
    lock_statistics(connection)
    try:
        # Compare the frozen hashes with the versions actually served by this deployment.
        questions = load_set(SET_ID, "reading", "pbt")
    except BankNotReady:
        print("  Reading 1 IRT seed skipped: the target form is unavailable.")
        return
    versions = {str(q["source_item_id"]): q["snapshot"]["_itemVersion"] for q in questions}
    stats = apps.get_model("item_stats", "ItemStats").objects.using(connection.alias)
    empty = stats.filter(
        irt_model__isnull=True, irt_difficulty__isnull=True, irt_discrimination__isnull=True,
        irt_guessing__isnull=True, irt_response_count__isnull=True, irt_calibrated_at__isnull=True,
    )
    seeded = 0
    for item_id, version, difficulty, count in SEEDS:
        if versions.get(item_id) != version:
            continue
        fit = {
            "irt_model": "1PL", "irt_difficulty": difficulty,
            "irt_response_count": count, "irt_calibrated_at": CALIBRATED_AT,
        }
        _, created = stats.get_or_create(
            pk=item_id, defaults={"item_version": version, "stats_as_of": EMPTY_LIVE_CUTOFF, **fit},
        )
        if created:
            seeded += 1
        else:
            seeded += empty.filter(pk=item_id, item_version=version).update(**fit)
    print(f"  Reading 1 IRT seed: {seeded} of {len(SEEDS)} items initialized.")


def remove_difficulties(apps, schema_editor):
    connection = schema_editor.connection
    lock_statistics(connection)
    stats = apps.get_model("item_stats", "ItemStats").objects.using(connection.alias)
    original = stats.filter(
        irt_model="1PL", irt_calibrated_at=CALIBRATED_AT, irt_discrimination__isnull=True, irt_guessing__isnull=True,
    )
    # A later live fit or rate calculation can exist independently of this seed.
    for item_id, version, difficulty, count in SEEDS:
        original.filter(pk=item_id, item_version=version, irt_difficulty=difficulty, irt_response_count=count).update(
            irt_model=None, irt_difficulty=None, irt_response_count=None, irt_calibrated_at=None,
        )


class Migration(migrations.Migration):
    dependencies = [("item_stats", "0001_initial"), ("question_bank", "0004_item_audio_only")]
    operations = [migrations.RunPython(seed_difficulties, remove_difficulties)]
