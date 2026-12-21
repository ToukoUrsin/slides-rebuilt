// Dossier slides 1-6: cover, overview, the reference dissected, component tree, visual system, state and persistence.
import { text, shape } from './model';
import { LIVE, REPO, n, INK, P, head, card, box, MUTED, ACC, BLUE, LINE, type Add } from './dossierKit';

export function partA(add: Add) {
  // 1 cover
  add([
    shape('rect', 0, 0, 960, 6, ACC),
    text(46, 64, 868, 24, P('CLONE HACKATHON BY HAX.BABY · ROUND 1 DOSSIER · TOUKO URSIN'), { size: 13, color: ACC }),
    text(46, 104, 868, 84, P('**Slides, rebuilt**'), { size: 62 }),
    text(46, 192, 820, 100, P('A clean-room presentation editor. **This dossier was made in it and exported from it**, and its chart is linked to my spreadsheet clone, which runs the same formula engine.'), { size: 22, color: '#3d444d' }),
    ...card(46, 318, 560, 112, P('**Open this deck live and edit your own copy**', 'Your first edit makes a private copy in your browser. Export PDF gives you your own version of this file.'), { size: 15 }),
    text(52, 434, 560, 28, P(LIVE.replace('https://', '')), { size: 16, color: BLUE, href: LIVE + '/' }),
    text(52, 462, 560, 28, P('Source: ' + REPO.replace('https://', '')), { size: 14, color: BLUE, href: REPO }),
    text(660, 462, 254, 28, P('**Rerun the checks: /proof**'), { size: 14, color: BLUE, href: LIVE + '/proof' }),
    shape('rect', 660, 318, 254, 136, '#fde7d9', { radius: 8 }),
    text(672, 326, 232, 124, P('**Two products, one engine**', 'Slides, rebuilt (this deck)', 'Sheets, rebuilt (' + n.oracle.matched + '/' + n.oracle.cases + ' formula cases match LibreOffice)', 'Both live, both public.'), { size: 14, color: '#7a2a06' }),
  ]);

  // 2 what and why
  add([
    ...head('Overview', 'What I rebuilt, and why a slide editor'),
    ...card(46, 112, 420, 280, P('**Slides, rebuilt**', 'Filmstrip, canvas, text and shape boxes, smart guides, its own text model with IME, undo for everything, present mode, a layer view, and Export PDF with vector text.', '', '_Why:_ a slide editor holds most of what a sealed Round 2 product can ask for: a canvas, a document model, rich text, selection, keyboard shortcuts, persistence and print.')),
    ...card(494, 112, 420, 280, P('**Sheets, rebuilt** (shipped first)', 'Formula engine with ' + n.functions + ' functions, a dependency graph that recalculates only what changed, cycle detection and a virtualised grid, opened on ' + n.dataset.rows.toLocaleString('en-US') + ' rows of real CO2 data.', '', '_Link:_ the chart on slide 9 reads a range of the spreadsheet through the same engine. Change the sheet and the slide offers Update.')),
    text(46, 410, 868, 80, P('Both run at ' + LIVE.replace('https://', '') + ' (/ for this deck, /sheets for the spreadsheet), save to your browser (IndexedDB) and need no sign-in. Code, tests and history are public.'), { size: 16, color: MUTED }),
  ]);

  // 3 dissected
  const beh: [string, string][] = [
    ['Select, move, resize', 'Snaps to the edges and centres of the slide and of other boxes within 6 screen pixels, with a pink guide. Alt turns snapping off; Shift keeps the ratio.'],
    ['Type into a box', 'One text model (paragraphs of runs). A hidden textarea takes keys and IME input; caret and selection are drawn from the model, so all browsers behave alike.'],
    ['Filmstrip', 'Thumbnails are the same renderer at 1/6 scale. Arrow keys move between slides; Ctrl+arrows move a slide; Enter adds one.'],
    ['Present', 'Full screen, keys or click to advance, links stay live, Esc returns to the slide you ended on.'],
    ['Linked chart', 'A snapshot of a sheet range. When the sheet changes, a chip says so and Update pulls the new values; undo puts the old ones back.'],
    ['Export PDF', 'A print stylesheet sets 960 × 540 px pages, so every slide is one page with real, selectable text and working links.'],
  ];
  add([
    ...head('1 · The reference, dissected', 'Six behaviours that make a slide editor feel right'),
    ...beh.flatMap(([t, d], k) => card(46 + (k % 2) * 440, 108 + Math.floor(k / 2) * 128, 428, 116, P('**' + (k + 1) + '. ' + t + '**', d), { size: 14 })),
  ]);

  // 4 component tree
  const B1 = '#1f2328', B2 = '#3d5a80', B3 = '#7a8796';
  add([
    ...head('1 · Component hierarchy', 'One store, one renderer, thin views'),
    // connectors (thin rectangles): SlidesApp to its views, the views that draw through SlideView, SlideView to its parts
    ...[[479, 148, 2, 16], [112, 164, 724, 2], ...[112, 240, 355, 470, 582, 694, 835].map((x) => [x - 1, 164, 2, 16]),
      ...[355, 470, 582, 694, 835].map((x) => [x - 1, 216, 2, 12]), [354, 227, 482, 2], [479, 228, 2, 16],
      [479, 284, 2, 8], [440, 291, 397, 2], ...[440, 572, 704, 836].map((x) => [x - 1, 292, 2, 8])].map(([x, y, w, h]) => shape('rect', x, y, w, h, '#9aa4b0')),
    box(380, 108, 200, 40, 'SlidesApp', B1),
    box(46, 180, 132, 36, 'Title bar + menus', B2), box(190, 180, 100, 36, 'Toolbar', B2), box(302, 180, 106, 36, 'Filmstrip', B2), box(420, 180, 100, 36, 'Stage', B2), box(532, 180, 100, 36, 'Present', B2), box(644, 180, 100, 36, 'Explode', B2), box(756, 180, 158, 36, 'Print pages (PDF)', B2),
    box(380, 244, 200, 40, 'SlideView: the one renderer', ACC),
    box(380, 300, 120, 34, 'ElView', B3), box(512, 300, 120, 34, 'TextBody', B3), box(644, 300, 120, 34, 'Chart (SVG)', B3), box(776, 300, 120, 34, 'Table', B3),
    box(46, 244, 300, 40, 'Stage overlay: handles, guides, caret', B3),
    box(46, 300, 300, 34, 'Stage textarea (hidden): keys, IME, paste', B3),
    ...card(46, 384, 420, 108, P('**DeckStore** (src/slides/store.ts)', 'Holds the deck, selection, text caret and undo stack. Views subscribe with useSyncExternalStore; every command is one method.'), { size: 13 }),
    ...card(494, 384, 420, 108, P('**Shared with Sheets**', 'Workbook (parser, dependency graph, ' + n.functions + ' functions) and number formats. linked.ts reads the spreadsheet through them.'), { size: 13 }),
    text(596, 240, 320, 50, P('Filmstrip, Present, Explode and Print all draw through SlideView, so the PDF is what the editor shows.'), { size: 12, color: MUTED }),
  ]);

  // 5 visual system
  const sw: [string, string][] = [[INK, 'Ink #1f2328'], [MUTED, 'Muted #59636e'], [ACC, 'Accent #c2410c'], [BLUE, 'Focus #1f6feb'], ['#eef2f6', 'Tool #eef2f6'], ['#e5208a', 'Guide #e5208a']];
  add([
    ...head('2 · Visual system and responsive strategy', 'Tokens first, then three layouts'),
    ...sw.flatMap(([c, l], k) => [shape('rect', 46 + k * 145, 112, 34, 34, c, { radius: 6, stroke: c === '#eef2f6' ? LINE : undefined }), text(84 + k * 145, 110, 108, 40, P(l.split(' ')[0], l.split(' ')[1]), { size: 12, color: INK })]),
    ...card(46, 168, 280, 196, P('**Type**', 'Inter (OFL), bundled as TrueType: Latin text embeds the same glyphs in every PDF; other scripts use system fonts.', 'UI 14 / menus 14 / title 18.', 'Slides: 62 cover, 28 titles, 14 to 22 body.'), { size: 13 }),
    ...card(340, 168, 280, 196, P('**Space and depth**', '4 px grid; toolbar is one 40 px pill; 8 px card radius.', 'Depth: slide sits on a 1+4 px shadow; menus and dialogs on 2+8 px and 12+40 px.'), { size: 13 }),
    ...card(634, 168, 280, 196, P('**Hand-written CSS**', 'No UI kit, no template, no copied styles. Colours, spacing and type are my own neutral set.'), { size: 13 }),
    text(46, 378, 868, 26, P('**1440 → 900 → 390 px**'), { size: 15 }),
    text(46, 404, 868, 96, P('**Wide:** filmstrip left, slide fitted to the space.  **Under 900:** secondary links fold away; the clone label moves under the title bar.  **Under 700:** the slide comes first at full width and the filmstrip becomes a grid of thumbnails under it; the toolbar and menus scroll instead of wrapping; double-tap edits text with the phone keyboard (the same hidden textarea).'), { size: 14, color: '#3d444d' }),
  ]);

  // 6 state machine and persistence
  add([
    ...head('3 · State machine and persistence', 'Every gesture is a state; every change is one undo step'),
    // the transition table: each state, then its events and where they lead
    ...([
      ['Idle', B3, 'click an object → Selected · drag on the empty slide → Marquee'],
      ['Selected', B2, 'drag → Moving · handle → Resizing · second click, Enter or typing → Editing text · Esc → Idle'],
      ['Moving, Resizing', B3, 'release → Selected, one undo step (Alt turns snapping off)'],
      ['Marquee', B3, 'release → Selected: every object it touches'],
      ['Editing text', ACC, 'IME starts → Composing · Esc → Selected (an empty new box is removed with its undo step)'],
      ['Composing (IME)', '#9a3412', 'IME commits → Editing text; only then is the text written to the deck'],
      ['Drawing', B3, 'Rectangle or Ellipse armed · drag or click → the new shape, Selected · Esc → Idle'],
      ['Present, Explode', B1, 'from Idle or Selected: Ctrl+Enter or Shift+X · Esc → back to the slide you were on'],
    ] as [string, string, string][]).flatMap(([st, c, tr], i) => [box(46, 108 + i * 48, 136, 34, st, c), text(190, 104 + i * 48, 340, 49, P(tr), { size: 13, color: '#3d444d' })]),
    ...card(540, 104, 374, 392, P(
      '**Persistence**',
      '**Document:** plain JSON (slides → elements → paragraphs → runs).',
      '**Undo:** snapshots, up to 300 steps; typing merges word by word; undo returns to the slide and caret where the change was made.',
      '**Saving:** IndexedDB, 400 ms after the last change and on page hide.',
      '**Original vs copy:** the dossier is read-only; the first edit forks it to /d/<id> and says so.',
      '**Two tabs:** when another tab saves the same deck, an idle tab loads the newer version; a tab with unsaved changes pauses saving and asks which version to keep.',
      '**Loading and offline:** the page shell paints at once, then the deck opens from IndexedDB; after that nothing needs the network, as there is no server.',
    ), { size: 13 }),
  ]);

}
