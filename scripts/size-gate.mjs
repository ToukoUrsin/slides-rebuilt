// Fails when an app source file grows past the limits, and prints every file's size.
// Limits: 300 lines and 16 KB per file under src/. tests/e2e/full.sh runs it first.
import { readdirSync, readFileSync, statSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LINES = 300, MAX_KB = 16;
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|css)$/.test(name)) files.push(p);
  }
})('src');

const rows = files.map((f) => {
  const text = readFileSync(f, 'utf8');
  return { f, lines: text.split('\n').length - (text.endsWith('\n') ? 1 : 0), kb: Buffer.byteLength(text) / 1024 };
}).sort((a, b) => b.lines - a.lines);

const over = rows.filter((r) => r.lines > MAX_LINES || r.kb > MAX_KB);
const total = rows.reduce((n, r) => n + r.lines, 0);
const table = ['| file | lines | KB |', '|---|---:|---:|', ...rows.map((r) => `| ${r.f} | ${r.lines} | ${r.kb.toFixed(1)} |`)].join('\n');
const head = `${rows.length} source files, ${total} lines; limit ${MAX_LINES} lines and ${MAX_KB} KB per file; ${over.length} over.`;
console.log(head + '\n\n' + table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Source file sizes\n\n' + head + '\n\n' + table + '\n');
if (over.length) { console.error('Over the limit: ' + over.map((r) => r.f).join(', ')); process.exit(1); }
