"""Check, restore or explicitly replace a test database from a trusted UNIGATE backup."""

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

import psycopg
from psycopg import sql
from dotenv import dotenv_values


ENV_FILE = Path(__file__).resolve().parents[1] / ".env.test"
BACKUP_KEY = re.compile(
    r"daily/\d{4}/\d{2}/\d{2}/database\.dump"
    r"|manual/\d{4}/\d{2}/\d{2}/\d{6}-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.dump"
)
REQUIRED_TABLES = ("public django_migrations", "public auth_user", "public pbt_attempts", "topik_bank items")
EMPTY_DATABASE = """
SELECT NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_namespace n
    LEFT JOIN pg_catalog.pg_depend d
        ON d.refclassid = 'pg_catalog.pg_namespace'::regclass AND d.refobjid = n.oid
    WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
      AND (n.nspname <> 'public' OR d.objid IS NOT NULL)
) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_largeobject_metadata);
"""


def target_environment(values):
    if values.get("DJANGO_ENV") != "test":
        raise ValueError("The restore target must explicitly set DJANGO_ENV=test.")
    # Do not inherit PGHOSTADDR, PGSERVICE or any application credentials.
    env = {key: os.environ[key] for key in ("PATH", "SYSTEMROOT", "HOME", "APPDATA") if key in os.environ}
    for field in ("NAME", "USER", "PASSWORD", "HOST", "PORT", "SSLMODE"):
        value = values.get(f"DB_{field}")
        if not value or not value.strip():
            raise ValueError(f"Set DB_{field} for the test database.")
        env["PGDATABASE" if field == "NAME" else f"PG{field}"] = value
    # libpq can interpret a database name as a connection string.
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", env["PGDATABASE"]):
        raise ValueError("DB_NAME must be a plain database name.")
    if not re.fullmatch(r"[A-Za-z0-9_.:-]+", env["PGHOST"]):
        raise ValueError("Specify one TCP host in DB_HOST.")
    if not re.fullmatch(r"[0-9]{1,5}", env["PGPORT"]) or not 1 <= int(env["PGPORT"]) <= 65535:
        raise ValueError("Specify one DB_PORT between 1 and 65535.")
    if env["PGSSLMODE"] not in {"require", "verify-ca", "verify-full"}:
        raise ValueError("The test database connection requires TLS.")
    env["PGCONNECT_TIMEOUT"] = "10"
    return env


