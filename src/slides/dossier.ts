// The Round 1 dossier, authored as a deck in the editor it describes. The PDF that goes to the
// judges is this deck, exported by the editor's own Export PDF. Numbers come from numbers.json.
import type { Deck, Slide, El } from './model';
import { S } from './dossierKit';
import { partA } from './dossierA';
import { partB } from './dossierB';
import { partC } from './dossierC';
export { LIVE, REPO } from './dossierKit';

export function dossierDeck(): Deck {
  let i = 0;
  const slides: Slide[] = [];
  const add = (els: El[], bg?: string) => { slides.push(S(els, ++i, bg)); };
  partA(add);
  partB(add);
  partC(add);
  return { v: 1, title: 'Slides, rebuilt: Round 1 dossier', slides };
}
