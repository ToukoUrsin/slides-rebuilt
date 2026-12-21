#!/bin/sh
# linked.py (this version) against the old build (main) and this build, twice each
npm ci --no-audit --no-fund >/dev/null 2>&1
npx vite build --outDir webout >/dev/null
cp -r /tmp/hk-clone/oldsrc /tmp/old && cd /tmp/old && npm ci --no-audit --no-fund >/dev/null 2>&1 && npx vite build --outDir /tmp/oldweb >/dev/null; cd - >/dev/null
for i in 1 2; do
  echo "old run $i:"; python3 tests/e2e/linked.py /tmp/oldweb 30 /tmp/lo.json 2>&1 | grep -E "no Update|mismatches" | head -2
  echo "new run $i:"; python3 tests/e2e/linked.py webout 30 /tmp/ln.json 2>&1 | grep -E "no Update|mismatches" | head -2
done
