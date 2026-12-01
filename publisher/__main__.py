import argparse
import os
import sys
from pathlib import Path

import psycopg

from . import DEFAULT_MANIFEST, load_manifest, publish


def main():
    parser = argparse.ArgumentParser(description="Verify and publish an exercise manifest.")
    parser.add_argument("manifest", type=Path, nargs="?", default=DEFAULT_MANIFEST)
    args = parser.parse_args()
    dsn = os.environ.get("PUBLISH_DATABASE_URL")
    if not dsn:
        parser.exit(1, "Set PUBLISH_DATABASE_URL to the publisher connection string.\n")
    try:
        manifest = load_manifest(args.manifest)
        with psycopg.connect(dsn, autocommit=True) as connection:
            publish(connection, manifest)
    except (OSError, ValueError, RecursionError) as error:
        parser.exit(1, f"Manifest rejected: {error}\n")
    except psycopg.Error as error:
        # Constraint errors may include entire private fixture rows in DETAIL.
        message = error.diag.message_primary if error.sqlstate == "P0001" else "database connection or transaction failed"
        parser.exit(1, f"Publication failed: {message}\n")
    print(f"Verified publication of {manifest['slug']} version {manifest['version']}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
