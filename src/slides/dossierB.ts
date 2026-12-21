// Dossier slides 7-13: text, shortcuts and edge cases, the linked chart, numbers, the builder, past results, the 72-hour plan.
import { El, text, shape } from './model';
import { LIVE, REPO, n, sl, INK, P, head, card, fx, MUTED, ACC, SOFT, BLUE, type Add } from './dossierKit';

export function partB(add: Add) {
  // 7 text
  const suite = sl?.suite ? sl.suite.cases + ' cases, ' + sl.suite.passed + '/' + sl.suite.total + ' runs pass in ' + sl.suite.engines.join(', ') + ' (the real-IME case runs in Chromium only)' : 'Hostile-edit suite: see numbers.json';
  add([
    ...head('3 · The hard part', 'Text you can mistype into'),
    text(46, 104, 440, 300, P(
      'contentEditable lets each browser write its own HTML into the box, so the same keystrokes give different documents in Chrome, Safari and Firefox.',
      '',
      'Here the box is drawn from the model, and **one hidden textarea** receives typing, IME composition, paste and the phone keyboard. Every edit is a splice on one string with one mark per character; the caret is a single number.',
      '',
      'Paste keeps only paragraphs, bold, italic and underline. HTML is parsed into an inert document, so scripts never run and images never load.',
    ), { size: 14, color: '#3d444d' }),
    ...card(510, 104, 404, 300, P(
      '**The hostile-edit suite** (Playwright)',
      'IME composition (Japanese, and the real Chrome IME), rich HTML paste with a script tag, a 10,000-character paste, emoji ZWJ sequences, Arabic and Hebrew, delete across bold and italic runs, select all then type, undo across slides, word jumps, wrapped paragraphs, drawing shapes and text boxes, placeholders, Back, reload (deck and sheet).',
      '',
      '**' + suite + '.**',
    ), { size: 14 }),
    text(46, 420, 868, 70, P('Measured on the commit that built this PDF; the counts above are read from numbers.json at build time.'), { size: 12, color: MUTED }),
  ]);

  // 8 shortcuts and edge cases
  add([
    ...head('4 · Shortcuts, motion and edge cases', 'What happens when you do the unexpected'),
    ...card(46, 104, 360, 392, P(
      '**Shortcuts** (Ctrl/⌘ + / lists all)',
      'Double-click or Enter: edit text · Esc: stop',
      'Ctrl+B / I / U: bold, italic, underline',
      'Ctrl+Z / Y: undo, redo (text and objects)',
      'Ctrl+D duplicate · Del delete · Tab next object',
      'Arrows nudge 8 px, Shift+arrows 1 px',
      'Ctrl+↑/↓ forward/backward · Ctrl+M new slide',
      'Ctrl+Enter present · Ctrl+P export',
      'Shift+X explode into layers (typing on a selected text box edits it)',
      '',
      '**Focus:** a 2 px #1f6feb ring on every control; Tab walks the menus and toolbar, and cycles objects once one is selected.',
      '**Motion:** caret blinks at 1.06 s; layers explode in 0.8 s; all of it stops under prefers-reduced-motion.',
    ), { size: 13 }),
    ...card(420, 104, 494, 392, P(
      '**Edge cases handled**',
      'An empty new text box disappears when you leave it, with its undo step; a box grows to fit while you type or paste, and a paste onto the slide makes a box sized to its text.',
      'A box holds up to 100,000 characters; past that you get a message, not a frozen tab.',
      'Emoji like 👩‍👩‍👧 and flags move and delete as one character.',
      'Right-to-left paragraphs take their direction and alignment from their own text.',
      'Back after your first edit returns to the original; your copy stays saved.',
      'If the linked sheet is renamed or deleted, the chart keeps its last values and says the link is broken.',
      'Storage full or blocked: a red banner says the change is not saved; the tab keeps it.',
      'A copy opened in another browser explains that copies live in the browser that made them.',
      'Unknown URL: a static 404 page with the clone label.',
      'Console: every browser suite fails a case on any page error or console error.',
    ), { size: 13 }),
  ]);

  // 9 linked chart
  const chart: El = {
    ...shape('rect', 46, 104, 548, 388, '#ffffff'), type: 'chart', color: INK,
    paras: P('CO2 per person (tonnes), from the Compare sheet'),
    link: { sheet: 'Compare', range: 'A3:C29' },
    chart: { labels: [], series: [], at: 0 },
  };
  add([
    ...head('Linked to Sheets, rebuilt', 'This chart and table read the spreadsheet'),
    chart,
    ...card(608, 104, 306, 124, P(
      '**Try it**',
      '1. Open /sheets, Compare tab.',
      '2. Type another country in B2.',
      '3. Come back: the chart and the table say the sheet changed. Press Update; undo puts the old values back.',
    ), { size: 13 }),
    {
      ...shape('rect', 608, 250, 306, 230, '#ffffff'), type: 'table', color: INK, size: 12,
      link: { sheet: 'Compare', range: 'A25:D29', header: 'A3:D3' },
      table: { head: [], rows: [], at: 0 },
    } as El,
  ]);

  // 10 numbers
  const big = (x: number, y: number, w: number, h: number, num: string, what: string) => [
    shape('rect', x, y, w, h, SOFT, { radius: 8 }),
    text(x + 10, y + 12, w - 20, 44, P('**' + num + '**'), { size: 30, color: INK }),
    text(x + 10, y + 58, w - 20, h - 64, P(what), { size: 14, color: '#3d444d' }),
  ];
  const k = (v: number) => v.toLocaleString('en-US');
  add([
    ...head('Measured, not claimed · four of these rerun in your browser at /proof', 'Numbers from the final commit'),
    ...big(46, 104, 280, 182, n.oracle.matched + '/' + n.oracle.cases, 'formula cases match LibreOffice. A separate agent wrote them without seeing the engine.'),
    ...big(340, 104, 280, 182, fx(n.speedup.median) + '× faster', 'an edit recalculates ' + n.incremental.medianCells + ' of ' + k(n.full.cells) + ' formulas in ' + fx(n.incremental.medianMs) + ' ms, against ' + Math.round(n.full.medianMs) + ' ms for all (median of ' + n.edits + ' edits).'),
    ...big(634, 104, 280, 182, k(n.tests.passed) + ' tests', 'pass in the repository: text model, links, formula engine, oracle and app.'),
    ...(sl?.suite ? big(46, 300, 280, 196, sl.suite.passed + '/' + sl.suite.total, 'hostile-edit runs pass: ' + sl.suite.cases + ' cases in each of ' + sl.suite.engines.join(', ') + ' (real IME: Chromium only), driven by Playwright.') : big(46, 300, 280, 196, '—', 'Hostile-edit suite: see numbers.json')),
    ...(sl?.pdf ? big(340, 300, 280, 196, k(sl.pdf.within1px) + '/' + k(sl.pdf.words), 'words in this PDF sit within 1 px of where the editor draws them. ' + (sl.pdf.words - sl.pdf.within1px) + ' do not: ' + sl.pdf.unmatched + ' read differently by pdftotext, the rest are off by at most ' + fx(sl.pdf.maxOff, 1) + ' px (the worst is a colour emoji).') : big(340, 300, 280, 196, '—', 'PDF fidelity: see numbers.json')),
    ...(sl?.linked ? big(634, 300, 280, 196, sl.linked.mismatches + ' wrong', 'values out of ' + k(sl.linked.bars + sl.linked.tableCells) + ' (chart bars and table cells) after ' + sl.linked.edits + ' random edits typed into the Sheets UI, each checked against the raw CO2 data.') : big(634, 300, 280, 196, '—', 'Linked chart: see numbers.json')),
  ]);

  // 11 shipped proof and roles
  add([
    ...head('5 · Shipped proof and team roles', 'One builder, AI agents, everything public'),
    ...card(46, 104, 420, 250, P(
      '**Touko Ursin**, solo (Helsinki, Finland)',
      'Runs the build: sets the brief, the quality bar and the hackathon framework the agents work to (idea first, one build, measure everything, independent judges), and decides what ships.',
      '',
      'Results from earlier events, each with a public source: next page.',
    ), { size: 14 }),
    ...card(494, 104, 420, 250, P(
      '**AI disclosure**',
      'Built with AI coding agents (Claude, by Anthropic, through Claude Code) under my direction. The agents designed and wrote the code, tests and this deck; separate agents wrote the oracle cases without seeing the engine, and fresh agents judged each round.',
      '',
      'No template or UI kit. Nothing of the reference product (code, CSS, icons, fonts, images) was copied or scraped.',
    ), { size: 14 }),
    text(46, 372, 868, 30, P('**Proof you can open**'), { size: 15 }),
    text(46, 400, 868, 28, P('Live: ' + LIVE.replace('https://', '') + '  (deck at /, spreadsheet at /sheets, checks you can rerun at /proof)'), { size: 14, color: BLUE, href: LIVE + '/proof' }),
    text(46, 428, 868, 28, P('Code and commit history: ' + REPO.replace('https://', '')), { size: 14, color: BLUE, href: REPO }),
    text(46, 456, 868, 40, P('Licences: my code MIT; Inter and DejaVu fonts under their own free licences; CO2 data from Our World in Data, CC BY 4.0.'), { size: 12, color: MUTED }),
  ]);

  // 12 earlier results, each with a public source
  const past: [string, string, string, string][] = [
    ['Vire', 'Junction 2026, Helsinki · 2nd overall and winner of the Beyond the Clinic challenge (team entry)', 'vire.fly.dev · github.com/ToukoUrsin/vire', 'https://vire.fly.dev/'],
    ['Dry Run', 'Junction 2026 · winner, Best Use of Tiger Data (team entry)', 'dryrun-junction-2026.fly.dev · github.com/ToukoUrsin/dry-run', 'https://dryrun-junction-2026.fly.dev/'],
    ['Source for both', 'Junction 2026 Closing Ceremony, on Junction\'s own YouTube channel: Vire at 1:44:35, Dry Run at 1:38:52', 'youtube.com/watch?v=nYNQgYVjsHo', 'https://www.youtube.com/watch?v=nYNQgYVjsHo&t=6275s'],
  ];
  add([
    ...head('Before this event', 'Earlier results you can check'),
    ...past.flatMap(([name, what, url, href], r) => [
      shape('rect', 46, 108 + r * 96, 868, 84, SOFT, { radius: 8 }),
      text(58, 114 + r * 96, 200, 28, P('**' + name + '**'), { size: 17, color: INK }),
      text(58, 140 + r * 96, 840, 26, P(what), { size: 14, color: '#3d444d' }),
      text(58, 164 + r * 96, 840, 24, P(url), { size: 13, color: BLUE, href }),
    ]),
  ]);

  // 13 72-hour plan
  const plan: [string, string][] = [
    ['0–4 h', 'Use the target for an hour. Write the 4–6 core behaviours and a token sheet (colour, type, space, depth) from screenshots.'],
    ['4–12 h', 'Document model and store, one renderer, routes. Deploy an empty shell to Fly so every later commit is live.'],
    ['12–40 h', 'The core behaviours, one at a time, each with a test that drives the real UI.'],
    ['40–56 h', 'Keyboard shortcuts, undo for everything, persistence, the hostile-input list.'],
    ['56–66 h', '390 px layout, focus states, empty and error states, reduced motion.'],
    ['66–72 h', 'Freeze, measure, record the walkthrough, write the README from numbers.json.'],
  ];
  add([
    ...head('Round 2', 'If shortlisted: the 72-hour plan'),
    ...plan.flatMap(([t, d], k) => [
      shape('rect', 46, 108 + k * 62, 86, 50, k === 2 ? ACC : '#3d5a80', { radius: 6, paras: P('**' + t + '**'), size: 14 }),
      text(142, 108 + k * 62, 400, 50, P(d), { size: 13, valign: 'middle', color: '#3d444d' }),
    ]),
    ...card(560, 108, 354, 236, P(
      '**Risks on a target I have not seen**',
      'The hardest workflow hides behind a simple screen: find it in hour 1 and write its hostile cases first.',
      'Layout drift at 390 px: overlay screenshots of the target at 1440, 900 and 390 from hour 4.',
      'Forgotten states: loading skeletons, empty, error and form-validation messages listed per screen in hour 1.',
      'Time: a cut list ranked by what a judge sees; live from hour 6.',
    ), { size: 12.5 }),
    ...card(560, 356, 354, 136, P(
      '**Who does what**',
      'I write the behaviour list and accept or reject every change against it. Agent lane 1: frontend craft (layout, tokens, motion, parity). Lane 2: system logic (store, persistence, undo, edge cases). Each lane has its own tests.',
    ), { size: 12.5 }),
  ]);

}
