// The linked chart and table, checked against the raw CO2 file. Random countries go into Compare!B2 and C2,
// the chart and table are read the way the deck reads them (readChart, readTable), and every value is compared
// with CO2 x 1,000,000 / population computed straight from the data, not through the formula engine.
import { buildSeedFrom, Co2Data } from '../data/seed';
import { readChart, readTable } from '../slides/linked';

export const CHART = { sheet: 'Compare', range: 'A3:C29' };
export const TABLE = { sheet: 'Compare', range: 'A25:D29' };
export interface LinkedResult { edits: number; values: number; wrong: string[]; ms: number }

function rng(seed: number) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }

export async function runLinked(data: Co2Data, edits: number, seed: number, progress: (i: number) => void): Promise<LinkedResult> {
  const t0 = performance.now();
  const perPerson = new Map<string, number | null>();
  for (const [country, , year, pop, co2] of data.rows) perPerson.set(country + '|' + year, pop ? (co2 * 1e6) / pop : null);
  const countries = [...new Set(data.rows.map((r) => r[0]))];
  const doc = buildSeedFrom(data);
  const sheet = doc.wb.sheetByName('Compare')!.id;
  const rand = rng(seed);
  const wrong: string[] = [];
  let values = 0;
  const near = (shown: number | null, want: number | null | undefined) => (want == null ? shown === null : shown !== null && Math.abs(shown - want) <= 0.0051);
  for (let i = 0; i < edits; i++) {
    progress(i);
    // every tenth edit uses a name that is not in the data: the chart must show no bars, the table "no data"
    const a = i % 10 === 9 ? 'Atlantis' : countries[Math.floor(rand() * countries.length)];
    const b = countries[Math.floor(rand() * countries.length)];
    doc.wb.set([{ sheet, row: 1, col: 1, raw: a }, { sheet, row: 1, col: 2, raw: b }]);
    const chart = readChart(doc, CHART), table = readTable(doc, TABLE);
    if (!chart.ok || !table.ok) { wrong.push('edit ' + (i + 1) + ': the link could not be read'); continue; }
    chart.snap.labels.forEach((label, r) => {
      [a, b].forEach((country, k) => {
        values++;
        const want = perPerson.get(country + '|' + label);
        const got = chart.snap.series[k].values[r];
        if (!near(got, want)) wrong.push(`chart ${country} ${label}: shown ${got}, data ${want == null ? 'none' : want.toFixed(2)}`);
      });
    });
    for (const row of table.snap.rows) {
      [a, b].forEach((country, k) => {
        values++;
        const want = perPerson.get(country + '|' + row[0]);
        const cell = row[k + 1];
        const got = cell === 'no data' ? null : Number(cell);
        if (!near(Number.isNaN(got) ? -1 : got, want)) wrong.push(`table ${country} ${row[0]}: shown ${cell}, data ${want == null ? 'no data' : want.toFixed(2)}`);
      });
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return { edits, values, wrong, ms: performance.now() - t0 };
}
