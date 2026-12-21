// Copies the last full run (tests/out) into public/proof/run/ so the live /proof page can show it case by case.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const out = 'public/proof/run/';
mkdirSync(out, { recursive: true });
const read = (f) => JSON.parse(readFileSync('tests/out/' + f, 'utf8'));
const engines = ['chromium', 'webkit', 'firefox'].filter((e) => existsSync('tests/out/hostile-' + e + '.json')).map((e) => {
  const d = read('hostile-' + e + '.json'); copyFileSync('tests/out/hostile-' + e + '.json', out + 'hostile-' + e + '.json');
  return { engine: { chromium: 'Chromium', webkit: 'WebKit', firefox: 'Firefox' }[e], version: String(d.version), passed: d.passed, total: d.total, file: '/proof/run/hostile-' + e + '.json' };
});
const l = read('linked.json'); copyFileSync('tests/out/linked.json', out + 'linked.json');
const p = read('pdf.json'); copyFileSync('tests/out/pdf.json', out + 'pdf.json');
const n = JSON.parse(readFileSync('numbers.json', 'utf8'));
// the commit the run was made on (written before the run starts), else this checkout
const sha = existsSync('tests/out/run-sha.txt') ? readFileSync('tests/out/run-sha.txt', 'utf8').trim() : execSync('git rev-parse HEAD').toString().trim();
writeFileSync(out + 'summary.json', JSON.stringify({ sha, at: n.generatedAt, engines, linked: { wrong: l.mismatches, values: l.bars + (l.tableCells || 0), edits: l.edits, file: '/proof/run/linked.json' }, pdf: { within1px: p.within1px, words: p.words, file: '/proof/run/pdf.json' } }, null, 1) + '\n');
console.log('published', engines.map((e) => e.engine + ' ' + e.passed + '/' + e.total).join(', '));
