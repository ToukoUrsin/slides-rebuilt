# Slides, rebuilt

A presentation editor written from scratch, with Google Slides as the reference, linked to a spreadsheet written from scratch with its own formula engine. The Round 1 dossier for the haX.baby Clone Hackathon is a deck made in this editor and exported by its own Export PDF. **Clone Hackathon build · not affiliated with Google.**

- **Live editor:** https://hk-clone-hackathon-hax-ba.fly.dev (opens on the dossier; your first edit makes your own copy in your browser)
- **Rerun the checks yourself:** https://hk-clone-hackathon-hax-ba.fly.dev/proof (runs in your browser, nothing is sent or saved)
- **Spreadsheet:** https://hk-clone-hackathon-hax-ba.fly.dev/sheets (5,668 rows of real CO2 data)

## Check it in two minutes

1. Open **/proof** and press **Run all checks**. Four checks run in your browser: the page drives the real editor in a frame with the events your browser sends after a key press, an IME or a paste, runs the 111 formula cases against LibreOffice's answers, puts 30 random countries through the linked chart and compares every value with the raw data, and times the recalculation. Every failure is listed. The two checks a page cannot run (real key presses in three engines, the PDF word check) are published there from the last full run, case by case.
2. Open the live editor, double-click any text and type. The URL changes to `/d/<id>`: that copy is yours; the original stays as it is.
3. Go to slide 9, open **/sheets**, type another country in `Compare!B2`, come back: the chart and table say the sheet changed. Press **Update**, then **Ctrl+Z**.
4. Press **Shift+X** to explode the slide into its layers, **Ctrl+Enter** to present, **Export PDF** for a PDF with real text.

## Numbers

From [numbers.json](numbers.json) on this commit, measured by `tests/e2e/full.sh` (the same suites as below, in one run).

