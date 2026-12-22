"""Check or restore a trusted UNIGATE custom archive into an empty test database."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

from dotenv import dotenv_values


ENV_FILE = Path(__file__).resolve().parents[1] / ".env.test"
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


def target_environment():
    values = dotenv_values(ENV_FILE, interpolate=False, encoding="utf-8-sig")
    if values.get("DJANGO_ENV") != "test":
        raise ValueError("backend/.env.test must explicitly set DJANGO_ENV=test.")
    # Do not inherit PGHOSTADDR, PGSERVICE or any application credentials.
    env = {key: os.environ[key] for key in ("PATH", "SYSTEMROOT", "HOME", "APPDATA") if key in os.environ}
    for field in ("NAME", "USER", "PASSWORD", "HOST", "PORT", "SSLMODE"):
        value = values.get(f"DB_{field}")
        if not value or not value.strip():
            raise ValueError(f"Set DB_{field} in backend/.env.test.")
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


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("dump", type=Path, help="Local file produced by backup-db.sh")
    parser.add_argument("--restore", action="store_true", help="Write to the empty test DB. Default: check only.")
    args = parser.parse_args(argv)
    try:
        if not args.dump.is_file():
            raise ValueError("Select an existing local backup file.")
        archive = str(args.dump.resolve())
        env = target_environment()
        pg_restore = ["pg_restore", "--format=custom", "--no-password"]
        toc = run([*pg_restore, "--list", archive], env, "Cannot read archive. Check the file and pg_restore version.")
        for table in REQUIRED_TABLES:
            if any(f" {kind} {table} ".encode() not in toc for kind in ("TABLE", "TABLE DATA")):
                raise ValueError("Missing required schema or table data. Select a full UNIGATE backup.")
        empty = run(
            ["psql", "-XAt", "--no-password", "--set=ON_ERROR_STOP=1", "--command", EMPTY_DATABASE],
            env, "Cannot check the target. Check network access, TLS, credentials and permissions.",
        )
        if empty.strip() != b"t":
            raise ValueError("Target is not empty. Use a new test database before starting Django.")
        if not args.restore:
            print("Archive catalog and empty test database checked. No changes made.")
            return 0
        run(
            [*pg_restore, "--dbname", env["PGDATABASE"], "--single-transaction", "--exit-on-error",
             "--no-owner", "--no-privileges", "--no-tablespaces", archive],
            env, "Restore failed. Check archive integrity, PostgreSQL version, extensions, permissions and capacity.",
        )
        print("Test database restored.")
        return 0
    except (OSError, UnicodeError):
        print("Cannot read files or run PostgreSQL tools. Check .env.test, archive, psql and pg_restore.", file=sys.stderr)
    except ValueError as error:
        print(error, file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
