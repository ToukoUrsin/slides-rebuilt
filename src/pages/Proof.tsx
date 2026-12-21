// /proof: every headline number rerun in the visitor's browser, on the code that is live now.
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from './PageHeader';
import { CASES, SKIP } from '../proof/replay';
import { PERSIST, runPersist } from '../proof/persist';
import { check, Case, Want, OracleResult } from '../proof/oracle';
import { runLinked, LinkedResult } from '../proof/linkedCheck';
import { runBench, median, BenchResult } from '../proof/bench';
import type { Co2Data } from '../data/seed';
import './page.css';
import './proof.css';

const REPO = 'https://github.com/ToukoUrsin/slides-rebuilt';
type Status = 'idle' | 'running' | 'pass' | 'fail' | 'skip';
type Row = { status: Status; note: string };
type RunReport = { sha: string; at: string; engines: { engine: string; version: string; passed: number; total: number; file: string }[]; linked?: { wrong: number; values: number; edits: number; file: string }; pdf?: { within1px: number; words: number; file: string } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const k = (n: number) => n.toLocaleString('en-US');

function Chip({ s }: { s: Status }) {
  const label = { idle: 'not run', running: 'running', pass: 'pass', fail: 'fail', skip: 'skipped' }[s];
  return <span className={'chip ' + s}>{label}</span>;
}

export default function Proof() {
  const frame = useRef<HTMLIFrameElement>(null);
  const tabA = useRef<HTMLIFrameElement>(null), tabB = useRef<HTMLIFrameElement>(null);
  const [prow, setProw] = useState<Row[]>(PERSIST.map(() => ({ status: 'idle', note: '' })));
  const [build, setBuild] = useState<{ sha: string; date: string } | null>(null);
  const [rows, setRows] = useState<Row[]>(CASES.map(() => ({ status: 'idle', note: '' })));
  const [oracle, setOracle] = useState<OracleResult[] | null>(null);
  const [linked, setLinked] = useState<LinkedResult | null>(null);
  const [bench, setBench] = useState<BenchResult | null>(null);
  const [busy, setBusy] = useState('');
  const [run, setRun] = useState<RunReport | null>(null);
  const [errCodes, setErrCodes] = useState(0);
  const going = useRef(false);
  useEffect(() => {
    fetch('/build.json').then((r) => (r.ok ? r.json() : null)).then(setBuild, () => {});
    fetch('/proof/run/summary.json').then((r) => (r.ok ? r.json() : null)).then(setRun, () => {});
  }, []);

  const replay = async () => {
    const f = frame.current!;
    f.src = '/?scratch=1';
    await new Promise((r) => f.addEventListener('load', r, { once: true }));
    const w = f.contentWindow as Window & typeof globalThis & { __slides: { mode: string } };
    for (let t = 0; t < 100 && w.__slides?.mode !== 'ready'; t++) await wait(50);
    const errors: string[] = [];
    w.addEventListener('error', (e) => errors.push(e.message));
    const orig = w.console.error; w.console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ')); orig.apply(w.console, a); };
    for (let i = 0; i < CASES.length; i++) {
      setRows((r) => r.map((x, j) => (j === i ? { status: 'running', note: '' } : x)));
      let why: string | null;
      try { why = await CASES[i].run(w as never); } catch (e) { why = (e as Error).message; }
      if (!why && errors.length) why = 'console error: ' + errors.splice(0).join('; ');
      const status: Status = why === null ? 'pass' : why.startsWith(SKIP) ? 'skip' : 'fail';
      setRows((r) => r.map((x, j) => (j === i ? { status, note: why ? why.replace(SKIP, '') : '' } : x)));
      await wait(250);
    }
  };
  const runOracle = async () => {
    const [cases, want] = await Promise.all([fetch('/proof/cases.json').then((r) => r.json()), fetch('/proof/expected.json').then((r) => r.json())]) as [Case[], Record<string, Want[]>];
    setErrCodes(Object.values(want).flat().filter((v) => v !== null && typeof v === 'object' && String((v as { error: string }).error).startsWith('Err:')).length);
    const out: OracleResult[] = [];
    for (const c of cases) { out.push(check(c, want[c.id])); if (out.length % 20 === 0) { setBusy('Formula case ' + out.length + ' of ' + cases.length + '…'); await wait(0); } }
    setOracle(out);
  };
  const runLink = async () => {
    const data = (await fetch('/data/co2.json').then((r) => r.json())) as Co2Data;
    setLinked(await runLinked(data, 30, (Date.now() & 0xffff) + 1, (i) => setBusy('Linked edit ' + (i + 1) + ' of 30…')));
  };
  const all = async () => {
    if (going.current) return; // one run at a time
    going.current = true;
    setBusy('Replaying edits in the editor…'); await replay();
    setBusy('Saving, reload and two tabs…');
    setProw(PERSIST.map(() => ({ status: 'running', note: '' })));
    try { await runPersist(tabA.current!, tabB.current!, (i, why) => setProw((r) => r.map((x, j) => (j === i ? { status: why === null ? 'pass' : 'fail', note: why ?? '' } : x)))); }
    catch (e) { setProw((r) => r.map((x) => (x.status === 'running' ? { status: 'fail', note: (e as Error).message } : x))); }
    setBusy('Formula cases…'); await runOracle();
    setBusy('Linked chart…'); await runLink();
    setBench(await runBench(30, setBusy));
    setBusy('');
    going.current = false;
  };

  const both = [...rows, ...prow];
  const skipped = both.filter((r) => r.status === 'skip').length;
  const passed = both.filter((r) => r.status === 'pass').length, ran = both.filter((r) => r.status === 'pass' || r.status === 'fail').length;
  const om = oracle ? oracle.filter((r) => r.ok).length : 0;
  const speed = bench ? median(bench.full) / median(bench.inc) : 0;
  return (
    <div className="page">
      <PageHeader active="proof" />
      <main className="doc">
        <p className="kicker">Check it yourself · runs in this tab</p>
        <h1>Rerun the checks on your machine</h1>
        <p className="lede">The checks below run here, on the code that is live now{build ? <> (build <a href={REPO + '/commit/' + build.sha}>{build.sha.slice(0, 7)}</a>)</> : null}. Nothing is sent anywhere and nothing is saved. One button runs four checks; each shows what it compared and every failure it finds. Two checks need a test browser and cannot run in a page: the suite with real key presses in three engines and the PDF word check. Their last full run on this build is published below, case by case.</p>
        <div className="bench-run">
          <button type="button" onClick={all} disabled={!!busy}>{busy ? 'Running…' : 'Run all checks'}</button>
          <span className="muted" role="status">{busy}</span>
        </div>
        <div className="stats proof-stats">
          <div><b>{ran ? passed + '/' + ran : '–'}</b><span>editor checks pass (edits, saving, two tabs){skipped ? ', ' + skipped + ' skipped in this browser' : ''}</span></div>
          <div><b>{oracle ? om + '/' + oracle.length : '–'}</b><span>formula cases match LibreOffice Calc</span></div>
          <div><b>{linked ? k(linked.wrong.length) + ' wrong' : '–'}</b><span>{linked ? 'of ' + k(linked.values) + ' linked values' : 'linked chart and table values'}</span></div>
          <div><b>{bench ? speed.toFixed(1) + '×' : '–'}</b><span>faster recalculation{bench ? ', ' + bench.mismatches + ' mismatches' : ''}</span></div>
        </div>

        <h2>1 · Hostile edits in the real editor</h2>
        <p>The frame is this site's own Slides editor in scratch mode. Each case sends it the events your browser sends after a key press, an IME or a paste, then reads the document model. Watch it run.</p>
        <iframe ref={frame} className="replay" title="The Slides editor, driven by the checks" src="about:blank" />
        <ul className="cases">
          {CASES.map((c, i) => <li key={c.id}><Chip s={rows[i].status} /><span>{c.title}</span>{rows[i].note && <em>{rows[i].note}</em>}</li>)}
        </ul>
        <p className="fine">These 9 cases use events made by JavaScript. The full suite, with real key presses in Chromium, WebKit and Firefox, runs in Playwright (<a href={REPO + '/blob/main/tests/e2e/hostile.py'}>tests/e2e/hostile.py</a>); its last run is in section 6.</p>

        <h2>2 · Saving, reload and two tabs</h2>
        <p>Two frames open the same deck, like two tabs. These cases use this browser's real storage and delete the deck they make when they finish.</p>
        <div className="tabs2"><iframe ref={tabA} className="replay" title="Tab A" src="about:blank" /><iframe ref={tabB} className="replay" title="Tab B" src="about:blank" /></div>
        <ul className="cases">
          {PERSIST.map((c, i) => <li key={c.id}><Chip s={prow[i].status} /><span>{c.title}</span>{prow[i].note && <em>{prow[i].note}</em>}</li>)}
        </ul>

        <h2>3 · 111 formula cases against LibreOffice Calc</h2>
        <p>A separate set of small spreadsheets was written and solved in LibreOffice Calc before the formula engine first ran (<a href={REPO + '/blob/main/public/proof/cases.json'}>cases</a>, <a href={REPO + '/blob/main/public/proof/expected.json'}>LibreOffice's answers</a>). Here each one is built in a fresh workbook in your browser and compared with LibreOffice's value.</p>
        {oracle && <p><b>{om} of {oracle.length} match.</b>{om < oracle.length && ' Failures:'} {errCodes > 0 && <span className="muted">{errCodes} of LibreOffice's answers are its own error codes (Err:5xx) with no Sheets equivalent; for those, any error counts as a match.</span>}</p>}
        {oracle && oracle.filter((r) => !r.ok).map((r) => <p key={r.id} className="fail-line">{r.id}: got {JSON.stringify(r.got)}, LibreOffice {JSON.stringify(r.want)}</p>)}
        {oracle && <details><summary>All {oracle.length} cases</summary><table className="t mono"><tbody>{oracle.map((r) => <tr key={r.id}><td>{r.ok ? 'pass' : 'FAIL'}</td><td>{r.id}</td><td>{r.note}</td></tr>)}</tbody></table></details>}

        <h2>4 · The linked chart and table against the raw data</h2>
        <p>Thirty random pairs of countries go into <code>Compare!B2</code> and <code>C2</code>, every tenth one a name that is not in the data. Each time, the chart and the table are read the way slide 9 reads them and every value is compared with CO2 × 1,000,000 ÷ population, computed straight from <a href="/data/co2.json">co2.json</a> (Our World in Data), not through the formula engine.</p>
        {linked && <p><b>{k(linked.wrong.length)} wrong of {k(linked.values)} values</b> after {linked.edits} edits, in {Math.round(linked.ms)} ms. (The dossier's figure comes from a different check: 30 edits typed into the Sheets UI in Playwright, counting the bars and cells the deck draws.)</p>}
        {linked && linked.wrong.slice(0, 20).map((w) => <p key={w} className="fail-line">{w}</p>)}

        <h2>5 · Incremental recalculation</h2>
        <p>The sample workbook's formulas over 5,668 rows of CO2 data; 30 random edits, each timed twice: the engine's incremental pass and a full recomputation. The values of both are compared after every edit. <a href="/bench">The benchmark page</a> shows every edit.</p>
        {bench && <p><b>{speed.toFixed(1)}× faster</b> in this browser (timings depend on the machine; the dossier's figure is from a 4-core server): {median(bench.inc).toFixed(2)} ms against {median(bench.full).toFixed(0)} ms (medians), {median(bench.cells)} cells instead of {k(bench.fullCells)}; {bench.mismatches} mismatches.</p>}

        <h2>6 · The full run on this build</h2>
        {run ? <>
          <p>Run of <code>tests/e2e/full.sh</code> on commit <a href={REPO + '/commit/' + run.sha}>{run.sha.slice(0, 7)}</a>, {run.at.slice(0, 10)}; commits after it up to the live build change only the measured numbers and documents. Every case with its result, time and note is in the files.</p>
          <ul className="cases">
            {run.engines.map((e) => <li key={e.engine}><Chip s={e.passed === e.total ? 'pass' : 'fail'} /><span>Hostile edits with real key presses, {e.engine} {e.version}: {e.passed}/{e.total}</span><a href={e.file}>results</a></li>)}
            {run.linked && <li><Chip s={run.linked.wrong === 0 ? 'pass' : 'fail'} /><span>Linked chart, {run.linked.edits} edits typed into the Sheets UI: {run.linked.wrong} wrong of {k(run.linked.values)}</span><a href={run.linked.file}>results</a></li>}
            {run.pdf && <li><Chip s={run.pdf.within1px / run.pdf.words >= 0.98 ? 'pass' : 'fail'} /><span>Dossier PDF: {k(run.pdf.within1px)} of {k(run.pdf.words)} words within 1 px of the editor</span><a href={run.pdf.file}>results</a></li>}
          </ul>
        </> : <p>The run report is not published on this deployment.</p>}
        <p>To run them yourself:</p>
        <pre className="tree">{'npm ci && npx vite build --outDir webout\npython3 tests/e2e/hostile.py webout chromium   # also webkit, firefox\npython3 tests/e2e/pdf.py webout dossier.pdf out.json\nnpm test'}</pre>
        <footer className="doc-foot">Clone Hackathon build by Touko Ursin · not affiliated with Google</footer>
      </main>
    </div>
  );
}
