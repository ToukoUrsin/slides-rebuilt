// Hostile edits replayed in the real editor (an iframe of the live app in scratch mode: nothing is saved).
// Each step dispatches the same DOM events the browser sends to the editor's hidden textarea after a key press,
// an IME or a paste (beforeinput, composition, paste). The full suite with real key presses runs in Playwright.
import type { DeckStore } from '../slides/store';

type W = Window & typeof globalThis & { __slides: DeckStore };
export interface ReplayCase { id: string; title: string; run: (w: W) => Promise<string | null> } // null = pass, text = why it failed
export const SKIP = 'skip: ';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ta = (w: W) => w.document.querySelector('textarea.ime') as HTMLTextAreaElement;
const st = (w: W) => w.__slides;
const box = (w: W) => { const s = st(w); return s.el(s.editing ? s.editing.id : [...s.sel][0]); };
const textOf = (w: W) => (box(w)?.paras ?? []).map((p) => p.map((r) => r.t).join('')).join('\n');
const input = (w: W, inputType: string, data?: string) => ta(w).dispatchEvent(new w.InputEvent('beforeinput', { inputType, data, bubbles: true, cancelable: true }));
const graphemes = (t: string) => [...new Intl.Segmenter().segment(t)].map((g) => g.segment);
async function type(w: W, t: string) { for (const g of graphemes(t)) input(w, 'insertText', g); await wait(40); }

async function fresh(w: W) {
  const s = st(w);
  s.newDeck();
  await wait(60);
  // the subtitle box: plain text (the title box of a new deck is bold)
  const box = s.slide.els.filter((e) => e.type === 'text')[1];
  s.startEdit(box.id, 0);
  await wait(60);
}

function paste(w: W, plain: string | null, html: string | null): boolean {
  const dt = new w.DataTransfer();
  if (plain !== null) dt.setData('text/plain', plain);
  if (html !== null) dt.setData('text/html', html);
  const ev = new w.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
  if (!ev.clipboardData || (plain !== null && ev.clipboardData.getData('text/plain') !== plain)) return false; // this engine ignores a page-made clipboard
  ta(w).dispatchEvent(ev);
  return true;
}
const NO_PASTE = SKIP + 'this browser does not let a page build a paste event (Firefox); the Playwright suite pastes with real keys there';

export const CASES: ReplayCase[] = [
  { id: 'type', title: 'Typing goes into the model, one key at a time', run: async (w) => {
    await fresh(w); await type(w, 'Quarterly review');
    return textOf(w) === 'Quarterly review' ? null : 'text is "' + textOf(w) + '"';
  } },
  { id: 'ime', title: 'IME composition: nothing is written until the IME commits', run: async (w) => {
    await fresh(w); await type(w, 'Tokyo ');
    const t = ta(w);
    t.dispatchEvent(new w.CompositionEvent('compositionstart', { data: '', bubbles: true }));
    for (const d of ['と', 'とう', 'とうきょう']) { t.dispatchEvent(new w.CompositionEvent('compositionupdate', { data: d, bubbles: true })); await wait(60); }
    const mid = textOf(w), showing = st(w).editing?.compose;
    t.dispatchEvent(new w.CompositionEvent('compositionend', { data: '東京', bubbles: true }));
    await wait(60);
    if (mid !== 'Tokyo ') return 'the model changed during composition: "' + mid + '"';
    if (showing !== 'とうきょう') return 'the composition was not shown';
    return textOf(w) === 'Tokyo 東京' ? null : 'after commit: "' + textOf(w) + '"';
  } },
  { id: 'html', title: 'Pasted HTML keeps bold and drops a script and an image onerror', run: async (w) => {
    await fresh(w);
    const parent = w.parent as Window & { __pwned?: number };
    delete parent.__pwned;
    if (!paste(w, 'safe bold', '<p>safe <b>bold</b></p><script>parent.__pwned=1<\/script><img src="x" onerror="parent.__pwned=1">')) return NO_PASTE;
    await wait(400);
    if (parent.__pwned) return 'a script in the paste ran';
    const runs = box(w)!.paras[0];
    const bold = runs.find((r) => r.t.includes('bold'));
    if (textOf(w) !== 'safe bold') return 'text is "' + textOf(w) + '"';
    return bold && (bold as { b?: boolean }).b ? null : 'bold was lost';
  } },
  { id: 'big', title: 'A 10,000-character paste lands in under a second', run: async (w) => {
    await fresh(w);
    const t0 = performance.now();
    if (!paste(w, 'x'.repeat(10000), null)) return NO_PASTE;
    await wait(0);
    const ms = performance.now() - t0;
    if (textOf(w).length !== 10000) return 'length ' + textOf(w).length;
    return ms < 1000 ? null : 'took ' + Math.round(ms) + ' ms';
  } },
  { id: 'cap', title: 'A paste over 100,000 characters is refused with a message', run: async (w) => {
    await fresh(w); await type(w, 'keep');
    if (!paste(w, 'y'.repeat(100001), null)) return NO_PASTE;
    await wait(80);
    if (textOf(w) !== 'keep') return 'the text changed (length ' + textOf(w).length + ')';
    return /100,000/.test(st(w).toast?.text ?? '') ? null : 'no message';
  } },
  { id: 'emoji', title: 'A family emoji and a flag delete as one character each', run: async (w) => {
    await fresh(w); await type(w, 'a👩‍👩‍👧‍👦🇫🇮');
    input(w, 'deleteContentBackward'); await wait(40);
    if (textOf(w) !== 'a👩‍👩‍👧‍👦') return 'after one Backspace: "' + textOf(w) + '"';
    input(w, 'deleteContentBackward'); await wait(40);
    return textOf(w) === 'a' ? null : 'after two: "' + textOf(w) + '"';
  } },
  { id: 'rtl', title: 'A Hebrew paragraph runs right to left', run: async (w) => {
    await fresh(w); await type(w, 'שלום עולם');
    const id = st(w).editing!.id;
    const p = w.document.querySelector('.stage .slide [data-id="' + id + '"] p') as HTMLElement | null;
    if (!p) return 'paragraph not drawn';
    return w.getComputedStyle(p).direction === 'rtl' ? null : 'direction ' + w.getComputedStyle(p).direction;
  } },
  { id: 'marks', title: 'Deleting across bold and italic keeps the marks on both sides', run: async (w) => {
    await fresh(w);
    const s = st(w);
    await type(w, 'aa'); input(w, 'formatBold'); await type(w, 'bb'); input(w, 'formatBold'); input(w, 'formatItalic'); await type(w, 'cc');
    s.caret(1, 5); await wait(40);
    input(w, 'deleteContentBackward'); await wait(40);
    const runs = box(w)!.paras[0] as { t: string; b?: boolean; i?: boolean }[];
    if (textOf(w) !== 'ac') return 'text is "' + textOf(w) + '"';
    const a = runs.find((r) => r.t.includes('a')), c = runs.find((r) => r.t.includes('c'));
    return a && !a.b && !a.i && c && c.i ? null : 'marks: ' + JSON.stringify(runs);
  } },
  { id: 'undo', title: 'Undo walks back to an empty box, word by word', run: async (w) => {
    await fresh(w); await type(w, 'one two three');
    let n = 0;
    while (textOf(w) !== '' && n < 20) { input(w, 'historyUndo'); n++; await wait(30); }
    return textOf(w) === '' ? null : 'still "' + textOf(w) + '" after ' + n + ' undos';
  } },
];
