// Sheet tabs: add, rename, delete (references become #REF!, undo restores them) and the title.
import { isFormula } from '../engine/workbook';
import type { Patch } from './history';
import { Raw } from '../engine/workbook';
import { keyRow, keyCol } from '../engine/address';
import type { App } from './app';

// ---------- sheets ----------
export function switchSheet(app: App, id: number) {
  if (app.editing && !app.editing.text.startsWith('=')) app.commitEdit();
  app.sheet = id;
  app.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
  app.focusEnd = { r: 0, c: 0 };
  app.emit();
}

export function addSheet(app: App) {
  const before = app.sheet;
  const s = app.doc.wb.addSheet();
  const index = app.doc.wb.sheets.findIndex((x) => x.id === s.id);
  app.history.push(app.entry('Add sheet', [{ k: 'sheetAdd', id: s.id, name: s.name, index }], { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 }, s.id, app.sel, before));
  app.sheet = s.id;
  app.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
  app.changed();
}

export function renameSheet(app: App, id: number, name: string): string | null {
  const s = app.doc.wb.sheet(id);
  if (!s) return 'Sheet not found.';
  if (name.trim() === s.name) return null;
  const before = s.name;
  const err = app.doc.wb.renameSheet(id, name);
  if (err) return err;
  app.history.push(app.entry('Rename sheet', [{ k: 'sheetRename', id, before, after: s.name }]));
  app.recalc = app.doc.wb.lastStats;
  app.changed();
  return null;
}

export function deleteSheet(app: App, id: number) {
  const wb = app.doc.wb;
  if (wb.sheets.length < 2) { app.notify('A spreadsheet needs at least one sheet.'); return; }
  const s = wb.sheet(id)!;
  const index = wb.sheets.findIndex((x) => x.id === id);
  const u = app.doc.sheetUi(id);
  const data = { id, name: s.name, cells: [...s.cells].map(([k, c]) => [k, c.raw] as [number, Raw]), styles: [...u.styles], widths: [...u.widths] };
  // formulas elsewhere that point at this sheet turn into #REF!; record them so undo restores the text
  const beforeRaw = new Map<string, Raw>();
  for (const o of wb.sheets) if (o.id !== id) for (const [k, c] of o.cells) if (isFormula(c.raw)) beforeRaw.set(o.id + ':' + k, c.raw);
  wb.deleteSheet(id);
  const fix: Patch[] = [];
  const bySheet = new Map<number, [number, number, Raw | null, Raw | null][]>();
  for (const o of wb.sheets) for (const [k, c] of o.cells) {
    const b = beforeRaw.get(o.id + ':' + k);
    if (b !== undefined && b !== c.raw) {
      if (!bySheet.has(o.id)) bySheet.set(o.id, []);
      bySheet.get(o.id)!.push([keyRow(k), keyCol(k), b, c.raw]);
    }
  }
  for (const [sid, items] of bySheet) fix.push({ k: 'cells', sheet: sid, items });
  const nextSheet = wb.sheets[Math.max(0, index - 1)].id;
  // undo order: restore the sheet first, then put the formula text back
  app.history.push(app.entry('Delete sheet "' + s.name + '"', [{ k: 'sheetDelete', data, index }, ...fix], { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 }, nextSheet));
  app.doc.ui.delete(id);
  app.sheet = nextSheet;
  app.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
  app.recalc = wb.lastStats;
  app.notify('Deleted "' + s.name + '". Press Ctrl+Z to bring it back.');
  app.changed();
}

export function setTitle(app: App, t: string) {
  const after = t.trim() || 'Untitled spreadsheet';
  if (after === app.doc.title) return;
  app.history.push(app.entry('Rename spreadsheet', [{ k: 'title', before: app.doc.title, after }]));
  app.doc.title = after;
  app.changed();
}
