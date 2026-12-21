// Dossier slides 13-14: the method for a product I have not seen (with this entry's routes table), and the 72-hour plan.
import { text, shape } from './model';
import { INK, P, head, card, MUTED, ACC, SOFT, type Add } from './dossierKit';

export function partC(add: Add) {
  // 13 the method on an unseen product, and this entry's routes
  const routes: [string, string, string][] = [
    ['/', 'the dossier deck, read-only', 'built-in deck + the Sheets document; the first edit forks to /d/<id>'],
    ['/d/<id>', 'your copy', 'IndexedDB "slides-rebuilt"; an unknown id says copies live in the browser that made them'],
    ['/sheets', 'the spreadsheet', 'IndexedDB "sheets-clone"; unsaved cell writes kept in localStorage'],
    ['/proof', 'the checks', 'cases, LibreOffice answers, co2.json; saves nothing it keeps'],
    ['/bench', 'the benchmark', 'the sample workbook; saves nothing'],
    ['anything else', '404 page', 'a real HTTP 404'],
  ];
  add([
    ...head('Round 2 method', 'Taking apart a product I have not seen'),
    ...card(46, 104, 400, 392, P(
      '**The first three hours, on any target**',
      '**1 Routes:** every URL, the screen it shows, the data it reads, what a reload keeps.',
      '**2 Data:** entities with ids and links as plain JSON in one store; every change undoable.',
      '**3 States per screen:** loading (a skeleton shaped like that screen), ready, empty, error, offline, each with its own words.',
      '**4 Hostile list per screen:** empty, very long, many, slow, two tabs, 390 px, keyboard only, IME, paste, validation messages.',
      '**5 Proof:** each behaviour gets a test that drives the real UI before it is called done.',
    ), { size: 13 }),
    text(470, 104, 444, 26, P('**Applied to this entry: the routes table**'), { size: 14, color: INK }),
    ...routes.flatMap(([url, screen, data], r) => [
      shape('rect', 470, 134 + r * 60, 444, 54, r % 2 ? '#ffffff' : SOFT, { radius: 6 }),
      text(480, 138 + r * 60, 120, 22, P('**' + url + '**'), { size: 13, color: INK }),
      text(600, 138 + r * 60, 306, 22, P(screen), { size: 13, color: '#3d444d' }),
      text(480, 160 + r * 60, 426, 26, P(data), { size: 12, color: MUTED }),
    ]),
  ]);

  // 14 72-hour plan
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
    ), { size: 13 }),
    ...card(560, 356, 354, 136, P(
      '**Who does what**',
      'I write the behaviour list and accept or reject every change against it. Agent lane 1: frontend craft (layout, tokens, motion, parity). Lane 2: system logic (store, persistence, undo, edge cases). Each lane has its own tests.',
    ), { size: 13 }),
  ]);

}
