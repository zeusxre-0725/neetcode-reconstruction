#!/bin/bash
# Run in a clean throwaway Linux x86_64 builder matching the guest host.
set -euo pipefail
: "${1:?Usage: deploy/guest/build.sh NEW_OUTPUT_DIRECTORY}"
cd "$(git rev-parse --show-toplevel)"
[[ -z $(git status --porcelain) ]] || { echo "Build a clean commit" >&2; exit 1; }
[[ ! -v FIELDWORK_MOCK ]] || { echo "Unset FIELDWORK_MOCK" >&2; exit 1; }
[[ $(uname -sm) == 'Linux x86_64' ]]
python3 -c 'import sys; assert sys.version_info[:2] == (3,12)'
node -e 'const [a,b] = process.versions.node.split(".").map(Number); if (a < 22 || (a === 22 && b < 20)) process.exit(1)'
sha=$(git rev-parse HEAD)
mkdir "$1"
out=$(realpath "$1")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/src" "$scratch/release/web/lib" "$scratch/release/api"
git archive "$sha" web catalog_api requirements.txt deploy/guest | tar -xC "$scratch/src"
cd "$scratch/src"
r=$scratch/release
export NEXT_TELEMETRY_DISABLED=1
unset NODE_ENV API_INTERNAL_URL
(
    cd web
    npm ci --no-audit --no-fund
    npm run lint
    npm test
    npm run test:artifacts -- --build
    npm run typecheck
    python3 tests/browser/production.py
    cmp public/monaco/purify.es.mjs node_modules/dompurify/dist/purify.es.mjs
    cp package{,-lock}.json next.config.mjs "$r/web/"
    cp lib/upstream.ts "$r/web/lib/"
    tar --exclude='.next/cache' --exclude='.next/types' --exclude='.next/trace*' \
        --exclude='.next/diagnostics' -cf - .next public | tar -xf - -C "$r/web"
    cd "$r/web"
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund
    cmp public/monaco/purify.es.mjs node_modules/dompurify/dist/purify.es.mjs
    test ! -e node_modules/typescript
)
cp -r catalog_api deploy/guest/guest_api.py "$r/api/"
python3 -m pip download --only-binary=:all: --require-hashes -r deploy/guest/runtime.lock -d "$scratch/wheels"
python3 -m pip install --dry-run --ignore-installed --no-index --find-links "$scratch/wheels" -r requirements.txt
python3 -m pip install --no-compile --no-index --find-links "$scratch/wheels" --target "$r/api/packages" \
    --require-hashes -r deploy/guest/runtime.lock
# No tools, virtualenv entry points, private fixtures or publishing credentials in the runtime.
rm -rf -- "$r/api/packages/bin"
cp -r deploy/guest/{nginx.conf,systemd,check.py} "$r/"
(
    echo "$sha"
    node -v
    npm -v
    python3 -V
    cat "$r/web/.next/BUILD_ID"
    echo
    sha256sum web/package-lock.json deploy/guest/runtime.lock web/public/monaco/purify.es.mjs
) > "$r/RELEASE"
# Release is credential-free. Separate non-root service users need read access.
chmod -R a+rX,go-w "$r"
cd "$out"
tar --owner=0 --group=0 -C "$r" -czf "$sha.tar.gz" .
sha256sum "$sha.tar.gz" > "$sha.tar.gz.sha256"
