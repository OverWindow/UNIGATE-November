from contextlib import redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from deploy import restore_test_db as restore


SETTINGS = """DJANGO_ENV=test
DB_HOST=target.example.test
DB_PORT=5432
DB_NAME=fixture
DB_USER=operator
DB_PASSWORD='synthetic-${LITERAL}'
DB_SSLMODE=require
"""
TABLES = ("public django_migrations", "public auth_user", "public pbt_attempts", "topik_bank items")
CATALOG = b"".join(
    f"1; 0 1 {kind} {table} owner\n".encode() for table in TABLES for kind in ("TABLE", "TABLE DATA")
)


class RestoreTestDatabaseTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.config = Path(directory.name) / ".env.test"
        self.config.write_text(SETTINGS, encoding="utf-8-sig")
        self.dump = Path(directory.name) / "full backup.dump"
        self.dump.touch()
        self.enterContext(patch.object(restore, "ENV_FILE", self.config))
        self.run = self.enterContext(patch("subprocess.run"))
        self.run.side_effect = [self.result(CATALOG), self.result(b"t\r\n"), self.result(b"")]

    @staticmethod
    def result(output, code=0):
        return subprocess.CompletedProcess([], code, stdout=output, stderr=b"private server error")

    def invoke(self, *options):
        stream = io.StringIO()
        with redirect_stdout(stream), redirect_stderr(stream):
            status = restore.main([str(self.dump), *options])
        for private in ("synthetic-", "private server error", "target.example.test", "owner"):
            self.assertNotIn(private, stream.getvalue())
        return status

    def test_default_checks_only_and_ignores_process_connection_settings(self):
        with patch.dict(os.environ, {"PGHOSTADDR": "192.0.2.1", "PGSERVICE": "other", "DB_HOST": "other",
                                    "PGDATABASE": "other", "PGPASSWORD": "other", "LITERAL": "expanded"}):
            self.assertEqual(self.invoke(), 0)
        catalog, check = self.run.call_args_list
        self.assertIn("--list", catalog.args[0])
        self.assertEqual(check.args[0][0], "psql")
        self.assertIn("-XAt", check.args[0])
        env = check.kwargs["env"]
        self.assertEqual((env["PGHOST"], env["PGDATABASE"]), ("target.example.test", "fixture"))
        self.assertEqual(env["PGPASSWORD"], "synthetic-${LITERAL}")
        self.assertFalse({"PGHOSTADDR", "PGSERVICE", "DB_HOST"} & env.keys())

    def test_restore_checks_again_then_restores_the_entire_archive_atomically(self):
        self.assertEqual(self.invoke("--restore"), 0)
        catalog, check, write = self.run.call_args_list
        command = write.args[0]
        self.assertEqual(command[0], "pg_restore")
        self.assertEqual(command[-1], str(self.dump.resolve()))
        self.assertEqual(command[command.index("--dbname") + 1], check.kwargs["env"]["PGDATABASE"])
        self.assertEqual(check.kwargs["env"], write.kwargs["env"])
        for option in ("--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges"):
            self.assertIn(option, command)
        self.assertFalse({"--clean", "--create", "--schema", "--table", "--data-only"} & set(command))
        for call in (catalog, check, write):
            self.assertIn("--no-password", call.args[0])
            self.assertNotIn("synthetic-", " ".join(call.args[0]))
            self.assertEqual(call.kwargs["stderr"], subprocess.DEVNULL)

    def test_invalid_or_missing_file_cannot_fall_back_to_other_credentials(self):
        self.config.unlink()
        with patch.dict(os.environ, {"DJANGO_ENV": "test", "DB_HOST": "other"}):
            self.assertEqual(self.invoke("--restore"), 1)
            for extra in ("DJANGO_ENV=production", "DB_HOST=", "DB_HOST=/tmp", "DB_HOST=one,two",
                          "DB_PORT=5432,5433", "DB_PORT=0", "DB_PORT=65536", "DB_SSLMODE=disable",
                          "DB_NAME=host=other", "DB_NAME=postgresql://other/fixture"):
                with self.subTest(extra=extra):
                    self.config.write_text(SETTINGS + extra, encoding="utf-8")
                    self.assertEqual(self.invoke("--restore"), 1)
        self.run.assert_not_called()

    def test_rejects_incomplete_backup_before_connecting(self):
        for result in (self.result(b"private server error", 1), self.result(CATALOG.split(b"TABLE DATA topik_bank")[0])):
            self.run.reset_mock()
            self.run.side_effect = [result]
            self.assertEqual(self.invoke("--restore"), 1)
            self.run.assert_called_once()

    def test_nonempty_or_unreachable_database_never_reaches_restore(self):
        for result in (self.result(b"f\n"), self.result(b""), self.result(b"private server error", 1)):
            self.run.reset_mock()
            self.run.side_effect = [self.result(CATALOG), result]
            self.assertEqual(self.invoke("--restore"), 1)
            self.assertEqual(self.run.call_count, 2)

    def test_restore_failure_or_missing_tools_reports_failure_without_details(self):
        self.run.side_effect = [self.result(CATALOG), self.result(b"t"), self.result(b"private server error", 1)]
        self.assertEqual(self.invoke("--restore"), 1)
        self.run.side_effect = FileNotFoundError("private server error")
        self.assertEqual(self.invoke("--restore"), 1)


