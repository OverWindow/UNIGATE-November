from contextlib import redirect_stderr, redirect_stdout
import io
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
