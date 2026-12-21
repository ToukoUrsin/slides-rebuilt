// Loading, saving and recovery: IndexedDB, the two-tab rule, and the localStorage stash for a quick reload.
const STASH = 'sheets-clone-unsaved';
import { Doc, SavedDoc } from './doc';
import { History } from './history';
import { loadDoc, saveDoc, clearDoc, announceSave, onOtherTabSave } from './persist';
import { Raw } from '../engine/workbook';
import { buildSeed } from '../data/seed';
import type { App } from './app';

export async function init(app: App) {
  if (app.inited) return;
  app.inited = true;
  onOtherTabSave(() => { app.otherTabChanged = true; app.emit(); });
  let saved: SavedDoc | null = null;
  try {
    saved = await loadDoc();
  } catch (e) {
    app.save = 'error';
    app.saveError = 'This browser is not letting the page store data, so changes stay only until you close the tab.';
  }
  try {
    if (saved) {
      app.base = saved.savedAt;
      app.doc = Doc.restore(saved);
      app.sheet = app.doc.wb.sheet(saved.active) ? saved.active : app.doc.wb.sheets[0].id;
      app.save = 'saved';
    } else {
      app.doc = await buildSeed();
      app.sheet = app.doc.wb.sheets[0].id;
    }
    app.recalc = app.doc.wb.lastStats;
    app.mode = 'ready';
    app.replayStash();
    // /sheets#Compare!A3:C29 (from a linked chart in the deck) opens on that range
    if (typeof location !== 'undefined' && location.hash.length > 1) { try { app.goTo(decodeURIComponent(location.hash.slice(1))); } catch { /* bad hash: ignore */ } }
  } catch (e) {
    app.mode = 'error';
    app.loadError = (e as Error).message || String(e);
  }
  app.emit();
}

export async function resetDemo(app: App) {
  app.editing = null;
  try { await clearDoc(); } catch { /* storage unavailable: still reset in memory */ }
  app.doc = await buildSeed();
  app.history = new History();
  app.sheet = app.doc.wb.sheets[0].id;
  app.sel = { r1: 0, c1: 0, r2: 0, c2: 0, ar: 0, ac: 0 };
  app.recalc = app.doc.wb.lastStats;
  app.otherTabChanged = false;
  app.notify('Back to the original sample data.');
  app.changed();
}

export async function flush(app: App) {
  app.saveTimer = null;
  // another tab saved since this one loaded: never overwrite it silently, wait for the person to choose
  if (app.otherTabChanged) { app.pausedWrite = true; app.emit(); return; }
  const data = app.doc.serialize(app.sheet);
  const upto = app.journal.length;
  try {
    await saveDoc(data);
    app.journal.splice(0, upto); app.base = data.savedAt;
    try { if (app.journal.length) app.stash(); else localStorage.removeItem(STASH); } catch { /* storage blocked */ }
    announceSave(data.savedAt);
    app.save = 'saved';
    app.saveError = '';
  } catch (e) {
    app.save = 'error';
    app.saveError = 'Could not save in this browser (' + ((e as Error).message || 'storage error') + '). Your changes stay until you close the tab.';
  }
  app.dirtySince = 0;
  app.emit();
}

/** Called on pagehide and beforeunload: the cell writes still on their way to IndexedDB go to localStorage at once
 *  (synchronous), and the next load replays them onto the copy they were made against. */
export function stash(app: App) {
  if (!app.journal.length) return;
  try { localStorage.setItem(STASH, JSON.stringify({ base: app.base, cells: app.journal })); } catch { /* storage blocked or full */ }
}

export function replayStash(app: App) {
  let j: { base: number; cells: [number, number, number, Raw | null][] } | null = null;
  try { const s = localStorage.getItem(STASH); j = s ? JSON.parse(s) : null; localStorage.removeItem(STASH); } catch { return; }
  if (!j || j.base !== app.base || !Array.isArray(j.cells) || !j.cells.length) return;
  const ok = j.cells.filter(([sh]) => app.doc.wb.sheet(sh));
  if (!ok.length) return;
  app.recalc = app.doc.wb.set(ok.map(([sheet, row, col, raw]) => ({ sheet, row, col, raw })));
  app.journal.push(...ok);
  app.changed();
}