def run(args, env, message):
    # Server errors may contain row data or connection details.
    result = subprocess.run(args, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    if result.returncode:
        raise ValueError(message)
    return result.stdout


def download_latest(archive):
    bucket = os.environ.get("DB_BACKUP_S3_BUCKET", "")
    prefix = (os.environ.get("DB_BACKUP_S3_PREFIX") or "unigate/prod").rstrip("/") + "/"
    if not bucket or prefix.startswith("/") or not prefix.isprintable():
        raise ValueError("Set a valid DB_BACKUP_S3_BUCKET and DB_BACKUP_S3_PREFIX.")
    # Pass only the restore service's read credentials to the AWS CLI.
    env = {key: os.environ[key] for key in ("PATH", "SYSTEMROOT", "AWS_SESSION_TOKEN") if key in os.environ}
    env["AWS_PAGER"] = ""
    for key in ("AWS_DEFAULT_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"):
        if not os.environ.get(key):
            raise ValueError(f"Set {key} for S3 backup access.")
        env[key] = os.environ[key]
    # JSON output combines all pages. Object names alone do not order daily and manual backups.
    listing = run(
        ["aws", "s3api", "list-objects-v2", "--bucket", bucket, "--prefix", prefix, "--output", "json"],
        env, "Cannot list backups. Check S3 region, prefix and read permissions.",
    )
    try:
        candidates = (
            obj for obj in json.loads(listing).get("Contents", [])
            if obj["Size"] > 0 and obj["Key"].startswith(prefix)
            and BACKUP_KEY.fullmatch(obj["Key"][len(prefix):])
        )
        latest = max(candidates, key=lambda obj: (datetime.fromisoformat(obj["LastModified"]), obj["Key"]))
        etag = latest["ETag"]
    except (AttributeError, KeyError, TypeError, ValueError):
        raise ValueError("No matching non-empty backup or invalid S3 listing.") from None
    if not etag:
        raise ValueError("Cannot verify the selected S3 object.")
    print("Selected S3 backup modified at", latest["LastModified"], flush=True)
    run(
        ["aws", "s3api", "get-object", "--bucket", bucket, "--key", latest["Key"],
         "--if-match", etag, str(archive)],
        env, "Cannot download the selected backup. Check object changes, permissions and temporary disk space.",
    )
    if archive.stat().st_size != latest["Size"]:
        raise ValueError("Downloaded backup size does not match S3.")


def database_check(env, query):
    result = run(
        ["psql", "-XAt", "--no-password", "--set=ON_ERROR_STOP=1", "--command", query],
        env, "Cannot check the target. Check network access, TLS, credentials and permissions.",
    )
    return result.strip() == b"t"


def check_empty(env):
    if not database_check(env, EMPTY_DATABASE):
        raise ValueError("Target is not empty. Use a new test database before starting Django.")


def restore_archive(archive, env, restore):
    pg_restore = ["pg_restore", "--format=custom", "--no-password"]
    toc = run([*pg_restore, "--list", archive], env, "Cannot read archive. Check the file and pg_restore version.")
    for table in REQUIRED_TABLES:
        if any(f" {kind} {table} ".encode() not in toc for kind in ("TABLE", "TABLE DATA")):
            raise ValueError("Missing required schema or table data. Select a full UNIGATE backup.")
    check_empty(env)
    if restore:
        run(
            [*pg_restore, "--dbname", env["PGDATABASE"], "--single-transaction", "--exit-on-error",
             "--no-owner", "--no-privileges", "--no-tablespaces", archive],
            env, "Restore failed. Check archive integrity, PostgreSQL version, extensions, permissions and capacity.",
        )


def check_reset_target(env):
    name = env["PGDATABASE"]
    if name.lower() in {"postgres", "template0", "template1"} or len(name) > 63:
        raise ValueError("Use a dedicated application database for reset.")
    if any(os.environ.get(key) == "1" for key in ("DB_BACKUP_SCHEDULE_ENABLED", "ITEM_STATS_SCHEDULE_ENABLED")):
        raise ValueError("Disable both scheduled jobs before reset.")
    if os.environ.get("PGSERVICE") or os.environ.get("PGHOSTADDR"):
        raise ValueError("Remove libpq connection overrides before reset.")


def prepare_database(archive, env):
    restore_archive(archive, env, True)
    # The running web process will not run start.sh again after the swap.
    process = {k: os.environ[k] for k in ("PATH", "SYSTEMROOT", "DJANGO_SECRET_KEY",
               "DJANGO_ALLOWED_HOSTS", "TOPIQ_PUBLIC_URL") if k in os.environ}
    process.update(DJANGO_ENV="test", PYTHON_DOTENV_DISABLED="1", DB_NAME=env["PGDATABASE"])
    for field in ("USER", "PASSWORD", "HOST", "PORT", "SSLMODE"):
        process[f"DB_{field}"] = env[f"PG{field}"]
    run(
        [sys.executable, str(ENV_FILE.parent / "manage.py"), "migrate", "--noinput"],
        process, "Migration failed on the temporary database.",
    )
    if not database_check(env, """
        SELECT EXISTS (SELECT 1 FROM public.django_migrations)
           AND to_regclass('public.auth_user') IS NOT NULL
           AND to_regclass('public.survey_responses') IS NOT NULL
           AND to_regclass('public.pbt_attempts') IS NOT NULL
           AND to_regclass('topik_bank.items') IS NOT NULL;
    """):
        raise ValueError("Restored database failed validation.")


def reset_database(archive, env):
    target = env["PGDATABASE"]
    suffix = uuid4().hex
    staged, retired = "unigate_load_" + suffix, "unigate_old_" + suffix
    with psycopg.connect(
        dbname="postgres", host=env["PGHOST"], port=env["PGPORT"], user=env["PGUSER"],
        password=env["PGPASSWORD"], sslmode=env["PGSSLMODE"], connect_timeout=10,
        options="-c search_path=pg_catalog -c lock_timeout=5s", autocommit=True,
    ) as admin:
        if not admin.execute("SELECT pg_try_advisory_lock(hashtextextended(%s, 0))", (target,)).fetchone()[0]:
            raise ValueError("Another reset is running.")
        original = admin.execute(
            "SELECT oid FROM pg_database WHERE datname = %s AND datdba = current_user::regrole "
            "AND NOT datistemplate AND datallowconn", (target,),
        ).fetchone()
        if not original:
            raise ValueError("The test DB must exist and be owned by the connected user.")
        run(
            ["createdb", "--no-password", "--maintenance-db=postgres", "--template=template0", staged],
            env, "Cannot create temporary database. Check CREATEDB permission and capacity.",
        )
        cleanup = staged
        try:
            prepare_database(archive, env | {"PGDATABASE": staged})
            # Both renames commit together. PostgreSQL also rejects a rename with active clients.
            with admin.transaction():
                if admin.execute("SELECT 1 FROM pg_stat_activity WHERE datid = %s LIMIT 1", original).fetchone():
                    raise ValueError("Test DB is in use. Pause traffic and retry.")
                rename = sql.SQL("ALTER DATABASE {} RENAME TO {}")
                admin.execute(rename.format(sql.Identifier(target), sql.Identifier(retired)))
                if admin.execute("SELECT oid FROM pg_database WHERE datname = %s", (retired,)).fetchone() != original:
                    raise ValueError("Test database changed during restore. Swap cancelled.")
                admin.execute(rename.format(sql.Identifier(staged), sql.Identifier(target)))
            cleanup = retired
        finally:
            # Never drop the configured application name, including on a lost commit response.
            try:
                run(["dropdb", "--no-password", "--maintenance-db=postgres", cleanup], env, "Cleanup failed.")
            except (OSError, ValueError):
                print("Warning: check temporary or retired databases for manual cleanup.", file=sys.stderr)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("dump", nargs="?", type=Path, help="Local file produced by backup-db.sh")
    source.add_argument("--latest-s3", action="store_true", help="Use the latest S3 backup and Railway variables.")
    parser.add_argument("--restore", action="store_true", help="Write the backup. Default: check only.")
    parser.add_argument("--reset", action="store_true", help="Replace the configured Railway DB and delete its old data (DJANGO_ENV=test only).")
    args = parser.parse_args(argv)
    if args.reset and not (args.latest_s3 and args.restore):
        parser.error("--reset requires --latest-s3 and --restore.")
    try:
        if args.latest_s3:
            env = target_environment(os.environ)
            if not env["PGHOST"].endswith(".railway.internal"):
                raise ValueError("Use the private Railway test DB host for S3 restores.")
            if args.reset:
                check_reset_target(env)
            else:
                check_empty(env)
            with TemporaryDirectory(prefix="restore-test-") as directory:
                archive = Path(directory) / "database.dump"
                download_latest(archive)
                if args.reset:
                    reset_database(str(archive), env)
                else:
                    restore_archive(str(archive), env, args.restore)
        else:
            if not args.dump.is_file():
                raise ValueError("Select an existing local backup file.")
            env = target_environment(dotenv_values(ENV_FILE, interpolate=False, encoding="utf-8-sig"))
            restore_archive(str(args.dump.resolve()), env, args.restore)
        print("Test database restored." if args.restore else "Archive catalog and empty test database checked. No changes made.")
        return 0
    except psycopg.Error:
        print("Database administration failed. Check DB state, active connections and permissions before retrying.",
              file=sys.stderr)
    except (OSError, UnicodeError):
        print("Check temporary storage, backup file and required CLI tools (psql, pg_restore, aws for S3).", file=sys.stderr)
    except ValueError as error:
        print(error, file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