| Check | Result |
|---|---|
| Hostile-edit suite, real key presses (Playwright) | 88/88 runs pass: 30 cases in Chromium 160, WebKit 27, Firefox 162 (the real-IME case runs in Chromium only) |
| Formula engine vs LibreOffice Calc | 111/111 held-out cases match (the cases, commit b5ce7c9, and LibreOffice's answers, d5d2871, were committed before the engine, ed414fd) |
| Linked chart and table vs the raw CO2 file | 0 wrong of 1,854 values after 30 random edits typed into the Sheets UI |
| PDF export (this dossier) vs the screen | 2,418 of 2,440 words within 1 px of where the editor draws them |
| Incremental recalculation | 162 of 17,220 formulas in 6.93 ms (median) against 115.9 ms for all: 16.7× faster, 0 mismatches over 40 edits |
| Vitest | 202 pass, 0 fail: 90 unit and engine tests, the 111 LibreOffice cases one by one, and their summary |

Timings: 4 cores, Intel(R) Xeon(R) Processor @ 2.60GHz, Node v22.23.4.

### Reproduce

```sh
npm ci
npm test                                          # unit, engine and the LibreOffice oracle
npx vite build --outDir webout
python3 tests/e2e/hostile.py webout chromium out.json   # also webkit, firefox
python3 tests/e2e/linked.py webout 30 linked.json
python3 tests/e2e/pdf.py webout dossier.pdf pdf.json
sh tests/e2e/full.sh                              # all of it, then numbers.json and dossier.pdf
```

## Code map

Every app source file in src/ is under 300 lines and 16 KB; `node scripts/size-gate.mjs` checks it and prints the table.

```
src/slides/   the editor
  model.ts, text.ts        the deck as plain JSON; text as one string plus one mark per character
  store.ts                 the deck store: selection, undo/redo, the command surface React calls
  commands.ts, textedit.ts, deckio.ts, linkops.ts   command groups: objects and slides, text, saving, linked data
  Stage.tsx + stage*.ts    the canvas: pointer grammar, keys and IME through one hidden textarea, geometry
  SlideView.tsx            the one renderer (editor, filmstrip, present, explode, print)
  SlidesApp.tsx + Toolbar, Filmstrip, Dialogs, Present   the shell
  dossier*.ts              the Round 1 dossier, as a deck
src/engine/   parser, values, functions (+ args, conditional), dependency graph, incremental recalculation
src/state/    the spreadsheet controller and its command groups (selection, editing, clipboard, fill, sheets)
src/ui/       the spreadsheet UI: virtualised grid, formula input, toolbar, tabs, menus
src/proof/    what /proof runs in the browser (the oracle comparison is shared with the Vitest suite)
```

## Decisions

- **One hidden textarea instead of contentEditable.** contentEditable lets each browser write its own HTML; here the text box is drawn from the model and every key, IME composition and paste arrives as an event on one textarea. That is why the same keys give the same document in Chromium, WebKit and Firefox.
- **Text as one string plus one mark per character.** Every edit is a splice and the caret is one number; runs are rebuilt for drawing. Rejected: a tree of runs, where a delete across bold and italic has to merge nodes.
- **Undo as snapshots of plain JSON**, typing merged word by word. Rejected: inverse operations for every command, more code for the same result at this deck size.
- **The original dossier is read-only; the first edit forks a copy** to `/d/<id>` in IndexedDB, so every judge sees the same original.
- **Spreadsheet: a dependency graph with incremental recalculation** (Kahn order, Tarjan for loops, a hash index for SUMIF-style ranges). Rejected: recomputing everything, 17× slower on the sample workbook.

## What is real, synthetic or simulated

- **Real:** the CO2 data (Our World in Data, CC BY 4.0, values unchanged), the editor, the engine, every measurement.
- **Synthetic:** the benchmark and linked-chart edits are seeded random changes; the hostile inputs are hand-written; /proof replays events with JavaScript (the Playwright suite uses real key presses).
- **Simulated:** nothing. There is no server; both apps run and save in your browser.

## Limits

Slides: no images, no tables you type into (linked tables only), no lists or line spacing, no grouping or rotation, no comments or real-time collaboration. Decks live in the browser that made them. Sheets: no row and column insert, dates, sorting, merged cells or charts inside the sheet.

## Earlier work

- **Vire** (Junction 2026, Helsinki): 2nd overall and winner of the Beyond the Clinic challenge, team entry. Live: https://vire.fly.dev · code: https://github.com/ToukoUrsin/vire
- Source: the Junction 2026 Closing Ceremony on Junction's YouTube channel, https://www.youtube.com/watch?v=nYNQgYVjsHo&t=6275s (2nd place, 1:44:35).
- **The Even-Parity Tell** (Junction Quantum Hack 2026): main prize and 1st in the QMill challenge, team hell0 from Aalto. Source: QMill's article names the team and interviews Touko Ursin, https://qmill.com/en/qmill-at-junction-quantum-hack-2026- · code: https://github.com/ToukoUrsin/even-parity-tell

## AI disclosure

Built with AI coding agents (Claude, by Anthropic, through Claude Code), directed by Touko Ursin, who set the brief, the quality bar and the process, and decides what ships. The agents wrote the code, tests and the dossier deck; separate agents wrote the formula oracle cases without seeing the engine. No template or UI kit. No code, style, icon, font or asset of the reference product was copied or scraped.

## Credits and licence

- Data: Our World in Data, CO2 and Greenhouse Gas Emissions (https://github.com/owid/co2-data), CC BY 4.0.
- Fonts in public/fonts: Inter (SIL Open Font License 1.1), DejaVu Sans Mono (Bitstream Vera / DejaVu licence), converted to woff2 unchanged in outline. See public/fonts/LICENSES.md.
- Icons: Lucide (ISC). Libraries: React, Vite, Vitest (MIT), Playwright (Apache 2.0) for the browser tests.
- Google Slides and Google Sheets are trademarks of Google LLC. This project is not affiliated with or endorsed by Google.
- Code: MIT, see [LICENSE](LICENSE). Round 1 form text: [SUBMISSION.md](SUBMISSION.md).

Built by AI agents (Claude) run by Touko Ursin.
