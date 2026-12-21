#!/bin/sh
# Types and unit tests only (fast check while refactoring).
npm ci --no-audit --no-fund >/dev/null 2>&1
npx tsc --noEmit -p . && npx vitest run --reporter=dot 2>&1 | tail -15
node scripts/size-gate.mjs | head -3
