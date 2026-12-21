// Runs the incremental-vs-full comparison in the visitor's own browser, on the real sample workbook.
import { useState } from 'react';
import N from '../../numbers.json';
import { runBench, median, BenchResult } from '../proof/bench';
import { PageHeader } from './PageHeader';
import './page.css';

const f = (x: number) => (x < 10 ? x.toFixed(2) : x.toFixed(0));

export default function Bench() {
  const [res, setRes] = useState<BenchResult | null>(null);
  const [busy, setBusy] = useState('');
  const run = async () => { setRes(await runBench(30, setBusy)); };
  const mi = res ? median(res.inc) : 0, mf = res ? median(res.full) : 0;
  const max = res ? Math.max(...res.full, ...res.inc) : 1;
  return (
    <div className="page">
      <PageHeader active="bench" />
      <main className="doc">
        <p className="kicker">Benchmark · runs in your browser</p>
        <h1>Recalculate only what changed</h1>
        <p className="lede">The sample workbook has {N.workbook.formulas.toLocaleString('en-US')} formulas over {N.dataset.rows.toLocaleString('en-US')} rows of real CO2 data. This page loads it, makes 3 warm-up edits, then changes 30 random CO2 values and times two things after each change: the engine's incremental recalculation, and recomputing every formula from scratch. It also checks that both give the same values.</p>
        <div className="bench-run">
          <button type="button" onClick={run} disabled={!!busy}>{res ? 'Run again' : 'Run the benchmark'}</button>
          <span className="muted" role="status">{busy}</span>
        </div>
        {res && (
          <>
            <div className="bars">
              <div className="bar-row"><span>Incremental (median)</span><div className="bar"><i style={{ width: Math.max(0.5, (mi / mf) * 100) + '%', background: '#1f6feb' }} /></div><b>{f(mi)} ms</b></div>
              <div className="bar-row"><span>Everything (median)</span><div className="bar"><i style={{ width: '100%', background: '#8c959f' }} /></div><b>{f(mf)} ms</b></div>
            </div>
            <p><b>{(mf / mi).toFixed(1)}× faster</b> in this browser; the incremental pass touched a median of {median(res.cells)} cells instead of {res.fullCells.toLocaleString('en-US')}. Values compared after each edit: {res.mismatches} mismatches. Opening the workbook took {f(res.openMs)} ms.</p>
            <div className="dots" aria-label="Each edit: blue incremental, grey full">
              <em className="dots-max">{f(max)} ms</em><em className="dots-min">0</em>
              {res.inc.map((x, i) => <span key={'i' + i} style={{ left: (i / res.inc.length) * 100 + 1 + '%', top: (1 - x / max) * 100 + '%', background: '#1f6feb' }} />)}
              {res.full.map((x, i) => <span key={'f' + i} style={{ left: (i / res.full.length) * 100 + 1 + '%', top: (1 - x / max) * 100 + '%', background: '#8c959f' }} />)}
            </div>
            <p className="fine">Each dot is one edit (blue: incremental, grey: everything), height = time. Timings in a browser vary with the device and with other tabs.</p>
          </>
        )}
        <h2>Reference run</h2>
        <p>From <code>npm run numbers</code> in the repository ({N.machine.cores} cores, {N.machine.cpu}, Node {N.machine.node}, {N.edits} seeded edits, 95% bootstrap intervals):</p>
        <table className="t"><tbody>
          <tr><td>Incremental</td><td>{f(N.incremental.medianMs)} ms (CI {f(N.incremental.ci95[0])}–{f(N.incremental.ci95[1])}), {N.incremental.medianCells} cells</td></tr>
          <tr><td>Everything</td><td>{f(N.full.medianMs)} ms (CI {f(N.full.ci95[0])}–{f(N.full.ci95[1])}), {N.full.cells.toLocaleString('en-US')} cells</td></tr>
          <tr><td>Speed-up</td><td>{N.speedup.median.toFixed(1)}× (CI {N.speedup.ci95[0].toFixed(1)}–{N.speedup.ci95[1].toFixed(1)}×)</td></tr>
          <tr><td>Mismatches</td><td>{N.mismatches}</td></tr>
        </tbody></table>
        <h2>How it works</h2>
        <p>Every formula registers the cells and ranges it reads. An edit walks from the changed cell to everything that reads it (ranges are found through a per-column index), orders that set so each cell is computed after its inputs (Kahn's algorithm), and marks loops with Tarjan's algorithm. SUMIF, COUNTIF and AVERAGEIF with a plain criterion share one hash index per range in each pass, so 26 yearly totals cost one scan, not 26. The full recomputation uses the same evaluator on every formula, which is what a spreadsheet without a dependency graph would have to do. <a href="https://github.com/ToukoUrsin/slides-rebuilt/blob/main/src/engine/recalc.ts">Read the code</a>.</p>
        <footer className="doc-foot">Clone Hackathon build by Touko Ursin · not affiliated with Google</footer>
      </main>
    </div>
  );
}
