#!/bin/sh
# Run from a checkout on the idle worker, with its virtual environment active.
set -eu
cd "$(dirname "$0")/.."
: "${JUDGE_PYTHON_IMAGE:?set the approved repository digest}"
: "${JUDGE_RUNSC_SHA256:?set the approved runtime checksum}"
test "${JUDGE_DEDICATED_HOST:-}" = 1 || { echo 'Dedicated host confirmation required' >&2; exit 1; }
# Standalone runtime tests need no database or application credentials.
unset JUDGE_DATABASE_URL CATALOG_DATABASE_URL LEARNER_DATABASE_URL PUBLISH_DATABASE_URL OIDC_CLIENT_SECRET AUTH_SECRET
docker_local() { /usr/bin/docker --host unix:///var/run/docker.sock "$@"; }
cases() { docker_local ps -aq --filter label=learning.judge=case; }
baseline=$(cases)
test -z "$baseline" || { echo 'Expected an idle disposable host' >&2; exit 1; }
date -u
git rev-parse HEAD
uname -srmo
python --version
systemd --version | head -1
docker_local version --format 'Docker server {{.Server.Version}}'
printf 'Image %s\nExpected runsc SHA256 %s\n' "$JUDGE_PYTHON_IMAGE" "$JUDGE_RUNSC_SHA256"
python -m judge --verify
JUDGE_TEST_LIVE=1 python -m pytest -q -rA tests/test_execution_worker.py tests/test_judge_host.py
remaining=$(cases)
test -z "$remaining" || { echo 'Judge containers remain' >&2; exit 1; }
echo 'Dedicated-host checks passed'