class RestoreLatestS3Tests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {
            "DJANGO_ENV": "test", "DB_HOST": "postgres.railway.internal", "DB_PORT": "5432",
            "DB_NAME": "fixture", "DB_USER": "operator", "DB_PASSWORD": "synthetic-password",
            "DB_SSLMODE": "require", "DB_BACKUP_S3_BUCKET": "fixture-bucket",
            "AWS_DEFAULT_REGION": "ap-northeast-2", "AWS_ACCESS_KEY_ID": "synthetic-access",
            "AWS_SECRET_ACCESS_KEY": "synthetic-secret", "AWS_SESSION_TOKEN": "synthetic-token",
        }, clear=True))
        self.enterContext(patch.object(restore, "dotenv_values", side_effect=AssertionError("Unexpected file access")))
        self.run = self.enterContext(patch("subprocess.run", side_effect=self.command))
        self.reset = self.enterContext(patch.object(restore, "reset_database"))
        self.daily = {"Key": "unigate/prod/daily/2026/12/21/database.dump",
                      "LastModified": "2026-12-21T18:00:00Z", "ETag": '"daily"', "Size": 8}
        self.manual = {"Key": "unigate/prod/manual/2026/12/22/010000-12345678-1234-4234-9234-123456789abc.dump",
                       "LastModified": "2026-12-21T16:00:00Z", "ETag": '"manual"', "Size": 8}
        self.objects = [self.daily, self.manual]
        self.failure = None
        self.download = None
        self.writes = []

    def command(self, args, *, env, **kwargs):
        self.assertNotIn("synthetic-", " ".join(map(str, args)))
        if args[0] == "aws":
            self.assertEqual(args[1], "s3api")
            self.assertFalse(any(key.startswith(("DB_", "PG")) for key in env))
            self.assertEqual(env.get("AWS_SESSION_TOKEN"), os.environ.get("AWS_SESSION_TOKEN"))
            self.assertEqual(args[args.index("--bucket") + 1], "fixture-bucket")
            operation = args[2]
            if operation == "list-objects-v2":
                self.assertNotIn("--no-paginate", args)
                prefix = os.environ.get("DB_BACKUP_S3_PREFIX", "unigate/prod")
                self.assertEqual(args[args.index("--prefix") + 1], prefix + "/")
                output = json.dumps({"Contents": self.objects}).encode()
            else:
                self.assertEqual(operation, "get-object")
                self.download = Path(args[-1])
                self.download.write_bytes(b"PGDMP123")
                output = b"{}"
        else:
            self.assertFalse(any(key.startswith("AWS_") for key in env))
            self.assertEqual(env["PGHOST"], "postgres.railway.internal")
            if args[0] == "psql":
                operation = "check"
                occupied = self.failure == "nonempty" or (self.failure == "changed" and self.download is not None)
                output = b"f" if occupied else b"t"
            else:
                self.assertEqual(args[0], "pg_restore")
                self.assertEqual(Path(args[-1]), self.download)
                self.assertTrue(self.download.is_file())
                operation = "catalog" if "--list" in args else "restore"
                if operation == "restore":
                    self.writes.append(args)
                output = CATALOG
        return subprocess.CompletedProcess(args, int(operation == self.failure), stdout=output, stderr=b"private error")

    def invoke(self, *options):
        output = io.StringIO()
        with redirect_stdout(output), redirect_stderr(output):
            status = restore.main(["--latest-s3", *options])
        for private in ("synthetic-", "private error", "postgres.railway.internal", "owner"):
            self.assertNotIn(private, output.getvalue())
        if self.download:
            self.assertFalse(self.download.exists())
        return status

    def assert_downloaded(self, expected):
        listed, downloaded = [call.args[0] for call in self.run.call_args_list if call.args[0][0] == "aws"]
        self.assertEqual(listed[2], "list-objects-v2")
        self.assertEqual(downloaded[downloaded.index("--key") + 1], expected["Key"])
        self.assertEqual(downloaded[downloaded.index("--if-match") + 1], expected["ETag"])

    def test_check_uses_upload_time_and_ignores_unrelated_malformed_and_empty_objects(self):
        later = self.daily | {"LastModified": "2026-12-22T18:00:00Z"}
        self.objects.extend([
            later | {"Key": "unigate/prod/other/2026/12/22/database.dump"},
            later | {"Key": "unigate/prod/manual/2026/12/22/wrong.dump"},
            later | {"Key": "unigate/prod/daily/2026/12/22/database.dump", "Size": 0},
        ])
        self.assertEqual(self.invoke(), 0)
        self.assert_downloaded(self.daily)
        self.assertTrue(any(call.args[0][0] == "psql" for call in self.run.call_args_list))
        self.assertFalse(self.writes)

    def test_restore_latest_manual_with_custom_prefix_and_no_session_token(self):
        del os.environ["AWS_SESSION_TOKEN"]
        os.environ["DB_BACKUP_S3_PREFIX"] = "custom/path"
        for entry in self.objects:
            entry["Key"] = entry["Key"].replace("unigate/prod", "custom/path")
        self.manual["LastModified"] = "2026-12-22T03:00:00Z"
        self.assertEqual(self.invoke("--restore"), 0)
        self.assert_downloaded(self.manual)
        (write,) = self.writes
        self.assertIn("--single-transaction", write)
        self.assertNotIn("--clean", write)

    def test_invalid_process_configuration_never_uses_local_credentials(self):
        for field, value in (("DJANGO_ENV", "production"), ("DB_HOST", "public.example.test"),
                             ("DB_HOST", "pg.railway.internal.example.test"), ("DB_PASSWORD", ""),
                             ("DB_SSLMODE", "disable")):
            with self.subTest(field=field, value=value), patch.dict(os.environ, {field: value}):
                self.assertEqual(self.invoke("--restore"), 1)
                self.run.assert_not_called()

    def test_missing_aws_credentials_stop_before_using_aws(self):
        del os.environ["AWS_SECRET_ACCESS_KEY"]
        self.assertEqual(self.invoke("--restore"), 1)
        self.assertTrue(all(call.args[0][0] == "psql" for call in self.run.call_args_list))

    def test_no_backup_never_writes(self):
        self.objects.clear()
        self.assertEqual(self.invoke("--restore"), 1)
        self.assertIsNone(self.download)
        self.assertFalse(self.writes)

    def test_short_download_does_not_try_an_older_backup(self):
        self.daily["Size"] += 1
        self.assertEqual(self.invoke("--restore"), 1)
        self.assert_downloaded(self.daily)
        self.assertFalse(self.writes)

    def test_checks_empty_before_download_and_again_before_restore(self):
        self.failure = "nonempty"
        self.assertEqual(self.invoke("--restore"), 1)
        self.assertIsNone(self.download)
        self.failure = "changed"
        self.assertEqual(self.invoke("--restore"), 1)
        self.assertIsNotNone(self.download)
        self.assertFalse(self.writes)

    def test_failures_clean_up_partial_downloads_and_stop_restore(self):
        for failure in ("list-objects-v2", "get-object", "catalog", "restore"):
            with self.subTest(failure=failure):
                self.failure = failure
                self.download = None
                self.writes.clear()
                self.assertEqual(self.invoke("--restore"), 1)
                self.assertEqual(len(self.writes), int(failure == "restore"))

    def test_reset_uses_current_backend_database_without_extra_configuration(self):
        os.environ.update(DB_HOST="qa.railway.internal", DB_PORT="6432", DB_NAME="qa_fixture")
        self.failure = "nonempty"
        self.assertEqual(self.invoke("--reset", "--restore"), 0)
        self.assert_downloaded(self.daily)
        self.assertFalse(any(call.args[0][0] == "psql" for call in self.run.call_args_list))
        self.reset.assert_called_once()
        archive, env = self.reset.call_args.args
        self.assertEqual(Path(archive), self.download)
        self.assertEqual((env["PGHOST"], env["PGPORT"], env["PGDATABASE"]), ("qa.railway.internal", "6432", "qa_fixture"))
        self.assertFalse(self.writes)

    def test_reset_requires_both_latest_s3_and_restore(self):
        for args in (["--reset"], ["--latest-s3", "--reset"], ["local.dump", "--reset", "--restore"]):
            with self.subTest(args=args), redirect_stderr(io.StringIO()):
                try:
                    self.assertEqual(restore.main(args), 1)
                except SystemExit as error:
                    self.assertEqual(error.code, 2)
        self.run.assert_not_called()
        self.reset.assert_not_called()

    def test_reset_requires_explicit_test_environment_before_any_access(self):
        for value in (None, "", "development", "production", "staging", "TEST", "test "):
            with self.subTest(value=value), patch.dict(os.environ):
                if value is None:
                    del os.environ["DJANGO_ENV"]
                else:
                    os.environ["DJANGO_ENV"] = value
                self.assertEqual(self.invoke("--reset", "--restore"), 1)
        self.run.assert_not_called()
        self.reset.assert_not_called()

    def test_reset_checks_private_target_and_disabled_schedules_before_any_access(self):
        for field, value in (("DB_HOST", "public.example.test"), ("DB_NAME", ""),
                             ("PGHOSTADDR", "192.0.2.1"), ("PGSERVICE", "other"),
                             ("DB_SSLMODE", "disable"), ("DB_BACKUP_SCHEDULE_ENABLED", "1"),
                             ("ITEM_STATS_SCHEDULE_ENABLED", "1")):
            with self.subTest(field=field, value=value), patch.dict(os.environ, {field: value}):
                self.assertEqual(self.invoke("--reset", "--restore"), 1)
        self.run.assert_not_called()
        self.reset.assert_not_called()

    def test_reset_rejects_system_databases_even_if_explicitly_configured(self):
        for name in ("postgres", "template0", "template1"):
            with self.subTest(name=name), patch.dict(os.environ, DB_NAME=name):
                self.assertEqual(self.invoke("--reset", "--restore"), 1)
        self.run.assert_not_called()
        self.reset.assert_not_called()

    def test_reset_download_failure_leaves_database_alone(self):
        self.failure = "get-object"
        self.assertEqual(self.invoke("--reset", "--restore"), 1)
        self.assert_downloaded(self.daily)
        self.reset.assert_not_called()
        self.assertFalse(self.writes)

    def test_prepare_only_restores_migrates_and_validates_the_new_database(self):
        os.environ.update(PGHOSTADDR="192.0.2.1", PGSERVICE="other", PGDATABASE="other",
                          DJANGO_SECRET_KEY="synthetic-test", DJANGO_ALLOWED_HOSTS="api.example.test",
                          TOPIQ_PUBLIC_URL="https://app.example.test")
        env = restore.target_environment(os.environ) | {"PGDATABASE": "new_fixture"}
        with patch.object(restore, "restore_archive") as load, patch.object(restore, "run", return_value=b"t\n") as run:
            restore.prepare_database("fixture.dump", env)
        load.assert_called_once_with("fixture.dump", env, True)
        migrate, validate = run.call_args_list
        command, settings = migrate.args[:2]
        self.assertEqual([Path(arg).name for arg in command[-3:]], ["manage.py", "migrate", "--noinput"])
        self.assertNotIn("synthetic-", " ".join(map(str, command)))
        self.assertEqual(settings["DB_NAME"], "new_fixture")
        self.assertEqual(settings["DJANGO_ENV"], "test")
        self.assertEqual(settings["PYTHON_DOTENV_DISABLED"], "1")
        self.assertFalse(any(key.startswith("AWS_") for key in settings))
        self.assertFalse({"PGHOSTADDR", "PGSERVICE"} & settings.keys())
        self.assertEqual(validate.args[0][0], "psql")
        self.assertEqual(validate.args[1]["PGDATABASE"], "new_fixture")


