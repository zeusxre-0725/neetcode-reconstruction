import argparse
import os
import sys
from pathlib import Path

from . import DEFAULT_MANIFEST, ManifestError, _publish_verified, load_manifest, prepare_manifest


def main():
    parser = argparse.ArgumentParser(description="Verify and publish an exercise manifest.")
    parser.add_argument("manifest", type=Path, nargs="?", default=DEFAULT_MANIFEST)
    parser.add_argument("--verify", action="store_true", help="Verify locally without a database connection.")
    args = parser.parse_args()
    try:
        manifest = load_manifest(args.manifest)
        payload = prepare_manifest(manifest)
    except ManifestError as error:
        parser.exit(1, f"Manifest rejected: {error}\n")
    except OSError:
        parser.exit(1, "Cannot read manifest.\n")
    if args.verify:
        print(f"Verified {manifest['slug']} version {manifest['version']}.")
        return 0

    dsn = os.environ.get("PUBLISH_DATABASE_URL")
    if not dsn:
        parser.exit(1, "Set PUBLISH_DATABASE_URL to the publisher connection string.\n")
    import psycopg

    try:
        with psycopg.connect(dsn, autocommit=True) as connection:
            _publish_verified(connection, payload)
    except (psycopg.Error, OSError, ValueError):
        # Database diagnostics can include private case data or connection details.
        parser.exit(1, "Publication failed: database connection or transaction failed.\n")
    print(f"Verified publication of {manifest['slug']} version {manifest['version']}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
