// Runs the held-out cases through the engine and compares with LibreOffice's answers (src/proof/oracle.ts,
// the same code the /proof page runs in the browser).
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { check, Case, Want, OracleResult } from '../src/proof/oracle';

const cases: Case[] = JSON.parse(readFileSync(new URL('../public/proof/cases.json', import.meta.url), 'utf8'));
const expected: Record<string, Want[]> = JSON.parse(readFileSync(new URL('../public/proof/expected.json', import.meta.url), 'utf8'));

describe('held-out formula cases vs LibreOffice Calc', () => {
  const results: OracleResult[] = [];
  for (const c of cases) {
    it(c.id, () => {
      const t = Date.now();
      const r = check(c, expected[c.id]);
      expect(Date.now() - t).toBeLessThan(2000); // never hangs
      results.push(r);
      if (process.env.ORACLE_STRICT) expect(r.ok).toBe(true);
    });
  }
  it('writes the summary', () => {
    mkdirSync(new URL('./oracle/out/', import.meta.url), { recursive: true });
    const passed = results.filter((r) => r.ok).length;
    writeFileSync(new URL('./oracle/out/results.json', import.meta.url), JSON.stringify({ passed, total: results.length, failures: results.filter((r) => !r.ok) }, null, 1));
    expect(results.length).toBe(cases.length);
  });
});