class ResetSwapTests(unittest.TestCase):
    def setUp(self):
        self.env = {"PGDATABASE": "fixture", "PGHOST": "pg.railway.internal", "PGPORT": "5432",
                    "PGUSER": "operator", "PGPASSWORD": "synthetic-password", "PGSSLMODE": "require"}
        connect = self.enterContext(patch.object(restore.psycopg, "connect"))
        self.admin = connect.return_value.__enter__.return_value
        self.fetch = self.admin.execute.return_value.fetchone
        self.fetch.side_effect = [(True,), (50,), None, (50,)]
        self.run = self.enterContext(patch.object(restore, "run"))
        self.prepare = self.enterContext(patch.object(restore, "prepare_database"))

    def test_success_removes_only_the_retired_database(self):
        restore.reset_database("synthetic.dump", self.env)
        create, drop = [call.args[0] for call in self.run.call_args_list]
        self.assertEqual((create[0], drop[0]), ("createdb", "dropdb"))
        self.assertTrue(create[-1].startswith("unigate_load_"))
        self.assertEqual(self.prepare.call_args.args[1]["PGDATABASE"], create[-1])
        self.assertTrue(drop[-1].startswith("unigate_old_"))
        self.admin.transaction.assert_called_once()

    def test_failed_swap_only_cleans_up_the_staging_database(self):
        for result in ([(True,), (50,), (1,)], [(True,), (50,), None, (51,)]):
            with self.subTest(result=result):
                self.run.reset_mock()
                self.fetch.side_effect = result
                with self.assertRaises(ValueError):
                    restore.reset_database("synthetic.dump", self.env)
                create, drop = [call.args[0] for call in self.run.call_args_list]
                self.assertEqual(drop[0], "dropdb")
                self.assertTrue(create[-1].startswith("unigate_load_"))
                self.assertEqual(drop[-1], create[-1])

    def test_competing_reset_or_wrong_owner_never_creates_or_drops_a_database(self):
        for result in ([(False,)], [(True,), None]):
            self.fetch.side_effect = result
            with self.assertRaises(ValueError):
                restore.reset_database("synthetic.dump", self.env)
        self.run.assert_not_called()
        self.prepare.assert_not_called()
