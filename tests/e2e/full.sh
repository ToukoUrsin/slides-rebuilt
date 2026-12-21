#!/bin/sh
# Every check on one commit: types, unit tests and the LibreOffice oracle, the hostile-edit suite in three engines,
# the linked chart, the benchmark, then the dossier PDF exported from the build that shows these numbers and
# measured word by word. Writes numbers.json, dossier.pdf and tests/out/*.json.
set -e
command -v pdftotext > /dev/null || { (apt-get update -qq && apt-get install -y -qq poppler-utils) > /dev/null 2>&1 || (sudo apt-get update -qq && sudo apt-get install -y -qq poppler-utils) > /dev/null 2>&1; }
npm ci --no-audit --no-fund > /dev/null 2>&1
python3 -m playwright install --with-deps webkit firefox > /tmp/pw-install.log 2>&1 || { tail -5 /tmp/pw-install.log; exit 1; }
mkdir -p tests/out
if [ -z "$PDF_ONLY" ]; then
npx tsc --noEmit -p .
npx vitest run --reporter=dot --reporter=json --outputFile.json=tests/out/vitest.json | tail -4
node scripts/size-gate.mjs | head -1
npx vite build --outDir webout > /dev/null
rm -f tests/out/hostile-*.json tests/out/linked.json tests/out/pdf.json
for e in chromium webkit firefox; do
  python3 tests/e2e/hostile.py webout $e tests/out/hostile-$e.json > tests/out/hostile-$e.log 2>&1 || echo "hostile $e: exit $?"
  [ -f tests/out/hostile-$e.json ] || { echo "hostile $e did not run:"; tail -8 tests/out/hostile-$e.log; exit 1; }
  python3 -c "import json;d=json.load(open('tests/out/hostile-$e.json'));print('hostile', d['engine'], d['version'], d['passed'], '/', d['total'], [r['case']+': '+r['note'] for r in d['results'] if not r['ok'] and not r['skip']])"
done
python3 tests/e2e/linked.py webout 30 tests/out/linked.json > /dev/null
python3 -c "import json;d=json.load(open('tests/out/linked.json'));print('linked', d['mismatches'], 'wrong of', d['bars']+d.get('tableCells',0))"
BENCH=1 npx vitest run tests/bench.test.ts > /dev/null
fi
for round in 1 2 3; do
  npx vite build --outDir webout > /dev/null
  python3 tests/e2e/pdf.py webout dossier.pdf tests/out/pdf.json > /dev/null
  before=$(python3 -c "import json;print(json.load(open('numbers.json'))['slides'].get('pdf'))")
  python3 tests/e2e/fold.py > /dev/null
  after=$(python3 -c "import json;print(json.load(open('numbers.json'))['slides'].get('pdf'))")
  echo "pdf round $round: $after"
  [ "$before" = "$after" ] && break
done
rm -rf webout
python3 -c "import json;n=json.load(open('numbers.json'));print(json.dumps({k:n[k] for k in ['tests','oracle','speedup','mismatches','slides']}))"
