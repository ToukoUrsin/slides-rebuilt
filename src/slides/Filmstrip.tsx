// The filmstrip: slide thumbnails drawn by SlideView, drag to reorder.
import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { DeckStore } from './store';
import { SlideView } from './SlideView';

export function Filmstrip({ s }: { s: DeckStore }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('.thumb.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [s.cur]);
  const onKey = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); mod ? s.moveSlide(s.cur, s.cur + 1) : s.go(s.cur + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); mod ? s.moveSlide(s.cur, s.cur - 1) : s.go(s.cur - 1); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); s.delSlide(); }
    else if (e.key === 'Enter' && !mod) { e.preventDefault(); s.addSlide(); } // Ctrl+Enter presents (global keys)
    else return; // everything else (undo, redo, present...) goes on to the global keys
    e.stopPropagation();
  };
  return (
    <nav className="filmstrip" ref={ref} tabIndex={0} aria-label="Slides" onKeyDown={onKey}>
      {s.deck.slides.map((sl, i) => (
        <div key={sl.id} className={'thumb' + (i === s.cur ? ' on' : '')} role="button" aria-label={'Slide ' + (i + 1)} aria-current={i === s.cur}
          onMouseDown={(e) => { e.preventDefault(); s.go(i); (e.currentTarget.parentElement as HTMLElement).focus(); }}>
          <span className="n">{i + 1}</span>
          <div className="tbox" aria-hidden="true"><SlideView slide={sl} className="mini" /></div>
        </div>
      ))}
      <button type="button" className="add-slide" onClick={() => s.addSlide()}><Plus size={16} /> New slide</button>
    </nav>
  );
}
