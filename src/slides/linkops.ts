// Linked charts and tables: read the sheet, mark stale objects, Update with undo.
import type { Live } from './store';
import { El, clone, shape } from './model';
import { sheetsDoc, seedDoc, readChart, readTable, sameChart, sameTable } from './linked';
import type { ChartSnap, TableSnap, Link } from './model';
import type { DeckStore } from './store';

// ---------- linked charts and tables ----------
export async function refreshLinks(st: DeckStore, reload: boolean) {
  let doc;
  try { doc = await sheetsDoc(reload); st.linkError = ''; }
  catch (e) { st.linkError = (e as Error).message; st.emit(); return; }
  const live = new Map<string, Live>();
  // a linked object that was never filled (the built-in dossier) takes the values of the sample workbook as shipped,
  // so if this browser's sheet was changed the deck says so instead of redrawing quietly
  const empty = st.deck.slides.some((s) => s.els.some((e) => e.link && (e.type === 'chart' ? !e.chart?.at : e.type === 'table' ? !e.table?.at : false)));
  const base = empty ? await seedDoc().catch(() => doc) : doc;
  for (const s of st.deck.slides) for (const e of s.els) {
    if (!e.link) continue;
    if (e.type === 'chart') { if (!e.chart || !e.chart.at) { const b = readChart(base, e.link); if (b.ok) e.chart = b.snap; } const g = readChart(doc, e.link); live.set(e.id, g.ok ? { ok: true, chart: g.snap, stale: !sameChart(g.snap, e.chart) } : g); }
    else if (e.type === 'table') { if (!e.table || !e.table.at) { const b = readTable(base, e.link); if (b.ok) e.table = b.snap; } const g = readTable(doc, e.link); live.set(e.id, g.ok ? { ok: true, table: g.snap, stale: !sameTable(g.snap, e.table) } : g); }
  }
  st.live = live;
  st.emit();
}

export function updateLinked(st: DeckStore, ids?: string[]) {
  const take = ids ? new Set(ids) : null;
  let n = 0;
  st.change(ids && ids.length === 1 ? 'Update linked object' : 'Update linked objects', (d) => d.slides.forEach((s) => s.els.forEach((e) => {
    if (take && !take.has(e.id)) return;
    const v = st.live.get(e.id); if (!v || !v.ok || !v.stale) return;
    if (v.chart) e.chart = clone(v.chart); if (v.table) e.table = clone(v.table); n++;
  })));
  for (const [k, v] of st.live) if (v.ok && (!take || take.has(k))) v.stale = false;
  st.say(n ? 'Updated ' + n + ' linked ' + (n === 1 ? 'object' : 'objects') + ' from the spreadsheet' : 'Already up to date');
}

export async function insertLinked(st: DeckStore, kind: 'chart' | 'table', link: Link): Promise<string | null> {
  let doc;
  try { doc = await sheetsDoc(true); } catch (e) { return (e as Error).message; }
  const g = kind === 'chart' ? readChart(doc, link) : readTable(doc, link);
  if (!g.ok) return g.error;
  const e: El = kind === 'chart'
    ? { ...shape('rect', 160, 110, 640, 360, '#ffffff'), type: 'chart', color: '#1f2328', link, chart: g.snap as ChartSnap }
    : { ...shape('rect', 160, 110, 640, 300, '#ffffff'), type: 'table', color: '#1f2328', size: 14, link, table: g.snap as TableSnap };
  st.add(e);
  st.live.set(e.id, { ok: true, ...(kind === 'chart' ? { chart: g.snap as ChartSnap } : { table: g.snap as TableSnap }), stale: false });
  st.dialog = null; st.emit();
  return null;
}
