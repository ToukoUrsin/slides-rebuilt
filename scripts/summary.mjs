// Prints numbers.json as the table shown on the CI run page.
import { readFileSync } from 'node:fs';
const n = JSON.parse(readFileSync('numbers.json', 'utf8'));
const s = n.slides ?? {};
const k = (x) => x.toLocaleString('en-US');
const rows = [
  ['Unit and engine tests', `${n.tests.passed} pass, ${n.tests.failed} fail`],
  ['Formula cases vs LibreOffice', `${n.oracle.matched}/${n.oracle.cases}`],
  ['Incremental vs full recalculation', `${n.incremental.medianMs} ms vs ${n.full.medianMs} ms (${n.speedup.median}x), ${n.mismatches} mismatches over ${n.edits} edits`],
  s.suite && ['Hostile-edit suite', `${s.suite.passed}/${s.suite.total} runs pass, ${s.suite.cases} cases in ${s.suite.engines.join(', ')}`],
  s.pdf && ['PDF words within 1 px of the editor', `${k(s.pdf.within1px)} of ${k(s.pdf.words)}`],
  s.linked && ['Linked chart and table', `${s.linked.mismatches} wrong of ${k(s.linked.bars + s.linked.tableCells)} values after ${s.linked.edits} edits`],
].filter(Boolean);
console.log('### Numbers measured on this commit\n\n| check | result |\n|---|---|\n' + rows.map(([a, b]) => `| ${a} | ${b} |`).join('\n') + `\n\nRunner: ${n.machine.cpu}, ${n.machine.cores} cores, Node ${n.machine.node}.`);
