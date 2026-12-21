#!/bin/sh
# Local stand-in for the CI job: types, unit tests, build, hostile suite in Chromium.
set -e
npm ci --no-audit --no-fund >/dev/null
npx tsc --noEmit -p .
npx vitest run --reporter=dot
npx vite build --outDir webout >/dev/null
python3 tests/e2e/hostile.py webout ${1:-chromium} /tmp/hostile.json
python3 -c "import json;d=json.load(open('/tmp/hostile.json'));print('hostile', d.get('passed'), '/', d.get('total'))" || true
